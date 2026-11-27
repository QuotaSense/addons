// The QuotaSense JSON feed with glance: 1 for the worker: read it, check it, and turn it into the status bar item.
// Pure apart from the `run` and `fetch` it is handed, so node --test covers it. Display only: nothing here writes.

export const SERVER = 'http://127.0.0.1:8765/glance.json'
export const POLL_MS = 30_000
const MAX_BYTES = 200 * 1024 // panels.post takes up to 256 KiB; the feed is approx. 10 KB

export type Glance = {
  glance: 1
  line?: string
  level?: string
  stale?: boolean
  tier?: string
  generated_at?: string
  alerts?: { id?: string; text?: string }[]
  use?: { today?: { tok?: number } }
  [key: string]: unknown
}
export type Loaded = { glance: Glance; src: 'cli' | 'server' }
export type StatusView = {
  text: string
  icon: 'gauge'
  tone: 'neutral' | 'warning' | 'danger'
  tooltip: string
}
export type FeedDeps = {
  /** stdout of `quotasense glance --json` (rejects when the command fails) */
  run: () => Promise<string>
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; text: () => Promise<string> }>
}

/** The glance from JSON text, or null when it is not glance v1 (or too big to post to a panel). */
export function parseGlance(text: string): Glance | null {
  if (typeof text !== 'string' || text.length > MAX_BYTES) return null
  try {
    const g = JSON.parse(text)
    return g && typeof g === 'object' && g.glance === 1 ? (g as Glance) : null
  } catch {
    return null
  }
}

/** The CLI first, then a read-only GET of the local server; null when neither answers. */
export async function loadGlance(deps: FeedDeps): Promise<Loaded | null> {
  try {
    const g = parseGlance(await deps.run())
    if (g) return { glance: g, src: 'cli' }
  } catch {
    // not on PATH, or no snapshot yet: try the server
  }
  try {
    const r = await deps.fetch(SERVER, { signal: AbortSignal.timeout(5_000) })
    const g = r.ok ? parseGlance(await r.text()) : null
    if (g) return { glance: g, src: 'server' }
  } catch {
    // server down
  }
  return null
}

const clip = (text: string, max: number): string => (text.length > max ? text.slice(0, max - 1) + '…' : text)
// = glance-web.js `tok`: Ŧ, a thin space, then the amount
const kfmt = (v: number): string =>
  v >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : v >= 1e7 ? (v / 1e6).toFixed(0) + 'M' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M'
    : v >= 1e3 ? (v / 1e3).toFixed(0) + 'k' : Math.round(v).toLocaleString('en')
export const tok = (v: number | undefined): string => 'Ŧ ' + kfmt(v || 0)

/** The status bar item: the feed's `line` as its text, the level as its tone (none on stale data), alerts on hover. */
export function statusView(g: Glance | null, note = '', now = Date.now() / 1000): StatusView {
  if (!g) return { text: 'QuotaSense not running', icon: 'gauge', tone: 'neutral', tooltip: 'Start QuotaSense; this updates within 30 s.' }
  const tone = g.stale ? 'neutral' : g.level === 'bad' ? 'danger' : g.level === 'warn' ? 'warning' : 'neutral'
  const lines = ['QuotaSense' + (g.tier === 'free' ? ' · Free' : '')]
  if (note) lines.push(note)
  const made = g.generated_at ? Date.parse(g.generated_at) / 1000 : NaN
  if (g.stale && Number.isFinite(made)) lines.push('Updated ' + Math.max(1, Math.round((now - made) / 60)) + ' min ago')
  for (const a of g.alerts || []) if (a && a.text) lines.push(a.text)
  if (g.use && g.use.today) lines.push('Today ' + tok(g.use.today.tok))
  return { text: clip(g.line || 'QuotaSense', 80), icon: 'gauge', tone, tooltip: clip(lines.join('\n'), 1_000) }
}
