// claude plugin test addons/claude-mod: the mod against the engine. The rows themselves are checked line for line
// against glance_text.py in tests/claude_mod.test.mjs at the repo root.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const NOW = Math.floor(Date.now() / 1000)
const PRO = {
  glance: 1, generated_at: new Date(NOW * 1000).toISOString(), tier: 'pro', stale: false, level: 'bad', line: '',
  quota: [{ provider: 'claude', window: '5h', used_pct: 38, resets_at: NOW + 3600, runs_out_at: NOW + 1800, projected_pct: 120, level: 'bad', stale: false }],
  use: { today: { tok: 12_000_000, usd: 9 }, d7: { tok: 1, usd: 1 }, d30: { tok: 1, usd: 1 } },
  machines: [{ name: 'pc', live: true, last_seen: new Date(NOW * 1000).toISOString(), today_tok: 5, h24: [1, 2, 3] }],
  spend: { days: [{ date: '2026-11-20', tok: 5, usd: 1 }] },
  alerts: [{ id: 'claude:5h:1:90', level: 'bad', title: 'Claude 5h', body: 'Hits its limit approx. 16:40, before the reset at 19:20',
    text: 'Claude 5h hits its limit approx. 16:40, before the reset at 19:20', hits_at: NOW + 1800, resets_at: NOW + 3600, burn: 14, to_last: 9, per: 'h' }],
  tip: { name: 'Steady cache', title: 'Cache holds' },
}
const FREE = { ...PRO, tier: 'free', tip: null, alerts: [], level: 'ok',
  quota: PRO.quota.map(q => ({ ...q, runs_out_at: null, projected_pct: null, level: 'ok' })) }

const PANE = {
  plugin: 'quotasense', component: 'Pane', requestId: 'quotasense',
  props: { title: 'QuotaSense', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const
const BAND = {
  plugin: 'quotasense', component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} },
  viewport: { columns: 100, rows: 40, isFullscreen: false },
} as const

// The engine beneath the mod: the server answers `served` (null: down), the CLI `cli` (null: missing).
function world(on: On, served: unknown, cli: unknown = null, stored: Record<string, unknown> = {}) {
  const clock = mock.clock(on, { now: NOW * 1000 })
  mock.store(on, stored)
  const toasts: string[] = []
  const fetched: string[] = []
  on('command.register', () => ({ value: { command: 'quotasense' } }))
  const opens: string[] = []
  on('ui.open', (_, e) => { opens.push(e.id); return { value: { isPlaced: true } } })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('http.fetch', (_, e) => {
    fetched.push(e.url)
    return served ? { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(served) } } : { deny: 'connection refused' }
  })
  on('process.run', () => ({ value: cli ? { exitCode: 0, stdout: JSON.stringify(cli), stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
    : { exitCode: 127, stdout: '', stderr: 'not found', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('ui.toast', (_, e) => { toasts.push(e.text); return { value: undefined } })
  return { clock, toasts, fetched, opens }
}

// This Claude Code session as the engine reports it: a plan (rate limits) or an API key (none)
function seat(on: On, isPlan = true) {
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 76_000, window: 200_000, percent: 38 },
    rateLimits: isPlan ? [{ kind: 'five_hour', percentUsed: 38 }] : [], cost: { usd: 3.4 } } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.turns', () => ({ value: 12 }))
  on('classic.SessionStart', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.text, reason: 'end_turn' as const, ...('usage' in e && e.usage ? { usage: e.usage } : {}) }))
}
const texts = async (ui: { findAll: (q: { type: string }) => Promise<{ text: string }[]> }) => (await ui.findAll({ type: 'Text' })).map(t => t.text)
const lines = (rows: string[]) => rows.filter((r, i) => r.length > 2 && /^[┌│└]/.test(r) && /[┐│┘]$/.test(r) && r !== rows[i - 1]) // whole card lines, not their spans (a one-span border repeats)
const wid = (r: string) => [...r].reduce((n, ch) => n + (ch === '\uFE0E' ? 0 : ch.codePointAt(0)! >= 0x1f000 ? 2 : 1), 0) // terminal cells
const colorOf = async (ui: { findAll: (q: { type: string }) => Promise<{ text: string; props: { color?: string } }[]> }, text: string) =>
  (await ui.findAll({ type: 'Text' })).find(t => t.text === text)?.props.color // the span drawn with exactly this text
