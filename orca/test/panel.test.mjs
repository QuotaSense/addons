// npm test: the panel page loads only its own files, and panel.js draws the worker's feed with the shared renderer
// (a minimal fake DOM and window.orca; no DOM library). Uses the shared sample glance from tests/glance-fixture.mjs.
import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { PRO, FREE } from "./glance-fixture.mjs";

const read = (f) => readFileSync(new URL("../panel/" + f, import.meta.url), "utf8");

test("index.html: strict CSP, relative files only, no inline script or style", () => {
  const h = read("index.html");
  assert.match(h, /Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'/);
  assert.deepStrictEqual([...h.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]), ["glance.css", "panel.css", "panel.js"]);
  assert.doesNotMatch(h, /https?:|style=|<style|<script>(?!<)/);
  for (const f of ["panel.js", "panel.css"]) assert.doesNotMatch(read(f), /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket/, f);
});

function el() {
  const e = { innerHTML: "", textContent: "", hidden: true, listeners: {} };
  e.addEventListener = (t, f) => { (e.listeners[t] ||= []).push(f); };
  return e;
}

test("panel.js: asks the worker, draws the feed, follows posts, theme and the saved tab", async () => {
  const root = el(), note = el(), classes = new Set(["dark"]), store = {}, sub = {};
  let observer = null;
  globalThis.document = { getElementById: (id) => ({ root, note })[id], documentElement: { dataset: {}, classList: { contains: (c) => classes.has(c) } } };
  globalThis.MutationObserver = class { constructor(f) { observer = f; } observe() {} };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  store["quotasense.tab"] = "spend";
  store["quotasense.win"] = "7d";
  let asked = null;
  globalThis.window = { orca: { plugin: {
    request: async (name) => { asked = name; return { glance: PRO, note: "" }; },
    on: (name, f) => { sub[name] = f; return { dispose() {} }; },
  } } };
  await import("../panel/panel.js");
  await new Promise((r) => setTimeout(r, 0));
  assert.strictEqual(asked, "glance.get");
  assert.strictEqual(document.documentElement.dataset.theme, "dark");
  assert.match(root.innerHTML, /^<div class="qg" data-tab="spend"/, "the saved tab");
  assert.match(root.innerHTML, /<b>QuotaSense<\/b>/);
  assert.ok(note.hidden);

  classes.delete("dark"); classes.add("light"); observer();
  assert.strictEqual(document.documentElement.dataset.theme, "light");

  sub["glance.update"]({ glance: FREE, note: "QuotaSense not answering, last reading shown" });
  assert.strictEqual(note.textContent, "QuotaSense not answering, last reading shown");
  assert.strictEqual(note.hidden, false);
  assert.doesNotMatch(root.innerHTML, /class="qg-pro"/, "Free has no Pro mark");

  root.listeners.click[0]({ target: { closest: () => ({ tagName: "BUTTON", dataset: { tab: "trends" } }) } });  // renderGlance's
  root.listeners.click[1]();  // panel.js's: keeps the tab
  assert.strictEqual(store["quotasense.tab"], "trends");
  sub["glance.update"]({ glance: PRO, note: "" });
  assert.match(root.innerHTML, /^<div class="qg" data-tab="trends"/, "a new feed keeps the tab");
  assert.ok(note.hidden);
  assert.strictEqual(root._qg.win, "7d", "the saved Projects window");
  root.listeners.click[0]({ target: { closest: (q) => q === "[data-win]" ? { tagName: "BUTTON", dataset: { win: "24h" } } : null } });
  root.listeners.click[1]();
  assert.strictEqual(store["quotasense.win"], "24h");
});
