// The QuotaSense glance JSON feed as text rows: a port of the app's text renderer, with the same tabs,
// rows and order, plus the one-line band and the alert de-dupe. Pure functions, no `$`: register.tsx draws them and
// tests/claude_mod.test.mjs checks them line for line against glance_text.py, plain and in ANSI. Display only, no
// licence logic: Free is whatever the glance says (no forecast, no tip, no 24 h strip). A line is spans: Row is one
// [role, text] span, role a level (ok warn bad), dim, brand, a #rrggbb series colour, or null for normal ink.
import type { Glance, Machine, ProviderLine, Quota, Row } from '../types'

// the app's tab order: id, label, the label when the full ones do not fit; the old machines tab id shows Now
export const TABS = [['now', 'Now', 'Now'], ['spend', 'Usage', 'Use'], ['projects', 'Projects', 'Prj'], ['trends', 'Trends', 'Tre'], ['tips', 'Tips', 'Tip']] as const
const NAMES: Record<string, string> = { claude: 'Claude', codex: 'Codex', ollama: 'Ollama', antigravity: 'Antigravity' }
export const LEVEL: Record<string, string> = { warn: '△', bad: '▲' } // level as a glyph too, never colour alone
export const ALERT = '\u26A0\uFE0E ' // an alert card's mark, its text form (U+FE0E) and a space, as ❄ in the session card
// = SERIES in pwa/app.js and the dark-theme --sN values in pwa/style.css (terminals are dark)
export const HUE: Record<string, string> = { claude: '#d97757', codex: '#3a94fe', ollama: '#5c708c', antigravity: '#537fc4' }
const ANSI: Record<string, string> = { ok: '32', warn: '33', bad: '38;2;255;30;30', dim: '2', brand: '33;1', bold: '1',
  seg: '1;48;2;250;200;0;38;2;26;31;37' } // seg: the switch's chosen tab, bold --ink-on-brand text on the --brand fill
const RED = '#ff1e1e', MUTED = '#98a2ae' // a true red (owner 2026-11-21: the app's pink --bad read as pink, not red) and dark --muted: the prediction, red when it reaches the limit
// = the Machines card's machine colours, dark --h0..--h5 in pwa/style.css (Settings machine order)
const HOST = ['#1ee4f6', '#77682e', '#e50a7a', '#8afd90', '#6a45f0', '#ab68ba']
const TRACK = '#3a3f52' // unused cells and the chart baseline: between --line and --muted, so filled cells stand out
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY2 = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] // the app's weekday form in times

