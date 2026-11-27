// npm test: the worker's feed handling (CLI, then the server, then the last good glance) and its status bar item.
// Uses the shared sample glance from tests/glance-fixture.mjs.
import test from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { NOW, PRO, FREE } from "./glance-fixture.mjs";
import { loadGlance, parseGlance, statusView, tok, SERVER, POLL_MS } from "../src/feed.ts";
import { start, STATUS_ID, REFRESH_ID } from "../src/worker.ts";

const json = (g) => JSON.stringify(g);
const ok = (body) => async () => ({ ok: true, text: async () => body });
const down = async () => { throw new Error("ECONNREFUSED"); };
const fail = async () => { throw new Error("ENOENT"); };

test("parseGlance: glance v1 only, never throws", () => {
  assert.strictEqual(parseGlance(json(PRO)).line, PRO.line);
  assert.strictEqual(parseGlance(json({ ...PRO, glance: 2 })), null);
  assert.strictEqual(parseGlance("glance: no snapshot"), null);
  assert.strictEqual(parseGlance(""), null);
  assert.strictEqual(parseGlance(json({ ...PRO, pad: "x".repeat(300 * 1024) })), null);  // over a panel post
});

test("loadGlance: the CLI first, then a GET of the local server, else null", async () => {
  let asked = null;
  const fetch = async (url, init) => { asked = url; assert.ok(init.signal); return { ok: true, text: async () => json(FREE) }; };
  assert.deepStrictEqual(await loadGlance({ run: async () => json(PRO), fetch }), { glance: PRO, src: "cli" });
  assert.strictEqual(asked, null, "no request when the CLI answers");
  assert.deepStrictEqual(await loadGlance({ run: fail, fetch }), { glance: FREE, src: "server" });
  assert.strictEqual(asked, "http://127.0.0.1:8765/glance.json");
  assert.strictEqual(SERVER, asked);
  assert.deepStrictEqual(await loadGlance({ run: async () => "not json", fetch }), { glance: FREE, src: "server" });
  assert.strictEqual(await loadGlance({ run: fail, fetch: down }), null);
  assert.strictEqual(await loadGlance({ run: fail, fetch: async () => ({ ok: false, text: async () => "" }) }), null);
});

test("statusView: line as text, level as tone, alerts and today's Ŧ on hover", () => {
  const v = statusView(PRO, "", NOW);
  assert.strictEqual(v.text, "5h 93% · 7d 61% · resets 13:00");
  assert.strictEqual(v.tone, "danger");
  assert.strictEqual(v.icon, "gauge");
  assert.strictEqual(v.tooltip, ["QuotaSense", PRO.alerts[0].text, "x", "Today Ŧ 3.0M"].join("\n"));
  assert.strictEqual(statusView({ ...PRO, level: "warn" }).tone, "warning");
  assert.strictEqual(statusView({ ...PRO, level: "ok" }).tone, "neutral");
  assert.match(statusView(FREE).tooltip, /^QuotaSense · Free\n/);
  const stale = statusView({ ...PRO, stale: true, generated_at: "2026-10-20T12:00:00Z" }, "QuotaSense not answering, last reading shown", NOW);
  assert.strictEqual(stale.tone, "neutral", "no colour on old data");
  assert.match(stale.tooltip, /not answering, last reading shown\nUpdated 30 min ago\n/);
  assert.deepStrictEqual(statusView(null), { text: "QuotaSense not running", icon: "gauge", tone: "neutral", tooltip: "Start QuotaSense; this updates within 30 s." });
  assert.strictEqual(statusView({ glance: 1 }).text, "QuotaSense");
  assert.strictEqual(tok(12345), "Ŧ 12k");
  assert.doesNotMatch(JSON.stringify(statusView(PRO)), /—/);
});