const card = (rows: string[]) => { const l = lines(rows); return l.slice(l.findIndex(r => r.startsWith('┌ Session')), l.findIndex(r => r.startsWith('┌ Quota'))) }

test('Pro: band shows the run-out time, the pane draws Now with alert on top', async ($, on) => {
  const w = world(on, PRO)
  await $.session.start({ cwd: '/home/u/projects/QuotaSense', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  expect(w.fetched[0]).toBe('http://127.0.0.1:8765/glance.json?project=%2Fhome%2Fu%2Fprojects%2FQuotaSense')

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text' }))?.text).toMatch(/^5h 38% · hits limit ≈ \S+ · today Ŧ 12M$/)
  await band.unmount()

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const rows = (await ui.findAll({ type: 'Text' })).map(t => t.text)
    const at = rows.indexOf(' Now ') // the header's chosen tab, then the line's last │
    expect(at > 0 && rows[at + 1] === '│').toBe(true)
    const card = rows.findIndex(r => r === 'Claude 5h limit') // the title is its own span, bold; ⚠︎ sits in the border's span
    expect(card > at).toBe(true) // the alert card under the switch
    expect(rows.slice(card).some(r => /^│ Hits limit +≈ +\S+ │$/.test(r))).toBe(true) // the time at the card's right edge
    expect(rows.slice(card).some(r => /^│ Blocked for +≈ 30m │$/.test(r))).toBe(true) // resets_at - hits_at
    expect(rows.slice(card).some(r => /^│ Burn rate +≈ 14%\/h │$/.test(r))).toBe(true) // the pace now
    expect(rows.some(r => r.includes('To last'))).toBe(false) // removed (owner 2026-11-21)
    expect(rows.findIndex(r => r === 'Session') > card).toBe(true) // the session card under the alert cards
    expect(rows.some(r => r.startsWith('Tip'))).toBe(false) // no tip line: a tips card comes later
    for (const r of rows) expect(r.replace(/\uFE0E/g, '').length <= 40).toBe(true) // cells: ⚠︎'s variation selector takes none
    await ui.unmount()
  }
})

test('Free: band shows the reset, no forecast, no tip', async ($, on) => {
  const w = world(on, FREE)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text' }))?.text).toMatch(/^5h 38% · ↻ \S+ · today Ŧ 12M$/)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const rows = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')
  expect(rows.includes('≈') || rows.includes('approx.') || /^Tip/m.test(rows)).toBe(false)
})

test('two tabs: Now with the Quota and Machines cards, Usage with Last 24 hours', async ($, on) => {
  const w = world(on, PRO)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /^┌ Machines ─+ 1 of 1 live ┐$/ })).toBeDefined()
  const now = (await ui.findAll({ type: 'Text' })).find(t => t.text === ' Now ')!, use = (await ui.findAll({ type: 'Text' })).find(t => t.text.trim().startsWith('Us'))!
  expect(now.props.bold && now.props.backgroundColor === '#fac800').toBe(true) // the chosen tab: bold dark text on the brand fill
  expect(!use.props.color && !use.props.bold && !use.props.dimColor).toBe(true) // the others in normal ink and weight
  await ui.press({ key: 'spend' })
  expect(await ui.find({ type: 'Text', text: ' Usage ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^30 days/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^┌ Last 24 hours/ })).toBeDefined()
})

test('title row: [Q] bold brand, QuotaSense bold, pro, the version dim at the right edge', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], version: '796' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  const t = await ui.findAll({ type: 'Text' })
  const qs = t.find(x => x.text === '[Q]')!
  expect(qs.props.color === '#fac800' && qs.props.bold).toBe(true)
  const name = t.find(x => x.text === 'QuotaSense')!
  expect(name.props.bold && !name.props.color && !name.props.dimColor).toBe(true) // normal ink, bold
  const pro = t.find(x => x.text === 'ᵖʳᵒ')!
  expect(pro.props.color === '#fac800' && !pro.props.bold).toBe(true)
  expect(t.find(x => x.text === 'v796')?.props.dimColor).toBe(true)
  expect(t.some(x => x.text === '[Q] QuotaSenseᵖʳᵒ' + ' '.repeat(23) + 'v796')).toBe(true) // one row, 44 cells
})

