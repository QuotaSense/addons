// The "Session" card: the Claude Code session this pane sits in, on top of the Now tab (mod only: the other
// add-ons have no session). Drawn with glance.ts's card, meters, glyphs and colours; the figures come from the mod
// API (register.tsx gathers them into a Session).
import type { Glance, Session } from '../types'
import { HUE, LEVEL, type Line, cut, day, fit, merge, meter, tok, usd, wid } from './glance.ts'

export const SPIN = '⠦⠆⠃⠋⠉⠙⠘⠰⠴⠤', SPIN_FPS = 10 // the working spinner: a dot pair running round the cell, one loop a second (owner 2026-11-21)
export const TTL_S = { '5m': 300, '1h': 3600 } as const
export const EMPTY: Session = { model: '', effort: null, ctxTokens: null, ctxWindow: 0, ctxPct: null, tok: 0, usd: null, turns: 0,
  lastTurnAt: null, lastReqAt: null, ttl: null, isPlan: false, isWorking: false }

/** "claude-opus-5-5[1m]" -> "Opus 5.5"; a name already pretty ("Opus 5.5") stays. */
export const modelName = (m: string) => {
  const x = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/i.exec(m)
  return x ? x[1]![0]!.toUpperCase() + x[1]!.slice(1) + ' ' + x[2] + (x[3] ? '.' + x[3] : '') : m
}
const level = (pct: number) => (pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok')
const kn = (v: number) => tok(v).slice(2) // 76k, 1.2M: tok without its Ŧ
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
/** "medium" -> ["medium", "▰▰▱▱▱"]: the effort and its step of five; a level not in the list has no steps. */
export const effortOf = (e: string) => { const i = EFFORTS.indexOf(e); return [e, i < 0 ? '' : '▰'.repeat(i + 1) + '▱'.repeat(EFFORTS.length - i - 1)] as const }

/** The cache for this session: the lifetime its last write named, else the auth's (a plan writes for an hour, an API key
 *  for five minutes); warm until that long after the last request, then cold. null before any request. */
export function cacheOf(s: Session, now: number) {
  if (s.lastReqAt === null) return null
  const ttl = s.ttl ?? (s.isPlan ? '1h' : '5m'), left = s.lastReqAt + TTL_S[ttl] - now
  return { ttl, left: Math.max(0, left), warm: s.isWorking || left > 0 }
}
// a tip shows when this session fits it: cache cooling or cold, context 70%+, Opus, a plan, or always; set-up tips never
const isCooling = (s: Session, now: number) => { const c = cacheOf(s, now); return !!c && !s.isWorking && (!c.warm || c.left <= COOLING_S) }
const isFull = (s: Session) => (s.ctxPct ?? 0) >= 70, isOpus = (s: Session) => modelName(s.model).startsWith('Opus')
const isPlan = (s: Session) => s.isPlan, always = () => true
const TIP_WHEN: Record<string, (s: Session, now: number) => boolean> = {
  'cache-ttl': isCooling, 'cache-cold': isCooling, 'cache-hit': isCooling, 'compact-rebuild': isCooling, 'long-thread': isFull,
  'loop-context': isFull, 'tool-chain': isFull, 'startup-load': isFull, 'model-fit': isOpus, 'model-switch': isOpus,
  pace: isPlan, 'window-start': isPlan, 'output-heavy': always, 'subagent-cost': always }
// a title naming another listed project (a whole word, as written) is that project's tip, though its evidence names none
const isElsewhere = (title: string, others: string[]) => others.some(p => new RegExp(`(^|\\W)${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`).test(title))
export const sessionTips = (g: Glance, s: Session, now: number) => {
  const others = (g.projects ?? []).map(p => p.name).filter(p => p !== g.project?.name)
  return (g.tips ?? []).filter(t => TIP_WHEN[t.kind]?.(s, now) && !isElsewhere(t.title, others))
}

const mins = (s: number) => (s < 60 ? '<1m' : `${Math.floor(s / 60)}m`)
// the cache's state as the app's Top turns card draws it, three slots and the minutes left (no word): each slot a third of
// the lifetime, 🔥 while warm, ❄ once spent, warm first (🔥🔥❄ 30m of 1h; owner 2026-11-21); the group and the time in the
// state's colour: warm (Claude clay), cooling (5 minutes or less left: the warn amber), cold (the snowflake blue, ❄❄❄, an
// empty meter). Both glyphs take 2 cells: 🔥 is wide; ❄ is written in its text form (U+FE0E) and a space, as an emoji form would draw wide in some terminals.
export const WARM = '#d97757', COLD = '#5aa9e6', COOLING_S = 300, FLAME = '\u{1F525}', FLAKE = '\u2744\uFE0E '
const stateOf = (c: NonNullable<ReturnType<typeof cacheOf>>, isWorking: boolean) => {
  const t = TTL_S[c.ttl], hot = !c.warm ? 0 : isWorking || c.left > (2 * t) / 3 ? 3 : c.left > t / 3 ? 2 : 1 // warm slots: time left above a slot's lower bound
  return { glyph: FLAME.repeat(hot) + FLAKE.repeat(3 - hot), role: !c.warm ? COLD : !isWorking && c.left <= COOLING_S ? 'warn' : WARM }
}

/** The card w wide: title "Session" with its status top right (⠦⠆⠃⠋⠉⠙⠘⠰⠴⠤ busy / ◻ idle: one width, so the glyph keeps its column); model and effort, turns;
 *  context (a Braille meter, %, used / window); this session's Ŧ and ≈ $, its last turn; on Pro the cache (🔥🔥🔥 43m warm, 🔥❄❄ 3m cooling, ❄❄❄ cold, a
 *  meter of its time left and the minutes; cold). */
export function sessionCard(s: Session, w: number, now: number, pro: boolean): Line[] {
  const iw = w - 4
  const status: Line[number] = s.isWorking ? ['ok', `${SPIN[Math.floor(now * SPIN_FPS) % SPIN.length]} busy`] : ['dim', '◻ idle'] // a turn running: the spinner, a frame each 100 ms
  const title = cut('Session', Math.max(w - status[1].length - 7, 1))
  const top: Line = [['dim', '┌ '], ['bold', title], ['dim', ' ' + '─'.repeat(Math.max(w - title.length - status[1].length - 6, 1)) + ' '], status, ['dim', ' ┐']] // the title bold in normal ink, as every card (owner 2026-11-21)
  const lr = (l: Line, r: Line): Line => { // l cut first, r kept, exactly iw
    const rw = r.reduce((a, [, t]) => a + wid(t), 0)
    return merge([...fit(l, Math.max(iw - rw - 1, 0)), [null, ' '], ...r])
  }
  const c = pro ? cacheOf(s, now) : null
  const ctxR = s.ctxPct === null ? ' –' : ` ${String(Math.round(s.ctxPct)).padStart(3)}%`
  const ctxD = s.ctxTokens !== null && s.ctxWindow ? `  ${kn(s.ctxTokens)}/${kn(s.ctxWindow)}` : ''
  const st = c && stateOf(c, s.isWorking)
  const cacheD = !c || !st ? '' : ` ${st.glyph}` + (c.warm ? ` ${s.isWorking ? 'now' : mins(c.left)}` : ''), cacheT = c ? ` (${c.ttl})` : '' // the glyph and the time, no word
  const mark = s.ctxPct !== null && s.ctxPct >= 70 ? level(s.ctxPct) : '' // △ / ▲: never colour alone
  const rw = Math.max(ctxR.length + (mark ? 2 : 0) + ctxD.length, wid(cacheD) + cacheT.length), n = Math.max(iw - 6 - rw, 3) // one meter width: the rows compare
  const rows: Line[] = [
    lr([[(HUE.claude ?? '') + '!', modelName(s.model) || '–'], ...(s.effort ? [[null, '  ' + effortOf(s.effort)[0] + ' '], [HUE.claude ?? null, effortOf(s.effort)[1]]] as Line : [])], // the model bold in Claude's colour, the effort word in plain ink, its steps in Claude's colour (not bold)
      [['dim', `${s.turns} turn${s.turns === 1 ? '' : 's'}`]]),
    merge([['dim', 'ctx   '], ...meter(s.ctxPct === null ? 0 : s.ctxPct / 100, n, null, s.ctxPct === null ? 'ok' : level(s.ctxPct)),
      ['bold', ctxR], ...(mark ? [[mark, ' ' + LEVEL[mark]] as Line[number]] : []), ['dim', ctxD]]),
    lr([[null, tok(s.tok)], ...(s.usd !== null ? [['dim', '  ' + usd(s.usd)] as Line[number]] : [])],
      [['dim', s.lastTurnAt === null ? '' : 'last ' + day(s.lastTurnAt, now)]]),
  ]
  if (c && st) rows.push(merge([['dim', 'cache '], ...meter(c.warm ? (s.isWorking ? 1 : c.left / TTL_S[c.ttl]) : 0, n, null, st.role),
    [null, ' '.repeat(Math.max(rw - wid(cacheD) - cacheT.length, 0))], [st.role, cacheD], ['dim', cacheT]])) // the meter in the state's colour; cold: empty; the time at the right edge
  return [top, ...rows.map((r): Line => merge([['dim', '│ '], ...fit(r, iw), ['dim', ' │']])), [['dim', '└' + '─'.repeat(w - 2) + '┘']]]
}
