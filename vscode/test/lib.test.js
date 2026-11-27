// npm test  (pure helpers: status text and level, tooltip, alert de-dupe, Free vs Pro, project param, panel CSP)
const test = require("node:test");
const assert = require("node:assert");
const lib = require("../lib");

const NOW = Date.parse("2026-11-20T12:30:00Z") / 1000;
const q = (provider, window, used_pct, level, extra = {}) =>
  ({ provider, window, used_pct, resets_at: NOW + 1800, runs_out_at: null, projected_pct: null, level, stale: false, ...extra });
const PRO = {
  glance: 1, generated_at: "2026-11-20T12:30:00Z", tier: "pro", stale: false, level: "bad",
  quota: [q("claude", "5h", 21.4, "ok", { projected_pct: 50 }), q("claude", "7d", 72, "warn", { runs_out_at: NOW + 900, projected_pct: 120 }),
          q("codex", "7d", 95, "bad")],
  use: { today: { tok: 3000001, usd: 12.5 } },
  alerts: [{ id: "claude:7d:1:90", level: "bad", text: "Claude 7d runs out approx. 12:45" }, { id: "codex:7d:1:at90", level: "bad", text: "Codex 7d at 95%" }],
};
const FREE = { ...PRO, tier: "free", quota: PRO.quota.map((x) => ({ ...x, runs_out_at: null, projected_pct: null, level: x.used_pct > 70 ? "warn" : "ok" })),
  alerts: PRO.alerts.filter((a) => a.id.includes(":at")) };

test("status text: Claude windows, used %", () => {
  assert.strictEqual(lib.statusText(PRO), "QS 5h 21% · 7d 72%");
  assert.strictEqual(lib.statusText(FREE), "QS 5h 21% · 7d 72%");
  assert.strictEqual(lib.statusText({ quota: [q("codex", "7d", 40, "ok")] }), "QS 7d 40%");
  assert.strictEqual(lib.statusText({ quota: [] }), "QS –");
  assert.strictEqual(lib.statusText({ quota: [q("claude", "5h", 50, "ok", { stale: true })] }), "QS 5h –");
});

test("status level: worst shown window, none when stale", () => {
  assert.strictEqual(lib.statusLevel(PRO), "warn");  // Codex is bad but not in the text; its alert covers it
  assert.strictEqual(lib.statusLevel({ ...PRO, stale: true }), "none");
  assert.strictEqual(lib.statusLevel({ quota: [] }), "none");
});

test("tooltip: Now rows; Pro has run-out, Free has a lock and none", () => {
  const pro = lib.tooltip(PRO, NOW), free = lib.tooltip(FREE, NOW);
  assert.match(pro, /Claude 7d 72% · runs out approx\. \d\d:\d\d · reset \d\d:\d\d/);
  assert.match(pro, /Codex 7d 95%/);
  assert.match(pro, /Today Ŧ\u20093\.0M/);
  assert.doesNotMatch(pro, /lock/);
  assert.match(free, /\$\(lock\) Free/);
  const t = lib.tooltip({ ...PRO, quota: [{ ...PRO.quota[0], resets_at: null, used_pct: 0 }, { ...PRO.quota[1], seen: NOW - 6 * 3600 }] }, NOW);
  assert.match(t, / not started  \n/);  // as the app's Quota rows
  assert.match(t, /% · (runs out approx\. \d\d:\d\d · )?seen 6 hr ago/);
  assert.doesNotMatch(free, /runs out/);
  assert.match(lib.tooltip({ ...PRO, stale: true }, NOW + 1200), /Updated 20 min ago/);
  assert.match(lib.tooltip(PRO, NOW, "QuotaSense not running, read with the CLI"), /read with the CLI/);
});

test("alerts: each id once, Free only gets the :at facts", () => {
  let seen = [];
  const first = lib.newAlerts(PRO, seen);
  assert.deepStrictEqual(first.map((a) => a.id), ["claude:7d:1:90", "codex:7d:1:at90"]);
  seen = lib.markSeen(seen, first);
  assert.deepStrictEqual(lib.newAlerts(PRO, seen), []);
  const next = { ...PRO, alerts: [...PRO.alerts, { id: "claude:5h:2:90", level: "warn", text: "x" }] };
  assert.deepStrictEqual(lib.newAlerts(next, seen).map((a) => a.id), ["claude:5h:2:90"]);
  assert.deepStrictEqual(lib.newAlerts(FREE, []).map((a) => a.id), ["codex:7d:1:at90"]);
  assert.deepStrictEqual(lib.newAlerts(null, []), []);
  const many = Array.from({ length: 300 }, (_, i) => ({ id: "a" + i }));
  const capped = lib.markSeen([], many);
  assert.strictEqual(capped.length, lib.SEEN_MAX);
  assert.strictEqual(capped.at(-1), "a299");
});

test("project param and CLI args", () => {
  assert.strictEqual(lib.glanceUrl("http://127.0.0.1:8765", "QuotaSense"), "http://127.0.0.1:8765/glance.json?project=QuotaSense");
  assert.strictEqual(lib.glanceUrl("http://127.0.0.1:8765", "my app&x"), "http://127.0.0.1:8765/glance.json?project=my%20app%26x");
  assert.strictEqual(lib.glanceUrl("http://127.0.0.1:8765", ""), "http://127.0.0.1:8765/glance.json");
  assert.deepStrictEqual(lib.cliArgs("QuotaSense"), ["glance", "--json", "--project", "QuotaSense"]);
  assert.deepStrictEqual(lib.cliArgs(undefined), ["glance", "--json"]);
});

test("panel HTML: strict CSP, one nonce'd local script, no remote URLs", () => {
  const h = lib.panelHTML({ cspSource: "vscode-resource:", nonce: "abc", media: "vscode-resource:/m" });
  assert.match(h, /default-src 'none'/);
  assert.match(h, /script-src 'nonce-abc';/);
  assert.strictEqual((h.match(/<script/g) || []).length, 1);
  assert.match(h, /<script type="module" nonce="abc" src="vscode-resource:\/m\/panel.js">/);
  assert.doesNotMatch(h, /https?:/);
});

test("panel: Free shows every tab, Usage with today, 7 and 30 days and the 7 day bars", async () => {
  const { glanceHTML } = await import("../media/glance-web.js");  // copied in by scripts/copy-glance.js
  const days = ["14", "15", "16", "17", "18", "19", "20"].map((d, i) => ({ date: `2026-11-${d}`, tok: i * 1e6, usd: i }));
  const g = { ...FREE, tip: null, machines: [], use: { today: { tok: 1, usd: 1 }, d7: { tok: 2, usd: 2 }, d30: { tok: 3, usd: 3 } }, spend: { days } };
  const h = glanceHTML(g, "spend", { now: NOW });
  assert.deepStrictEqual([...h.matchAll(/data-tab="(\w+)" aria/g)].map((m) => m[1]), ["now", "spend", "projects", "trends", "tips"]);
  assert.match(h, />Today<.*>7 days<.*>30 days</s);
  assert.strictEqual((h.match(/data-bar="d"/g) || []).length, 7);
  assert.doesNotMatch(h, /Last 24 hours|class="qg-pro"|style=/);
});