test('Projects tab: the switch slot opens it; ▪ marks this project', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], project: { name: 'QuotaSense', today_tok: 1, d30_tok: 2, d30_usd: 1 },
    projects: [{ name: 'Big', tok: 9e6, usd: 80, last: NOW - 86400 * 3 }, { name: 'QuotaSense', tok: 5e5, usd: 4.5, last: NOW, hosts: [0] }] })
  await $.session.start({ cwd: '/home/u/projects/QuotaSense', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'projects' })
  expect(await ui.find({ type: 'Text', text: ' Projects ' })).toBeDefined()
  const rows = lines(await texts(ui))
  expect(rows[0]).toMatch(/^┌ Projects ─+ 30 days ┐$/)
  expect(rows.some(r => /^│ ▪ QuotaSense /.test(r))).toBe(true)
  expect(rows.some(r => /^│ ▪ QuotaSense +pc +\d\d:\d\d │$/.test(r))).toBe(true) // its machine's tag, then last active
  expect((await colorOf(ui, 'pc'))).toBe('#1ee4f6') // in the Machines card's colour
  expect(rows.some(r => r.startsWith('┌ Session'))).toBe(false) // the session card is on Now only
  for (const r of rows) expect(wid(r)).toBe(44)
})

test('Projects tab: the 24h | 7d | 30d switch re-ranks the card, 30d first', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], projects: [{ name: 'Big', tok: 9e6, usd: 80, last: NOW - 86400 * 3 }],
    projects_win: { '24h': [{ name: 'Today', tok: 5e5, usd: 4.5, last: NOW }], '7d': [] } })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'projects' })
  expect(lines(await texts(ui)).some(r => /^│   Big /.test(r))).toBe(true)
  await ui.press({ key: '24h' })
  const rows = lines(await texts(ui))
  expect(rows[0]).toMatch(/^┌ Projects ─+ 24 hours ┐$/)
  expect(rows.some(r => /^│   Today /.test(r)) && !rows.some(r => /Big/.test(r))).toBe(true)
  await ui.press({ key: '7d' })
  expect(lines(await texts(ui)).some(r => r.includes('No projects in 7 days'))).toBe(true)
})

test('Trends tab: Weekly rhythm and Shell commands, every line the pane wide', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], trends: { rhythm: Array(7).fill('012345'.repeat(4)), shell: [['git', 6e6, 60], ['Other', 4e6, 40]], activity: [['Coding', 5e6, 100]] } })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'trends' })
  expect(await ui.find({ type: 'Text', text: ' Trends ' })).toBeDefined()
  const rows = lines(await texts(ui))
  expect(rows[0]).toMatch(/^┌ Weekly rhythm ─+ 30 days ┐$/)
  expect(rows.some(r => /^│ Mo [▪▫]{37} │$/.test(r))).toBe(true)
  expect(rows.findIndex(r => r.startsWith('┌ Activity')) < rows.findIndex(r => r.startsWith('┌ Shell commands'))).toBe(true)
  expect(rows.some(r => /^│ Coding +■+ +Ŧ\u20095\.0M +100% │$/.test(r))).toBe(true)
  expect(rows.some(r => /^┌ Shell commands ─+ 30 days ┐$/.test(r)) && rows.some(r => /^│ git +■+ +Ŧ\u20096\.0M +60% │$/.test(r))).toBe(true)
  for (const r of rows) expect(wid(r)).toBe(44)
})

