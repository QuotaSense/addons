// A sample QuotaSense glance JSON feed with glance: 1, Pro and Free, shared by the panel tests.
export const NOW = Date.parse("2026-10-20T12:30:00Z") / 1000;
export const PRO = {
  glance: 1, generated_at: "2026-10-20T12:30:00Z", app_version: "1.4.0", tier: "pro", stale: false, level: "bad", line: "5h 93% · 7d 61% · resets 13:00",
  quota: [
    { provider: "claude", window: "5h", used_pct: 93, resets_at: NOW + 1800, runs_out_at: NOW + 900, projected_pct: 120, level: "bad", stale: false },
    { provider: "codex", window: "7d", used_pct: 40, resets_at: NOW + 86400, runs_out_at: null, projected_pct: 55, level: "ok", stale: false, seen: NOW - 6 * 3600 },
  ],
  plans: { claude: "Max", codex: "Plus" },
  use: { today: { tok: 3000001, usd: 12.5 }, d7: { tok: 8000001, usd: 142.5 }, d30: { tok: 9e8, usd: 6096 } },
  project: { name: "Quota<Sense>", today_tok: 1, d30_tok: 500001, d30_usd: 4.5 },
  machines: [{ name: "pc", os: "linux", live: true, last_seen: "2026-10-20T12:29:00Z", today_tok: 3000001, h24: [0, 5, ...Array(22).fill(1)],
               providers: [{ k: "claude", ver: "2.1.330", ver_lv: "", plan: "Max 5x", si: "to", si_lv: "warn", until: Date.parse("2026-10-22T09:00:00") / 1000,
                 active: null, hook_off: false, lv: "warn" }] },
             { name: "mac", os: "windows", live: false, last_seen: "2026-10-20T10:00:00Z", today_tok: 0,
               providers: [{ k: "codex", ver: "0.169.0", ver_lv: "", plan: "·", si: "signed out", si_lv: "bad", until: null, active: null, hook_off: true, lv: "bad" }] }],
  spend: { days: ["14", "15", "16", "17", "18", "19", "20"].map((d, i) => ({ date: `2026-10-${d}`, tok: i * 1e6, usd: i })) },
  alerts: [{ id: "claude:5h:1:at90", level: "bad", title: "Claude 5h", body: "At 93%, resets approx. 13:00", text: "Claude 5h at 93%, resets 13:00" },
           { id: "claude:7d:1:90", level: "warn", title: "Claude 7d", body: "x", text: "x", hits_at: NOW + 3600, resets_at: NOW + 3 * 86400, burn: 22, to_last: 14, per: "day" }],
  version: "803",
  projects: [{ name: "Quota<Sense>", tok: 2e8, usd: 2158, last: NOW - 60, hosts: [1, 0] }, { name: "other", tok: 1e6, usd: 3, last: null, hosts: [] }],
  trends: { rhythm: Array(7).fill("0".repeat(9) + "5".repeat(15)), activity: [["Coding", 2e8, 49], ["Unknown", 4e7, null]], shell: [["sed", 3e7, 21], ["Other", 3e7, 21]] },
  tips: [{ kind: "cache", name: "1-hour cache", level: "warn", title: "Threads use the 5-minute cache", why: ["You had 5 rebuilds"], fix: "Set it", tok: 1e6, usd: 4.71 }],
  tip: { name: "1-hour cache", title: "3 cache rebuilds" },
};
export const FREE = { ...PRO, tier: "free", tip: null, tips: [], alerts: [PRO.alerts[0]], quota: PRO.quota.map((q) => ({ ...q, projected_pct: null, runs_out_at: null })),
  machines: PRO.machines.map(({ h24, ...m }) => m) };
