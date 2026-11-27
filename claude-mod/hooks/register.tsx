// QuotaSense for Claude Code: a pane docked beside the transcript (Now / Usage), a one-line band above
// the prompt outside fullscreen, and a toast per new alert id. Reads the QuotaSense glance JSON feed every 60 s
// from the local server, else from `quotasense glance --json`. Display only: no writes, no licence logic.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Glance, Session } from '../types'
import { TABS, WINS, band, lines, newAlerts, render, tabSwitch, titleRow, winSwitch } from './glance.ts'
import { EMPTY, SPIN_FPS, sessionCard, sessionTips } from './session.ts'

const PANE = 'quotasense'
const POLL_MS = 60_000 // the snapshot changes at most every 5 minutes: faster gains nothing
const URL_BASE = 'http://127.0.0.1:8765/glance.json'
const SEEN = 'seen-alerts' // $.store key: alert ids already toasted, across sessions

const glance = atom({ plugin: 'quotasense', key: 'glance' } as const, null, { shape: 'glance-1' })
const tab = atom({ plugin: 'quotasense', key: 'tab' } as const, 'now')
const win = atom({ plugin: 'quotasense', key: 'win' } as const, '30d') // the Projects window, as the app's card switch
const isDown = atom({ plugin: 'quotasense', key: 'isDown' } as const, false)
const session = atom({ plugin: 'quotasense', key: 'session' } as const, EMPTY)
const SPIN_MS = 1000 / SPIN_FPS // the Session card's spinner frame
const TICK_MS = 30_000 // the session card's cache minutes count down between turns

const COLOR: Record<string, string> = { ok: 'success', warn: 'warning', bad: '#ff1e1e', brand: 'warning' }
const SEG = { backgroundColor: '#fac800', color: '#1a1f25', bold: true } // = ANSI seg: the chosen tab, bold --ink-on-brand on the --brand fill
const style = (role: string | null, r = role?.replace('!', '')) => role === 'seg' ? SEG : { // a '!' suffix bolds any role
  color: r?.startsWith('#') ? r : r ? COLOR[r] : undefined, dimColor: r === 'dim',
  bold: role === 'brand' || role === 'bold' || !!role?.endsWith('!') }
const tabOf = (t: string) => TABS.find(x => x[1] === t || x[2] === t || x[2].slice(0, 2) === t)?.[0] // a slot's label, in any of the switch's forms
const isGlance = (g: unknown): g is Glance => !!g && typeof g === 'object' && (g as Glance).glance === 1

async function fetchGlance($: EngineInterface, cwd: string) {
  try {
    const r = await $.http.fetch(`${URL_BASE}?project=${encodeURIComponent(cwd)}`)
    const g: unknown = r.ok ? JSON.parse(r.text) : null
    if (isGlance(g)) return g
  } catch { /* server down: try the CLI */ }
  try {
    const r = await $.process.run(['quotasense', 'glance', '--json', '--project', cwd], { timeoutMs: 20_000 })
    const g: unknown = r.exitCode === 0 ? JSON.parse(r.stdout) : null
    if (isGlance(g)) return g
  } catch { /* not installed or no snapshot */ }
  return null
}

async function poll($: EngineInterface, cwd: string) {
  const g = await fetchGlance($, cwd)
  await update($, isDown, () => g === null)
  if (!g) return // keep the last good glance
  await update($, glance, () => g)
  const stored = await $.store.get(SEEN)
  const { fresh, seen } = newAlerts(g, Array.isArray(stored) ? stored.map(String) : [])
  if (!fresh.length) return
  await $.store.set(SEEN, seen)
  for (const a of fresh) $.ui.toast(`QuotaSense: ${a.text}`)
}

// This session's figures as the status line has them (model, context, cost, turns, plan or API key), onto what the
// turn hooks recorded (effort, Ŧ, last request and turn, working); the card is hooks/session.ts.
async function measure($: EngineInterface, patch: Partial<Session> = {}) {
  const [u, model, turns] = await Promise.all([$.session.usage(), $.session.model(), $.session.turns()])
  await update($, session, s => ({ ...s, model, turns, ctxTokens: u.context.tokens ?? null, ctxWindow: u.context.window,
    ctxPct: u.context.percent ?? null, usd: u.cost?.usd ?? null, isPlan: s.isPlan || u.rateLimits.length > 0, ...patch }))
}
const nowS = async ($: EngineInterface) => (await $.clock.now()) / 1000