const TIPS = [{ kind: 'cache-ttl', name: '1-hour cache', title: 'The cache goes cold during short breaks' },
  { kind: 'long-thread', name: 'Fresh session', title: 'Threads carry too much context' },
  { kind: 'setup-token', name: 'Setup token', title: 'Claude sign-in on PC keeps running out' }]

test('Tips tab: only the tips this session fits (cold cache yes, 38% context no, set-up never)', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], tips: TIPS })
  seat(on, false)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 18 * 60 })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'tips' })
  expect(await ui.find({ type: 'Text', text: ' Tips ' })).toBeDefined()
  const rows = lines(await texts(ui))
  expect(rows).toEqual(['┌ 1-hour cache ' + '─'.repeat(28) + '┐', '│ The cache goes cold during short breaks  │', '└' + '─'.repeat(42) + '┘']) // one card, its name the title
})

test('Tips tab: a title naming another listed project is left out, this project kept', async ($, on) => {
  const w = world(on, { ...PRO, alerts: [], project: { name: 'QuotaSense', today_tok: 1, d30_tok: 1, d30_usd: 1 },
    projects: [{ name: 'QuotaSense', tok: 2, usd: 1, last: NOW }, { name: 'Atlas', tok: 1, usd: 1, last: NOW }],
    tips: [{ kind: 'output-heavy', name: 'Short replies', title: 'Threads in Atlas reply at length' },
      { kind: 'subagent-cost', name: 'Subagent model', title: 'Subagents in QuotaSense use a large share' },
      { kind: 'output-heavy', name: 'Short replies', title: 'Atlasmap replies run long' }] })
  seat(on)
  await $.session.start({ cwd: '/home/u/projects/QuotaSense', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'tips' })
  const all = lines(await texts(ui)).join('\n')
  expect(all.includes('Subagents in QuotaSense')).toBe(true)
  expect(all.includes('reply at length')).toBe(false)
  expect(all.includes('Atlasmap replies')).toBe(true) // a whole word only
})

test('Tips tab, Free: the Pro line', async ($, on) => {
  const w = world(on, { ...FREE, tips: [] })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  await ui.press({ key: 'tips' })
  expect(lines(await texts(ui)).some(r => r.startsWith('│ Pro shows tips from your own usage'))).toBe(true)
})

test('Free: both tabs, Usage included', async ($, on) => {
  const w = world(on, FREE)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'spend' })
  expect(await ui.find({ type: 'Text', text: /^Today .*≈ \$9\.00$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^30 days/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Tip/ })).toBeUndefined()
})