// Python's format rounds a tie to even (12.5M reads 12M); toFixed rounds it up: this matches glance_text.py
const fix = (x: number, d = 0) => {
  const y = x * 10 ** d, r = Math.round(y)
  return ((Math.abs(y % 1) === 0.5 && r % 2 ? r - 1 : r) / 10 ** d).toFixed(d)
}
const commas = (v: number) => fix(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
// = advice._tok: Ŧ, a thin space, then 1.2B / 12M / 1.2M / 340k / 999
export const tok = (v: number) => {
  v = Number(fix(v || 0))
  return 'Ŧ ' + (v >= 1e9 ? fix(v / 1e9, 1) + 'B' : v >= 1e7 ? fix(v / 1e6) + 'M'
    : v >= 1e6 ? fix(v / 1e6, 1) + 'M' : v >= 1e3 ? fix(v / 1e3) + 'k' : commas(v))
}
// usd is plan-equivalent list price, never money spent: always ≈ (the text panels' approx.)
export const usd = (v: number) => '≈ $' + (v >= 100 ? commas(v) : fix(v || 0, 2))

const pad = (n: number) => String(n).padStart(2, '0')
// = glance_text._when: "Sa 16:00", today "   19:20" (the day's room kept, so times line up); keep=false drops it
export const at = (epoch: number, now: number, keep = true) => {
  const d = new Date(epoch * 1000), hm = pad(d.getHours()) + ':' + pad(d.getMinutes())
  return d.toDateString() === new Date(now * 1000).toDateString() ? (keep ? '   ' : '') + hm : DAY2[d.getDay()] + ' ' + hm
}
export const ago = (iso: string | null | undefined, now: number) => {
  const t = Date.parse(String(iso))
  if (!isFinite(t)) return '·'
  const s = now - t / 1000
  return s < 120 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago'
}

export const cut = (s: string, w: number) => (s.length <= w ? s : s.slice(0, Math.max(w - 1, 0)) + '…')
const clamp01 = (x: number) => Math.max(0, Math.min(x || 0, 1))

/** A quota bar of n six-dot Braille cells as [kind, char], whole cells only: used ■, pace ■ ending in ■ (Pro), track ■ (its tone tells
 *  it apart; □ without colour), limit red ■. Any use shows a cell. = glance_text._cells */
function cells(frac: number, n: number, pace: number | null = null): [string, string][] {
  n = Math.max(n, 0)
  const u = frac > 0 ? Math.max(Math.round(clamp01(frac) * n), 1) : 0, p = pace === null ? 0 : Math.round(clamp01(pace) * n)
  const out = Array.from({ length: n }, (_, i): [string, string] => i < u ? ['used', '■'] : i < p ? ['pace', i === p - 1 ? '■' : '■'] : ['track', '■'])
  if (pace !== null && pace >= 1 && n) out[n - 1] = ['limit', '■'] // the forecast's end at the limit, red
  return out
}
export const bar = (frac: number, n: number, pace: number | null = null) => cells(frac, n, pace).map(([k, c]) => (k === 'track' ? '□' : c)).join('') // plain: the track as □

/** A Braille bar of n cells, whole cells as the quota bars: ■ filled (any use shows one) on a □ track (drawn ■ in the
 *  track tone where there is colour). = glance_text.dots */
export const dots = (frac: number, n: number) => {
  const u = frac > 0 ? Math.max(Math.round(clamp01(frac) * n), 1) : 0
  return Array.from({ length: Math.max(n, 0) }, (_, i) => (i < u ? '■' : '□')).join('')
}
/** A Braille strip two rows tall: two values a cell, idle the 1-dot baseline, use 2..8 dots (square root of top); [upper, lower]. = glance_text.spark */
const EIGHTHS = ' ▁▂▃▄▅▆▇█' // block eighths: the Last 24 hours bars (owner 2026-11-22, was Braille). = glance_text.spark
export const spark = (vals: number[], top = 0) => {
  top = top || Math.max(0, ...vals) || 1
  let up = '', lo = ''
  for (let i = 0; i < vals.length; i += 2) {
    const v = Math.max(...vals.slice(i, i + 2)), h = v ? Math.min(Math.floor(Math.sqrt(Math.min(v / top, 1)) * 15), 14) + 2 : 1
    up += EIGHTHS[Math.max(h - 8, 0)]
    lo += EIGHTHS[Math.min(h, 8)]
  }
  return [up, lo] as const
}

export type Line = Row[]
// spans with no empty text, neighbours of one role joined
export const merge = (spans: Line): Line => {
  const out: Line = []
  for (const [r, t] of spans) {
    const last = out[out.length - 1]
    if (t && last && last[0] === r) last[1] += t
    else if (t) out.push([r, t])
  }
  return out
}
const barSpans = (s: string, role: string | null): Line => merge([...s].map((c): Row => (c === '□' ? [TRACK, '■'] : [role, c]))) // the track ■ in the track tone
/** A quota bar as spans: used in role and bold, the prediction muted (red when it reaches the limit), the limit mark red. */
export const meter = (frac: number, n: number, pace: number | null, role: string | null): Line => {
  const tone: Record<string, string | null> = { used: role && role + '!', pace: pace !== null && pace >= 1 ? RED : MUTED, limit: RED, track: TRACK }
  return merge(cells(frac, n, pace).map(([k, c]): Row => [tone[k]!, c]))
}
// terminal cells: an emoji past U+1F000 (the session card's 🔥) takes 2, a variation selector none; else one a code point
export const wid = (s: string) => {
  let n = 0
  for (const ch of s) { const c = ch.codePointAt(0)!; n += c === 0xfe0e || c === 0xfe0f ? 0 : c >= 0x1f000 ? 2 : 1 }
  return n
}
// the head of s that fits k cells, never splitting a character
const head = (s: string, k: number) => {
  let out = ''
  for (const ch of s) { if (wid(out + ch) > k) break; out += ch }
  return out
}
// spans cut to w cells (… at the cut, in that span's role) or padded with spaces to exactly w
export const fit = (spans: Line, w: number): Line => {
  const out: Line = []
  let left = w
  for (const [r, t] of spans) {
    if (wid(t) > left && left === 0 && out.length) { const [lr, lt] = out[out.length - 1]!; return merge([...out.slice(0, -1), [lr, head(lt, wid(lt) - 1) + '…']]) } // ran out on the span before
    if (wid(t) > left) { const h = head(t, Math.max(left - 1, 0)); return merge([...out, [r, h + '…' + ' '.repeat(Math.max(left - 1 - wid(h), 0))]]) }
    out.push([r, t])
    left -= wid(t)
  }
  return merge([...out, [null, ' '.repeat(left)]])
}

// = events._dur (app.js dur): "2d 3h", "1h 5m", "12m" from seconds; minutes rounded half to even, as Python's round
export const dur = (sec: number) => {
  const m = Number(fix(Math.max(0, sec) / 60)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60)
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`
}
const lr = (left: string, right: string, w: number) => {
  left = cut(left, Math.max(w - right.length - 1, 0))
  return cut(left + ' '.repeat(Math.max(w - left.length - right.length, 1)) + right, w)
}

/** A square card w wide (= glance_text._box), border in role edge, title bold in normal ink (owner 2026-11-21), right (if it fits) at the top border's
 *  right end; null is a ├─┤ rule. */
export function box(title: string, rows: (Line | null)[], w: number, edge = 'dim', right = '', mark = '', ink: string | null = 'bold'): Line[] {
  const iw = w - 4
  title = cut(title, w - 5 - wid(mark))
  const tw = wid(mark) + wid(title) // mark: a glyph before the title, in the border's role
  if (right && tw + right.length + 8 > w) right = ''
  const tail = right ? ` ${right} ┐` : '┐'
  return [
    merge([[edge, '┌ '], ...(mark ? [[edge + '!', mark] as Row] : []), [ink, title], [edge, ' ' + '─'.repeat(w - tw - 3 - tail.length) + tail]]), // the mark bold in the border's colour, the title bold in normal ink (owner 2026-11-21)
    ...rows.map((r): Line => (r === null ? [[edge, '├' + '─'.repeat(w - 2) + '┤']] : merge([[edge, '│ '], ...fit(r, iw), [edge, ' │']]))),
    [[edge, '└' + '─'.repeat(w - 2) + '┘']],
  ]
}

const NOT_STARTED = 'not started' // = the app's Quota row for a window not running
// = glance_text._old: a reading over an hour old (or stale) in place of the reset, its age as Machines' last seen ("9h ◷")
const old = (q: Quota, now: number) => q.seen && (q.stale || now - q.seen > 3600) ? since(now - q.seen) : q.stale ? 'stale' : ''

// one line per window; narrow: the bar gives way first (to 8 cells), then the reset's weekday, then a second line
function nowRows(g: Glance, w: number, now: number): Line[] {
  const qs = g.quota, iw = w - 4
  const lw = Math.min(Math.max(0, ...qs.map(q => q.window.length)), 8)
  const lv = qs.some(q => q.level in LEVEL) ? 2 : 0 // the " ▲" column, only when a row has a mark
  const fixed = iw - lw - 6 - lv - 2 // window, " 100%", " ▲", "  " before the reset
  let tails: string[] = [], tw = 0
  for (const short of [false, true]) {
    const ats = qs.map(q => q.resets_at === null ? null : short ? at(q.resets_at, now, false).slice(-5) : at(q.resets_at, now))
    const aw = Math.max(1, ...ats.map(a => a?.length ?? 0)) // no window running: "·" right-aligned under the times
    tails = qs.map((q, i) => old(q, now) || '↻ ' + (ats[i] ?? '·'.padStart(aw)))
    tw = Math.max(0, ...tails.filter((_, i) => qs[i]!.resets_at !== null).map(s => s.length), NOT_STARTED.length - 7 - lv)
    if (fixed - tw >= 8) break
  }
  const one = fixed - tw >= 8
  const n = one ? fixed - tw : iw - lw - 6 - lv
  const cards = new Map<string, Line[]>()
  qs.forEach((q, i) => {
    const pace = q.projected_pct === null ? null : q.projected_pct / 100
    const lvl = q.level
    const rows = cards.get(q.provider) ?? cards.set(q.provider, []).get(q.provider)!
    if (q.resets_at === null) { // no window running: the app's "not started" over the %, ▲ and reset, on the bare track
      rows.push(merge([['dim', q.window.padEnd(lw).slice(0, lw) + ' '], ...meter(0, n, null, 'ok'), ['dim', one ? NOT_STARTED.padStart(5 + lv + 2 + tw) : '']]))
      if (!one) rows.push([['dim', ' '.repeat(lw + 1) + NOT_STARTED]]) // narrow: under the bar, as the reset is
      return
    }
    const line: Line = [['dim', q.window.padEnd(lw).slice(0, lw) + ' '], ...meter(q.used_pct / 100, n, pace, lvl),
      ['bold', ` ${fix(q.used_pct).padStart(3)}%`], [lvl, ` ${LEVEL[lvl] ?? ' '}`.slice(0, lv)], ['dim', one ? `  ${tails[i]!.padStart(tw)}` : '']]
    rows.push(merge(q.stale ? line.map(([, t]): Row => ['dim', t]) : line))
    const below = [...(one ? [] : [tails[i]!]), ...(q.runs_out_at ? [`hits limit ≈ ${at(q.runs_out_at, now, false)}`] : [])]
    if (below.length) rows.push([['dim', ' '.repeat(lw + 1) + below.join(' · ')]])
  })
  // one Quota card: each provider a section, its name in its series colour (the only coloured text), then its rows
  const plans = g.plans ?? {} // the heading as the app's: "Claude Max", the plan dim
  const rows = [...cards].flatMap(([p, rs]): Line[] => [[[HUE[p] ?? null, NAMES[p] ?? p], ...(plans[p] ? [['dim', ' ' + plans[p]] as Row] : [])], ...rs])
  return rows.length ? box('Quota', rows, w) : [[['dim', 'No live quota reading']]]
}

/** Hour labels under the 24 h charts, placed by position (0, 6, 12, 18), a space clear of each other. = glance_text._axis */
function axis(hour: number, cells: number, len = cells * 2) { // len hours over the cells' 2 columns each, the last hour now
  const out = Array(cells).fill(' ')
  for (let j = 0; j < len; j++) {
    const hr = (((hour - (len - 1) + j) % 24) + 24) % 24, at = Math.floor(Math.ceil((j * cells * 2) / len) / 2), t = String(hr)
    if (hr % 6 === 0 && at + t.length <= cells && out.slice(Math.max(at - 1, 0), at + t.length + 1).every(c => c === ' ')) out.splice(at, t.length, ...t)
  }
  return out.join('')
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// = glance_text._day: "14:20" today, else "30 Nov" (local time)
export const day = (t: number, now: number) => {
  const d = new Date(t * 1000)
  return d.toDateString() === new Date(now * 1000).toDateString() ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : `${d.getDate()} ${MON[d.getMonth()]}`
}

// = glance_text._seen: last seen, compact: "now" (under 2 min), "20m ◷", "2h ◷", "3d ◷"; "·" never seen
const seen = (iso: string | null, now: number) => {
  const t = iso ? now - Date.parse(iso) / 1000 : NaN
  return !isFinite(t) ? '·' : since(t)
}
// = glance_text._since: t seconds ago, compact: "now", "20m ◷", "2h ◷", "3d ◷"
function since(t: number) {
  return t < 120 ? 'now' : t < 3600 ? `${Math.floor(t / 60)}m ◷` : t < 86400 ? `${Math.floor(t / 3600)}h ◷` : `${Math.floor(t / 86400)}d ◷`
}

// = glance_text._pcells: a provider line's cells as the app's Machines card writes them (version, plan, sign-in, last active)
function pcells(p: ProviderLine, now: number): [Row, Row, Row, Row] {
  const mark = (lv: string, t: string): Row => lv ? [lv, `${LEVEL[lv]} ${t}`] : ['dim', t]
  const si = p.si === 'to' && p.until ? 'to ' + day(p.until, now) : p.si === '–' ? '·' : p.si // si '–': the data's "not checked"
  const act: Row = p.hook_off ? ['warn', '△ hook off'] : ['dim', p.active ? day(p.active, now) : '·']
  return [mark(p.ver_lv, cut(p.ver, 10)), ['dim', cut(p.plan, 10)], mark(p.si_lv, si), act]
}

// the app's Machines card: per machine ◼ / ◻ and its name, a bar of today's Ŧ in its machine colour, △ / ▲ before the
// total, today's Ŧ and last seen; then one line per provider in columns shared by every machine: provider | version |
// plan | sign-in (▪ / ▫ its light) | last active. Plan gives way first, then version; then the sign-in ends in ….
// = glance_text._machines_card
function machinesCard(g: Glance, w: number, now: number): Line[] {
  const ms = g.machines, iw = w - 4
  if (!ms.length) return []
  const ps = ms.flatMap(m => (m.providers ?? []).map(p => [p, pcells(p, now)] as const))
  const reps = ms.map(m => seen(m.last_seen, now))
  const tw = Math.max(...reps.map(r => r.length), ...ps.map(([, c]) => c[3][1].length))
  const pn = Math.max(0, ...ps.map(([p]) => (NAMES[p.k] ?? p.k).length))
  const sw = Math.max(0, ...ps.map(([, c]) => 2 + c[2][1].length))
  const gap = ' '.repeat(iw < 44 ? 1 : 2) // narrow: one space between columns, so the sign-in keeps its words
  const room = iw - 2 - pn - 2 * gap.length - tw
  const cols = [0, 1].filter(i => ps.some(([, c]) => c[i]![1] !== '·'))
  const cwOf = (i: number) => Math.max(...ps.map(([, c]) => c[i]![1].length))
  while (cols.length && room - cols.reduce((a, i) => a + cwOf(i) + gap.length, 0) < sw) cols.pop() // plan gives way first, then version
  const toks = ms.map(m => tok(m.today_tok || 0)), kw = Math.max(...toks.map(s => s.length))
  const lvs = ms.map(m => (m.providers ?? []).some(p => p.lv === 'bad') ? 'bad' : (m.providers ?? []).some(p => p.lv === 'warn') ? 'warn' : '')
  const lw = lvs.some(Boolean) ? 2 : 0 // the "△ " column before the total, only when a row has a mark
  const rest = iw - 2 - 1 - lw - kw - gap.length - tw
  const nw = Math.min(Math.max(...ms.map(m => m.name.length)), Math.max(rest - 4, 4)) // the bar gives way first, to 3 cells
  const n = Math.max(rest - nw - 1, 0), top = Math.max(0, ...ms.map(m => m.today_tok || 0)) || 1
  const rows: Line[] = []
  ms.forEach((m, i) => {
    const hue = HOST[i] ?? null, lv = lvs[i]!
    rows.push(merge([[m.live ? 'ok' : 'dim', m.live ? '◼' : '◻'], [null, ' ' + cut(m.name, nw).padEnd(nw) + ' '],
      ...barSpans(dots((m.today_tok || 0) / top, n), hue && hue + '!'), [null, ' '], // used cells bold
      [lv || null, lv ? `${LEVEL[lv]} ` : ' '.repeat(lw)], [lv || null, toks[i]!.padStart(kw)], [null, gap], ['dim', reps[i]!.padStart(tw)]]))
    for (const p of m.providers ?? []) {
      const c = pcells(p, now)
      const mid: Line = cols.flatMap((j): Line => [[c[j]![0], c[j]![1].padEnd(cwOf(j))], [null, gap]])
      const siW = room - cols.reduce((a, j) => a + cwOf(j) + gap.length, 0)
      const si = fit([[p.si_lv || (p.si === '–' ? 'dim' : 'ok'), p.si === '–' ? '▫' : '▪'], [null, ' '], c[2]], Math.max(siW, 0))
      rows.push(merge([[null, '  '], [HUE[p.k] ?? null, (NAMES[p.k] ?? p.k).padEnd(pn)], [null, gap], ...mid, ...si,
        [null, gap], [c[3][0], c[3][1].padStart(tw)]]))
    }
  })
  const live = ms.filter(m => m.live).length
  return box('Machines', rows, w, 'dim', `${live} of ${ms.length} live`) // the count at the right (owner 2026-11-21)
}

// the app's Last 24 hours card (Bars): per machine its name and 24 h total, a 2-row chart in its colour on one shared
// scale (its busiest hour, ↑Ŧ, its 24 h ≈ $ under that), the current hour bold, an hour axis under the last chart. = glance_text._last24_card
function last24Card(g: Glance, w: number, now: number): Line[] {
  const ms = g.machines.map((m, i) => [i, m] as const).filter(([, m]) => m.h24?.length), iw = w - 4
  if (!ms.length) return []
  const top = Math.max(...ms.flatMap(([, m]) => m.h24!)) || 1 // one scale, so heights compare
  const peaks = ms.map(([, m]) => '↑' + tok(m.h24_peak ?? Math.max(...m.h24!))) // the exact figures when the glance has them, else the chart's
  const sums = ms.map(([, m]) => tok(m.h24_tok ?? m.h24!.reduce((a, v) => a + v, 0)))
  const costs = ms.map(([, m]) => m.h24_usd != null ? usd(m.h24_usd) : '') // under ↑Ŧ, on the lower row (owner 2026-11-21)
  const pw = Math.max(...[...peaks, ...costs].map(s => s.length)), sw = Math.max(...sums.map(s => s.length))
  const rows: Line[] = [], cells = Math.max(iw - 4 - pw, 1), len = ms[0]![1].h24!.length
  const slot = (k: number) => Math.floor((k * len) / (cells * 2)) // the hour a dot column draws: the chart fills the card's width (owner 2026-11-21)
  ms.forEach(([i, m], n) => {
    const hue = HOST[i] ?? null
    const [up, lo] = spark(Array.from({ length: cells * 2 }, (_, k) => m.h24![slot(k)] ?? 0), top) // oldest hour first: the last hour is now
    const ink = (j: number, idle: boolean) => (idle ? TRACK : hue && hue + (slot(2 * j + 1) === len - 1 ? '!' : ''))
    const name = cut(`${m.live ? '◼' : '◻'} ${m.name}`, Math.max(iw - sw - 1, 1))
    rows.push([[m.live ? 'ok' : 'dim', name[0]!], [null, name.slice(1)], [null, ' '.repeat(Math.max(iw - name.length - sw, 1)) + sums[n]!.padStart(sw)]],
      merge([[null, '  '], ...[...up].map((c, j): Row => [ink(j, false), c]), ['dim', '│ ' + peaks[n]!.padStart(pw)]]),
      merge([[null, '  '], ...[...lo].map((c, j): Row => [ink(j, c === '▁'), c]), ['dim', '│' + (costs[n] ? ' ' + costs[n]!.padStart(pw) : '')]]))
  })
  rows.push([['dim', '  ' + axis(new Date(now * 1000).getHours(), cells, len) + '│ now']])
  return box('Last 24 hours', rows, w)
}

function spendRows(g: Glance, w: number): Line[] {
  const u = g.use, p = g.project, iw = w - 4
  const figs: [string, number, number][] = [['Today', u.today.tok, u.today.usd], ['7 days', u.d7.tok, u.d7.usd], ['30 days', u.d30.tok, u.d30.usd],
    ...(p ? [[p.name, p.d30_tok, p.d30_usd] as [string, number, number]] : [])] // its 30 days, cut with … (owner 2026-11-21)
  const toks = figs.map(f => tok(f[1])), usds = figs.map(f => usd(f[2]))
  const kw = Math.max(...toks.map(s => s.length)), uw = Math.max(...usds.map(s => s.length))
  const rows: (Line | null)[] = figs.map(([label], i): Line => [[null, lr(label, `${toks[i]!.padStart(kw)}  ${usds[i]!.padStart(uw)}`, iw)]])
  const days = g.spend?.days ?? []
  const top = Math.max(0, ...days.map(d => d.tok)) || 1
  const vals = days.map(d => tok(d.tok)), vw = Math.max(0, ...vals.map(v => v.length))
  if (days.length) rows.push(null)
  days.forEach((d, i) => {
    const [y, mo, da] = d.date.split('-').map(Number)
    const day = DAYS[new Date(y!, mo! - 1, da).getDay()]
    rows.push([[null, `${day} `], ['dim', '┤'], ...barSpans(dots(d.tok / top, iw - 6 - vw), 'brand'), [null, ` ${vals[i]!.padStart(vw)}`]])
  })
  return box('Usage', rows, w)
}

// short machine names for tags: the prefix every name shares dropped (HomeMac, HomePC -> Mac, PC), 4 cells at most. = glance_text._tags
const tags = (ms: Machine[]) => {
  const names = ms.map(m => m.name)
  let pre = ''
  if (names.length > 1) for (let i = Math.min(...names.map(n => n.length)); i > 0; i--) if (names.every(n => n.startsWith(names[0]!.slice(0, i)))) { pre = names[0]!.slice(0, i); break }
  return names.map(n => (n.slice(pre.length) || n).slice(0, 4))
}

// the app's Projects card in Ŧ, two rows a project: ▪ this project, its name, the machines that worked on it (tags in their
// Machines card colour, busiest first) and last active; then a bar against the top project, Ŧ and ≈ $. Narrow: the name
// is cut, then the tags go; the bar gives way to 3 cells, then ≈ $ goes. Over win: 24h, 7d (glance projects_win) or 30d
// (projects), named at the right. = glance_text._projects_card
export const WINS = [['24h', '24 hours'], ['7d', '7 days'], ['30d', '30 days']] as const // the app's Projects card switch
function projectsCard(g: Glance, w: number, now: number, win = '30d'): Line[] {
  const [k, right] = WINS.find(([x]) => x === win) ?? WINS[2]
  const ps = (k === '30d' ? g.projects : g.projects_win?.[k]) ?? [], iw = w - 4, cur = g.project?.name
  if (!ps.length) return box('Projects', [[['dim', `No projects in ${right}`]]], w, 'dim', right)
  const tg0 = g.machines?.length ? tags(g.machines) : []
  const toks = ps.map(p => tok(p.tok)), usds = ps.map(p => usd(p.usd)), lasts = ps.map(p => p.last ? day(p.last, now) : '·')
  const kw = Math.max(...toks.map(s => s.length)), uw = Math.max(...usds.map(s => s.length)), lw = Math.max(...lasts.map(s => s.length))
  const keep = iw - 2 - 2 - kw - 2 - uw >= 3 // ≈ $ stays while the bar keeps 3 cells
  const n = iw - 2 - 2 - kw - (keep ? 2 + uw : 0), top = Math.max(...ps.map(p => p.tok)) || 1 // one scale: the top project
  return box('Projects', ps.flatMap((p, j): Line[] => {
    let tg: Line = (p.hosts ?? []).filter(i => i < tg0.length).flatMap((i, k): Line => [...(k ? [[null, ' '] as Row] : []), [HOST[i] ?? null, tg0[i]!]])
    let tw = tg.reduce((a, [, t]) => a + t.length, 0)
    if (tg.length && iw - 2 - tw - 2 - lw - 1 < 4) { tg = []; tw = 0 } // the name keeps 4 cells: the tags go first
    const room = iw - 2 - (tw ? tw + 2 : 0) - lw - 1, name = cut(p.name, room)
    return [merge([p.name === cur ? ['brand', '▪ '] : [null, '  '], [null, name + ' '.repeat(room - name.length + 1)], ...tg,
      [null, tw ? '  ' : ''], ['dim', lasts[j]!.padStart(lw)]]),
    merge([[null, '  '], ...barSpans(dots(p.tok / top, n), 'brand'), [null, '  ' + toks[j]!.padStart(kw)], ['dim', keep ? '  ' + usds[j]!.padStart(uw) : '']])]
  }), w, 'dim', right)
}

const WEEKDAY = '#3a94fe', WEEKEND = '#c3cad3' // Weekly rhythm rows: weekdays blue, the weekend grey, today brand (owner 2026-11-22)
const HEAT = '⠀⡀⣀⣤⣶⣿' // the Weekly rhythm's heat levels 0-5 as dot height, so they read without colour
// the app's Weekly rhythm (Grid): a row per weekday (today's label bold), its 24 hours stretched over the card's width as
// Last 24 hours does (a cell narrower than an hour shows its highest level), an hour axis under it. = glance_text._rhythm_card
// hue mixed toward the panel ground at heat level k (1-5): 30, 48, 66, 84, 100% (= glance_text._shade, glance.css .qg-k1..5)
const shade = (hue: string, k: number) => '#' + [1, 3, 5].map((i, j) => { const c0 = [0x18, 0x1b, 0x2b][j], f = [0, 0.3, 0.48, 0.66, 0.84, 1][k]
  return Math.floor(c0 + (parseInt(hue.slice(i, i + 2), 16) - c0) * f + 0.5).toString(16).padStart(2, '0') }).join('')
function rhythmCard(g: Glance, w: number, now: number): Line[] {
  const days = g.trends?.rhythm ?? [], iw = w - 4
  if (!days.length) return box('Weekly rhythm', [[['dim', 'No use in 30 days']]], w, 'dim', '30 days')
  const cells = Math.max(iw - 3, 1), today = (new Date(now * 1000).getDay() + 6) % 7 // Monday first
  const span = Array.from({ length: cells }, (_, j) => { const lo = Math.floor((j * 24) / cells); return [lo, Math.max(Math.floor(((j + 1) * 24) / cells), lo + 1)] }) // the hours a cell holds
  const rows: Line[] = days.slice(0, 7).map((lv, d): Line => { // today's label bold brand, the others dim; ▪ an hour shaded by level, ▫ none (terminal: ◼ fills the cell in some fonts) (owner 2026-11-22)
    const hue = d === today ? BRAND : d > 4 ? WEEKEND : WEEKDAY, b = d === today ? '!' : ''
    return [[d === today ? BRAND + '!' : 'dim', ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][d] + ' '],
      ...span.map(([lo, hi]) => Math.max(...[...lv.slice(lo, hi)].map(Number))).map((k): [string, string] => k ? [shade(hue, k) + b, '▪'] : ['dim', '▫'])]
  })
  const ax = Array(cells).fill(' ')
  for (const h of [0, 6, 12, 18]) {
    const at = Math.ceil((h * cells) / 24), t = String(h) // the first cell of that hour
    if (at + t.length <= cells) ax.splice(at, t.length, ...t)
  }
  rows.push([['dim', '   ' + ax.join('')]])
  return box('Weekly rhythm', rows, w, 'dim', '30 days')
}

// a Trends share card in Ŧ (the app's Activity and Shell commands): per row its name, a bar against the top row, Ŧ and
// its %; Other and Unknown (no %) muted, last. = glance_text._share_card
function shareCard(title: string, rs: [string, number, number | null][], empty: string, w: number): Line[] {
  const iw = w - 4
  if (!rs.length) return box(title, [[['dim', empty]]], w, 'dim', '30 days')
  const toks = rs.map(r => tok(r[1])), pcts = rs.map(r => r[2] === null ? '' : `${r[2]}%`)
  const kw = Math.max(...toks.map(s => s.length)), pw = Math.max(...pcts.map(s => s.length)), gap = ' '.repeat(iw < 44 ? 1 : 2)
  const rest = iw - gap.length - kw - gap.length - pw
  const nw = Math.min(Math.max(...rs.map(r => r[0].length)), Math.max(rest - 4, 4))
  const n = Math.max(rest - nw - 1, 0), top = Math.max(...rs.map(r => r[1])) || 1
  const isRest = (k: string) => k === 'Other' || k === 'Unknown'
  const rows = rs.map(([k, v], i): Line => merge([[isRest(k) ? 'dim' : null, cut(k, nw).padEnd(nw) + ' '], ...barSpans(dots(v / top, n), isRest(k) ? MUTED : 'brand'),
    [null, gap + toks[i]!.padStart(kw)], ['dim', gap + pcts[i]!.padStart(pw)]]))
  return box(title, rows, w, 'dim', '30 days')
}

// s in lines of at most w, broken at spaces (a word longer than w is cut). = glance_text._wrap
const wrap = (s: string, w: number) => {
  const out: string[] = []
  let line = ''
  for (const word of s.split(' ').filter(Boolean)) {
    if (line && line.length + 1 + word.length > w) { out.push(line); line = word } else line = line ? `${line} ${word}` : word
  }
  return [...out, ...(line ? [line] : [])].map(x => cut(x, w))
}

// the app's tip cards, one card a tip, its name as the card's title and its level (△ / ▲) at the top right: the problem
// (in --brand, normal weight: the card title is bold), the evidence lines (dim), what the pattern used (Ŧ, ≈ $), the step to take. Free: the app's Pro
// line. Which tips: the glance's (register.tsx keeps those that fit this session). = glance_text._tips_card
function tipsCard(g: Glance, w: number): Line[] {
  const iw = w - 4, tips = g.tips ?? []
  if (g.tier !== 'pro') return box('Tips', wrap('Pro shows tips from your own usage', iw).map((x): Line => [['dim', x]]), w)
  if (!tips.length) return box('Tips', [[['dim', 'No tips apply now']]], w)
  const fig = (label: string, right: string): Line => [['dim', label], [null, ' '.repeat(Math.max(iw - label.length - right.length, 1)) + right]]
  return tips.flatMap(t => {
    const used = [t.tok != null ? tok(t.tok) : '', t.usd != null ? usd(t.usd) : ''].filter(Boolean).join('  ')
    const rows: Line[] = [...wrap(t.title, iw).map((x): Line => [[BRAND, x]]), ...(t.why ?? []).flatMap(l => wrap(l, iw).map((x): Line => [['dim', x]])),
      ...(used ? [fig('Used', used)] : []), ...wrap(t.fix ?? '', iw).map((x): Line => [[null, x]])]
    return box(t.name || 'Tip', rows, w, 'dim', LEVEL[t.level ?? ''] ?? '')
  })
}

const BRAND = '#fac800' // --brand: the title row's [Q] and pro
/** The title row, exactly w wide: [Q] (brand, bold), QuotaSense (bold), pro (brand, Pro only), the app version dim at the
 *  right edge ("v796"). Narrow: the version goes first, then pro. = glance_text.title */
export function titleRow(g: Glance, w: number): Line {
  const pro: Line = g.tier === 'pro' ? [[BRAND, 'ᵖʳᵒ']] : [], ver = g.version ? `v${g.version}` : ''
  let p: Line = [], v = '', n = 0
  for ([p, v] of [[pro, ver], [pro, ''], [[], '']] as [Line, string][]) {
    n = '[Q] QuotaSense'.length + p.reduce((a, [, t]) => a + t.length, 0)
    if (n + (v ? v.length + 1 : 0) <= w) break
  }
  return merge([[BRAND + '!', '[Q]'], [null, ' '], ['bold', 'QuotaSense'], ...p, [null, ' '.repeat(Math.max(w - n - v.length, 0))], ['dim', v]])
}

/** The switch line, exactly w wide: the app's tab switch right-aligned to the cards' right edge, every
 *  label in its own fixed slot (│ Now │ Usage │); only the styling moves between tabs. = glance_text.switch */
export function tabSwitch(tab: string, w: number): Line {
  let segs: (readonly [string, string])[] = [], sw = 0
  for (const [k, pad] of [[1, ' '], [2, ' '], [2, ''], [3, '']] as const) { // the first that fits: full, short, unpadded, two letters
    segs = TABS.map(t => [t[0], pad + (k === 3 ? t[2].slice(0, 2) : t[k]) + pad] as const) // no brackets: the fill marks the chosen tab (owner 2026-11-21)
    sw = 1 + segs.reduce((a, [, x]) => a + x.length + 1, 0)
    if (sw <= w) break
  }
  const out: Line = [[null, ' '.repeat(w - sw)]] // the title has its own row
  for (const [t, x] of segs) out.push(['dim', '│'], [t === tab ? 'seg' : null, x]) // the other tabs in normal ink and weight (owner 2026-11-21)
  return merge([...out, ['dim', '│']])
}

/** The Projects window switch, w wide, in the tab switch's style (│ 24h │ 7d │ 30d │, the chosen one on the brand fill). */
export function winSwitch(win: string, w: number): Line {
  const segs = WINS.map(([k]) => [k, ' ' + k + ' '] as const), sw = 1 + segs.reduce((a, [, x]) => a + x.length + 1, 0)
  return merge([[null, ' '.repeat(Math.max(0, w - sw))], ...segs.flatMap(([k, x]): Line => [['dim', '│'], [k === win ? 'seg' : null, x]]), ['dim', '│']])
}

/** Lines of one tab as spans, as glance_text.lines: alerts on top, then the tab's cards (Projects over win). */
export function lines(g: Glance, tab: string, width: number, now: number, header = false, win = '30d'): Line[] {
  const w = Math.max(Math.floor(width), 20)
  const rows: Line[] = header ? [titleRow(g, w), tabSwitch(TABS.some(([t]) => t === tab) ? tab : 'now', w)] : []
  if (g.stale) rows.push([['dim', cut(`Updated ${ago(g.generated_at, now)}`, w)]])
  for (const a of g.alerts ?? []) { // a card each, border and title in its level; a limit forecast as three rows, times at the right, else its text wrapped
    const body: Line[] = a.hits_at && a.resets_at ? ([['Hits limit', '≈ ' + at(a.hits_at, now)], ['Reset', '↻ ' + at(a.resets_at, now)],
      ...(a.burn != null ? [['Burn rate', `≈ ${a.burn}%/${a.per}`]] : []), ['Blocked for', '≈ ' + dur(a.resets_at - a.hits_at)]] as const).map(([k, v]): Line => [[null, lr(k, v, w - 4)]]) // Burn rate above Blocked for, no To last (owner 2026-11-21)
      : a.forecast != null && a.resets_at ? ([['Forecast', `≈ ${a.forecast}%`], ['Reset', '↻ ' + at(a.resets_at, now)], // a warn forecast as rows too (owner 2026-11-22)
        ...(a.burn != null ? [['Burn rate', `≈ ${a.burn}%/${a.per}`]] : [])] as const).map(([k, v]): Line => [[null, lr(k, v, w - 4)]])
      : wrap((a.body ?? a.text).replace('approx. ', '≈ '), w - 4).map((x): Line => [[null, x]]) // ≈ in the text panels
    rows.push(...box(a.title ? a.title + ' limit' : 'Alert', body, w, a.level, '', ALERT)) // ⚠︎ and the border in the level colour (owner 2026-11-21)
  }
  // Usage: the spend card, then the Last 24 hours card (Pro); Now (and the old machines tab): the Quota card, then the Machines card
  rows.push(...(tab === 'spend' ? [...spendRows(g, w), ...last24Card(g, w, now)] : tab === 'projects' ? projectsCard(g, w, now, win)
    : tab === 'tips' ? tipsCard(g, w)
    : tab === 'trends' ? [...rhythmCard(g, w, now), ...shareCard('Activity', g.trends?.activity ?? [], 'No turns in 30 days', w), // the app's order
      ...shareCard('Shell commands', g.trends?.shell ?? [], 'No shell commands in 30 days', w)]
    : [...nowRows(g, w, now), ...machinesCard(g, w, now)]))
  // no tip line: the Tips tab has them (owner 2026-11-21)
  return rows
}

const ansi = (role: string): string | undefined => role.endsWith('!') ? '1;' + ansi(role.slice(0, -1)) // bold: the current hour
  : role.startsWith('#') ? '38;2;' + [1, 3, 5].map(i => parseInt(role.slice(i, i + 2), 16)).join(';') : ANSI[role] // 24-bit: a series colour

/** = glance_text.render: the lines as text, in ANSI when color (24-bit for the card borders). */
export function render(g: Glance, tab: string, width: number, now: number, color = false, header = false, win = '30d'): string[] {
  return lines(g, tab, width, now, header, win).map(l => l.map(([r, t]) => (color && r && ansi(r) ? `\x1b[${ansi(r)}m${t}\x1b[0m`
    : r === TRACK ? t.replaceAll('■', '□') : t)).join('')) // no colour: the track as □, so it differs from used ■
}

/** The band: Claude 5h (7d when 5h has no reading), its run-out time on Pro or the reset, and today's Ŧ.
 *  `5h 38% · hits limit ≈ 16:40 · today Ŧ 12M`; Free: `5h 38% · ↻ 19:20 · today Ŧ 12M`. */
export function band(g: Glance, now: number): string {
  const c = g.quota.filter((q: Quota) => q.provider === 'claude' && !q.stale && q.resets_at !== null) // a running window only
  const q = c.find(q => q.window === '5h') ?? c[0]
  const today = `today ${tok(g.use.today.tok)}`
  if (!q) return today
  const when = q.runs_out_at ? `hits limit ≈ ${at(q.runs_out_at, now, false)}` : `↻ ${at(q.resets_at!, now, false)}`
  return `${q.window} ${fix(q.used_pct)}% · ${when} · ${today}`
}

/** Alerts whose id is not in `seen`, and the seen list to keep (newest last, capped). */
export function newAlerts(g: Glance, seen: readonly string[]) {
  const fresh = (g.alerts ?? []).filter(a => !seen.includes(a.id))
  return { fresh, seen: [...seen, ...fresh.map(a => a.id)].slice(-100) }
}