export const register: Register = on => {
  let cwd = ''
  let isPaneAsked = false

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    await $.command.register({ name: 'quotasense', description: 'Show QuotaSense in a pane, or print one tab', argumentHint: '[now|usage|projects|trends|tips]' })
    void poll($, cwd)
    $.clock.every(POLL_MS, () => poll($, cwd))
    $.clock.every(TICK_MS, () => $.ui.invalidate('ui.render'))
    $.clock.every(SPIN_MS, async () => { if ((await read($, session)).isWorking) $.ui.invalidate('ui.render') }) // the spinner turns only while a turn runs
    void measure($).catch(() => undefined)
    return next(e)
  })

  // the session card (hooks/session.ts): what each hook adds to it; a failing read never holds up the session
  on('session.measure', async ($, e, next) => {
    const r = await next(e)
    await measure($)
    return r
  }).catch(($, e, next) => next(e))

  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') await update($, session, s => e.source === 'clear' ? EMPTY : { ...s, lastReqAt: null })
    else if (typeof e.seconds_since_last_response === 'number') { // resumed: its cache counts from its last response
      const at = (await nowS($)) - e.seconds_since_last_response
      await update($, session, s => ({ ...s, lastReqAt: at, lastTurnAt: at }))
    }
    return r
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) await update($, session, s => ({ ...s, isWorking: true }))
    return next(e)
  })

  // each main-thread request reads or writes the cache: its start is when the cache's lifetime starts over
  on('turn.step', async function* ($, e, next) {
    if (!e.agentId) {
      const at = await nowS($)
      await update($, session, s => ({ ...s, lastReqAt: at, effort: typeof e.effort === 'string' ? e.effort : s.effort }))
    }
    yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    const u = e.usage, at = await nowS($)
    const t = u ? u.input_tokens + u.output_tokens + u.cache_creation_input_tokens : 0 // Ŧ: no cache reads
    const ttl = u?.ephemeral_1h_input_tokens ? '1h' as const : u?.ephemeral_5m_input_tokens ? '5m' as const : null // the lifetime it wrote
    await update($, session, s => ({ ...s, tok: s.tok + t, ttl: ttl ?? s.ttl,
      ...(e.agentId ? {} : { isWorking: false, lastTurnAt: at, lastReqAt: s.lastReqAt ?? at }) }))
    if (!e.agentId) await measure($)
    return r
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'quotasense' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg) { // `/quotasense usage`: that tab as text in the transcript, the pane's rows without colour
      const id = arg === 'usage' ? 'spend' : TABS.find(([t, label]) => t === arg || label.toLowerCase() === arg)?.[0]
      if (!id) return { text: `Unknown tab "${arg}". Try: ${TABS.map(([, l]) => l.toLowerCase()).join(', ')}.` }
      const g = (await read($, glance)) ?? await fetchGlance($, cwd)
      if (!g) return { text: 'QuotaSense is not running here (no server at 127.0.0.1:8765, no `quotasense` CLI).' }
      const now = await nowS($)
      const shown = id === 'tips' ? { ...g, tips: sessionTips(g, await read($, session), now) } : g
      return { text: render(shown, id, Math.min(e.presentation?.columns ?? 72, 72), now, false, true).join('\n') }
    }
    const opened = await $.ui.open({ id: PANE, title: 'QuotaSense' })
    return { text: opened.isPlaced ? 'QuotaSense pane opened.' : 'QuotaSense pane waits for a wider window.' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.viewport?.isFullscreen === true) {
      // fullscreen docks the pane beside the transcript instead of the band; opened once, unasked
      if (!isPaneAsked) {
        isPaneAsked = true
        void $.ui.open({ id: PANE, title: 'QuotaSense' })
      }
      return next(e)
    }
    const g = await read($, glance)
    if (!g || e.props.hasSurvey) return next(e)
    const { Text } = $.ui.resolve(e)
    const isDim = g.stale || (await read($, isDown))
    return (
      <Text color={isDim ? undefined : COLOR[g.level]} dimColor={isDim}>
        {band(g, Date.now() / 1000)}
      </Text>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const g = await read($, glance)
    const saved = await read($, tab), current = TABS.some(([t]) => t === saved) ? saved : 'now' // a saved 'machines' tab shows Now, where its card now is
    if (!g) return <Text dimColor>QuotaSense is not running here (no server at 127.0.0.1:8765, no `quotasense` CLI).</Text>
    // server and CLI both down: show the last good glance with its age
    const shown = (await read($, isDown)) ? { ...g, stale: true } : g
    const now = await nowS($), w = e.props.bodyColumns
    const savedWin = await read($, win), cw = WINS.some(([k]) => k === savedWin) ? savedWin : '30d'
    const rows = lines(current === 'tips' ? { ...shown, tips: sessionTips(shown, await read($, session), now) } : shown, current, w, now, false, cw)
    const head = tabSwitch(current, w)
    if (current === 'now') { // the session card on top of Now, under the alerts
      const top = rows.findIndex(l => /^(┌ Quota|No live quota reading)/.test(l.map(([, t]) => t).join(''))) // under the alert cards
      rows.splice(top, 0, ...sessionCard(await read($, session), w, now, g.tier === 'pro'))
    }
    return (
      <Box flexDirection="column">
        {/* the shared header's switch (glance_text.switch); each tab's slot is a plain Button, so a click switches; no hotkey, because Claude Code prints a hotkey as an 'n:' prefix (owner 2026-11-21) */}
        <Text mono>{titleRow(shown, w).map(([role, text]) => <Text {...style(role)}>{text}</Text>)}</Text>
        <Box flexDirection="row">
          {head.slice(head.findIndex(([, text]) => text.startsWith('│'))).flatMap(([role, text]) => text.split(/(│)/).filter(Boolean).map(t => { /* the switch's slots, without its padding */
            const id = tabOf(t.trim())
            return id ? <Button key={id} plain onPress={() => update($, tab, () => id)}><Text mono {...style(role)}>{t}</Text></Button>
              : <Text mono {...style(role)}>{t}</Text>
          }))}
        </Box>
        {current === 'projects' && <Box flexDirection="row">{/* the Projects window: │ 24h │ 7d │ 30d │, a plain Button a slot, as the tab switch */}
          {winSwitch(cw, w).flatMap(([role, text]) => text.split(/(│)/).filter(Boolean).map(t => {
            const k = WINS.find(([x]) => x === t.trim())?.[0]
            return k ? <Button key={k} plain onPress={() => update($, win, () => k)}><Text mono {...style(role)}>{t}</Text></Button>
              : <Text mono {...style(role)}>{t}</Text>
          }))}
        </Box>}
        {rows.map(line => (
          <Text mono>
            {line.map(([role, text]) => (
              <Text {...style(role)}>{text}</Text>
            ))}
          </Text>
        ))}
      </Box>
    )
  })
}