test('fullscreen: no band, the pane opens instead', async ($, on) => {
  const w = world(on, PRO)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const band = await $.ui.mount({ ...BAND, viewport: { ...BAND.viewport, isFullscreen: true }, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  expect(w.opens).toEqual(['quotasense'])
})

test('each alert id toasts once, also across sessions', async ($, on) => {
  const w = world(on, PRO, null, { 'seen-alerts': ['old:id'] })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  await w.clock.advance(60_000)
  await w.clock.advance(60_000)
  expect(w.toasts).toEqual(['QuotaSense: Claude 5h hits its limit approx. 16:40, before the reset at 19:20'])
  expect(w.fetched.length >= 3).toBe(true)
})

test('server down: the CLI answers', async ($, on) => {
  const w = world(on, null, FREE)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text' }))?.text).toMatch(/^5h 38% · ↻ /)
})

test('nothing reachable: the pane says so, no band', async ($, on) => {
  const w = world(on, null, null)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text' }))?.text).toMatch(/not running here/)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /5h/ })).toBeUndefined()
})

test('Session (Pro, a plan): model, context meter, Ŧ and ≈ $, turns, the cache warm for an hour', async ($, on) => {
  const w = world(on, PRO)
  seat(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 18 * 60 })
  await w.clock.settle()
  for (const cols of [44, 64]) {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: cols } })
    const c = card(await texts(ui))
    expect(c[0]).toMatch(/^┌ Session ─+ ◻ idle ┐$/) // its status top right, square as the Machines card's
    expect(c[1]).toMatch(/^│ Opus 5\.5 +12 turns │$/)
    expect(c[2]).toMatch(/^│ ctx   [■□]+  38%  76k\/200k +│$/)
    expect(c[3]).toMatch(/^│ Ŧ\u20090 +≈ \$3\.40 +last \d\d:\d\d │$/)
    expect(c[4]).toMatch(/^│ cache [■□]+ +\u{1F525}{3} 42m \(1h\) │$/u) // three warm slots (over 40m left) and the minutes, no word
    expect((await colorOf(ui, ' \u{1F525}\u{1F525}\u{1F525} 42m'))).toBe('#d97757') // warm: Claude clay, the whole group and the time
    expect((await ui.findAll({ type: 'Text' })).some(t => /^■+$/.test(t.text) && t.props.color === '#d97757' && t.props.bold)).toBe(true) // the meter in the state's colour, used cells bold
    expect((await ui.findAll({ type: 'Text' })).some(t => /^■+$/.test(t.text) && t.props.color === '#3a3f52' && t.props.bold)).toBe(false) // unused cells not bold
    expect(c.map(wid)).toEqual(c.map(() => cols)) // exactly the pane wide in cells: 🔥 counts 2
    expect(c[2]!.search(/[■□]/) === c[4]!.search(/[■□]/)).toBe(true) // one meter column
    await ui.unmount()
  }
})

test('Session: an API key writes for five minutes, so 18 minutes away is cold', async ($, on) => {
  const w = world(on, PRO)
  seat(on, false)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 18 * 60 })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  const c = card(await texts(ui))
  expect(c[4]).toMatch(/^│ cache ■+ +(\u2744\uFE0E ){3} \(5m\) │$/) // cold: three spent slots, each the snowflake in its text form and a space (2 cells); the meter empty
  expect(c.map(wid)).toEqual(c.map(() => 44))
  expect((await colorOf(ui, ' ' + '\u2744\uFE0E '.repeat(3)))).toBe('#5aa9e6') // every slot spent: the app's snowflake blue
  expect((await colorOf(ui, '■'.repeat(19)))).toBe('#3a3f52') // an empty meter is all track
})

test('Session (Free): everything but the cache timer, which is Pro', async ($, on) => {
  const w = world(on, FREE)
  seat(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 60 })
  await w.clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  const c = card(await texts(ui))
  expect(c.length).toBe(5) // title, 3 rows, bottom
  expect(c.join('\n').includes('cache')).toBe(false)
  await ui.press({ key: 'spend' })
  expect((await texts(ui)).some(r => r.startsWith('┌ Session'))).toBe(false) // Now only
})

test('Session: a turn shows working, then adds its Ŧ (no cache reads) and its time', async ($, on) => {
  const w = world(on, PRO)
  seat(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  await $.turn.start({ text: 'hi', turnId: 't1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44 } })
  const head = card(await texts(ui))[0]!
  expect(head).toMatch(/[⠦⠆⠃⠋⠉⠙⠘⠰⠴⠤] busy ┐$/) // the spinner while the turn runs
  expect((await colorOf(ui, head.slice(-8, -2)))).toBe('success')
  await $.turn.complete({ turnId: 't1', text: 'ok', answer: 'ok', durationMs: 1000, isAborted: false, reason: 'end_turn',
    usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 900_000, cache_creation_input_tokens: 2_000_000,
      ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 2_000_000, model: 'claude-opus-5-5' } } as never)
  const c = card(await texts(ui))
  expect(c[0]).toMatch(/◻ idle ┐$/)
  expect(c[3]).toMatch(/^│ Ŧ\u20092\.0M /) // 1,000 + 500 + 2,000,000 written; the 900k read is not Ŧ
  expect(c[4]).toMatch(/\u{1F525} (59|60)m \(1h\)/u)
})

test('the full Now tab fits about 40 rows at 44 columns', async ($, on) => {
  const w = world(on, PRO)
  seat(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const tall = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 44, scroll: { offset: 0, bodyRows: 80 } } })
  const rows = await texts(tall)
  expect(rows.some(r => r === '')).toBe(false) // no blank lines
})

