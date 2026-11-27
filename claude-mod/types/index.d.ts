// The mod's type contract: the QuotaSense JSON feed with glance: 1 and the session values it keeps in $.state.
export type Level = 'ok' | 'warn' | 'bad' | 'none'
export type Quota = {
  provider: string; window: string; used_pct: number; resets_at: number | null // null: no window running (an empty row)
  runs_out_at: number | null; projected_pct: number | null; level: Level; stale: boolean
  seen?: number | null // the reading's time: "seen 6 hr ago" once over an hour old
}
export type Use = { tok: number; usd: number }
/** A Machines card provider line: its state as the app shows it; until (epoch) shows as "to <date>". */
export type Lv = '' | 'warn' | 'bad'
export type ProviderLine = { k: string; ver: string; ver_lv: Lv; plan: string; si: string; si_lv: Lv; until: number | null; active: number | null; hook_off: boolean; lv: Lv }
export type Machine = { name: string; os?: string | null; live: boolean; last_seen: string | null; today_tok: number; h24?: number[]; h24_tok?: number; h24_usd?: number; h24_peak?: number; providers?: ProviderLine[] }
export type Alert = { id: string; level: 'warn' | 'bad'; text: string; title?: string; body?: string; hits_at?: number; forecast?: number; resets_at?: number; burn?: number; to_last?: number; per?: 'day' | 'h' } // title "Claude 5h", body the rest, text both; a limit forecast's epochs, its pace now and the pace that lasts, whole % per day (7d) or hour (5h)
export type Glance = {
  version?: string | null // the version the app shows: 796 (a dev build's sw.js number) or 1.4.0
  glance: number; generated_at: string; app_version?: string | null; tier: 'pro' | 'free'; stale: boolean
  level: Level; line: string; quota: Quota[]; plans?: Record<string, string> // the Quota card's headings: Claude Max
  use: { today: Use; d7: Use; d30: Use }
  project?: { name: string; today_tok: number; d30_tok: number; d30_usd: number }
  machines: Machine[]; projects?: { name: string; tok: number; usd: number; last: number | null; hosts?: number[] }[] // 30 days, top Ŧ first; hosts: machines indexes, busiest first
  projects_win?: Partial<Record<'24h' | '7d', NonNullable<Glance['projects']>>> // the same rows over the last 24 h and 7 days (the app's switch)
  trends?: { rhythm: string[]; shell: [string, number, number][]; activity?: [string, number, number | null][] } // rhythm: 7 rows (Monday first) of 24 heat digits 0-5; shell: command, Ŧ, %
  spend?: { days: { date: string; tok: number; usd: number }[] }
  alerts: Alert[]; tip: { name: string; title: string } | null
  tips?: Tip[] // Pro: the app's tips, worst first
}
/** A tip card: kind is the tip id before ":"; why the app's evidence lines; fix the step; tok / usd what the pattern used. */
export type Tip = { kind: string; name: string; title: string; level?: '' | 'warn' | 'bad'; why?: string[]; fix?: string | null
  tok?: number | null; usd?: number | null }
/** One drawn line: its colour role (null plain) and its text. */
export type Row = [string | null, string]

/** This Claude Code session, as the pane's "This session" card shows it (hooks/session.ts). Times in epoch seconds. */
export type Session = {
  model: string; effort: string | null
  ctxTokens: number | null; ctxWindow: number; ctxPct: number | null
  tok: number; usd: number | null; turns: number; lastTurnAt: number | null
  lastReqAt: number | null; ttl: '5m' | '1h' | null; isPlan: boolean; isWorking: boolean
}

declare module 'claude-code' {
  interface PluginState {
    quotasense: { glance: Shaped<Glance | null>; tab: string; win: string; isDown: boolean; session: Session }
  }
}