function fakeOrca({ statusBar = true } = {}) {
  const o = { posts: [], calls: [], handlers: {}, commands: {}, logs: [] };
  o.api = {
    panels: { post: (name, data) => o.posts.push([name, data]), handle: (name, fn) => { o.handlers[name] = fn; return { dispose() {} }; } },
    host: { has: (m) => statusBar && m === "statusBar.update", call: async (m, p) => { o.calls.push([m, p]); return { ok: true }; } },
    commands: { register: (id, fn) => { o.commands[id] = fn; return { dispose() {} }; } },
    log: (m) => o.logs.push(m),
  };
  return o;
}
const timers = () => { const t = { ms: null, fn: null, cleared: false };
  t.api = { setInterval: (fn, ms) => { t.fn = fn; t.ms = ms; return 1; }, clearInterval: () => { t.cleared = true; } }; return t; };

test("worker: polls every 30 s, posts the feed and sets the status bar item from line", async () => {
  const o = fakeOrca(), t = timers();
  let runs = 0;
  const w = start(o.api, { run: async () => (runs++, json(PRO)), fetch: down }, t.api);
  assert.strictEqual(t.ms, POLL_MS);
  assert.strictEqual(POLL_MS, 30000);
  await w.tick();
  assert.deepStrictEqual(o.posts.at(-1), ["glance.update", { glance: PRO, note: "" }]);
  assert.deepStrictEqual(o.calls.at(-1), ["statusBar.update", { id: STATUS_ID, ...statusView(PRO, "") }]);
  assert.deepStrictEqual(await o.handlers["glance.get"](), { glance: PRO, note: "" }, "a panel that opens gets the last feed");
  const before = runs;
  await o.commands[REFRESH_ID]();
  assert.strictEqual(runs, before + 1, "Refresh reads now");
  w.stop();
  assert.ok(t.cleared);
});

test("worker: keeps the last good glance when the app stops answering; one read at a time", async () => {
  const o = fakeOrca(), t = timers();
  let up = true, runs = 0;
  const w = start(o.api, { run: async () => { runs++; if (!up) throw new Error("x"); return json(PRO); }, fetch: down }, t.api);
  await w.tick();
  up = false;
  await w.tick();
  assert.deepStrictEqual(o.posts.at(-1), ["glance.update", { glance: PRO, note: "QuotaSense not answering, last reading shown" }]);
  assert.match(o.calls.at(-1)[1].tooltip, /last reading shown/);
  const n = runs;
  await Promise.all([w.tick(), w.tick(), w.tick()]);
  assert.strictEqual(runs, n + 1);
  w.stop();
});

test("worker: never answered: says so; no status bar in browser clients", async () => {
  const o = fakeOrca({ statusBar: false }), t = timers();
  const w = start(o.api, { run: fail, fetch: down }, t.api);
  const got = await o.handlers["glance.get"]();
  assert.deepStrictEqual(got, { glance: null, note: "QuotaSense not running" });
  assert.strictEqual(o.calls.length, 0);
  w.stop();
});

test("manifest: format 2 trusted worker, the panel, refresh command and status bar item; no capabilities", () => {
  const m = JSON.parse(readFileSync(new URL("../orca-plugin.json", import.meta.url), "utf8"));
  assert.strictEqual(m.manifestVersion, 2);
  assert.strictEqual(m.execution, "trusted-worker");
  assert.strictEqual(m.pluginApi, 1);
  assert.strictEqual(m.engines.orca, ">=1.4.248");  // statusBarItems need 1.4.248; .ts main 1.4.246
  assert.strictEqual(m.publisher, undefined);
  assert.strictEqual(m.license, "MIT");
  assert.deepStrictEqual(m.capabilities, []);
  assert.deepStrictEqual(m.contributes.commands.map((c) => c.id), [REFRESH_ID]);
  assert.strictEqual(m.contributes.statusBarItems[0].id, STATUS_ID);
  assert.strictEqual(m.contributes.statusBarItems[0].command, REFRESH_ID);
  for (const f of [m.main, m.icon, m.contributes.panels[0].entry, "LICENSE"]) assert.ok(existsSync(new URL("../" + f, import.meta.url)), f);
});