// the cache slots are thirds of its lifetime, warm first: 30m of 1h two warm; 4m 10s of 5m three, 2m 30s two
for (const [plan, away, re] of [[true, 30 * 60, /^│ cache [■□]+ +\u{1F525}{2}\u2744\uFE0E  30m \(1h\) │$/u],
  [false, 50, /^│ cache [■□]+ +\u{1F525}{3} 4m \(5m\) │$/u], [false, 150, /^│ cache [■□]+ +\u{1F525}{2}\u2744\uFE0E  2m \(5m\) │$/u]] as const) {
  test(`Session: cache slots, ${away}s after the last turn on ${plan ? 'a plan (1h)' : 'an API key (5m)'}`, async ($, on) => {
    const w = world(on, PRO)
    seat(on, plan)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: away })
    await w.clock.settle()
    for (const cols of [44, 64]) {
      const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: cols } })
      const c = card(await texts(ui))
      expect(c[4]).toMatch(re)
      if (away === 30 * 60) expect((await colorOf(ui, ' \u{1F525}\u{1F525}\u2744\uFE0E  30m'))).toBe('#d97757') // the whole group in the state's colour
      expect(c.map(wid)).toEqual(c.map(() => cols)) // every row exactly the pane wide: 🔥 and ❄︎ take 2 cells each
      await ui.unmount()
    }
  })
}

test('Session: 5 minutes or less left (not working) is cooling, in amber', async ($, on) => {
  const w = world(on, PRO)
  seat(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'resume', seconds_since_last_response: 57 * 60 })
  await w.clock.settle()
  for (const cols of [44, 64]) {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: cols } })
    const c = card(await texts(ui))
    expect(c[4]).toMatch(/^│ cache [■□]+ +\u{1F525}(\u2744\uFE0E ){2} 3m \(1h\) │$/u) // one warm slot, two spent
    expect(c.map(wid)).toEqual(c.map(() => cols)) // the right border lines up with 🔥 in the row
    expect((await colorOf(ui, ' \u{1F525}' + '\u2744\uFE0E '.repeat(2) + ' 3m'))).toBe('warning') // cooling: LEVEL warn amber, the whole group, the meter too
    expect((await ui.findAll({ type: 'Text' })).some(t => /^■+$/.test(t.text) && t.props.color === 'warning' && t.props.bold)).toBe(true) // 'warn!': its named colour, bold
    expect((await texts(ui)).join('').match(/[\u25cf\u25cb\u25d0]|warm|cooling|cold/u)).toBeNull() // squares, never round dots; no state words
    await ui.unmount()
  }
})

test('/quotasense <tab> prints that tab as text; a wrong tab names the right ones', async ($, on) => {
  const w = world(on, PRO)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await w.clock.settle()
  const r = await $.command.run({ command: 'quotasense', args: 'usage' })
  expect(r.text.includes('Today')).toBe(true)
  expect(r.text.includes('\x1b[')).toBe(false)
  expect((await $.command.run({ command: 'quotasense', args: 'nope' })).text).toBe('Unknown tab "nope". Try: now, usage, projects, trends, tips.')
  expect(w.opens).toEqual([])
})
