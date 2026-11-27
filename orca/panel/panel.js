// The panel: draws the glance the worker posts, with the shared renderer (copied from quotasense/pwa by
// scripts/copy-glance.js). It talks only to its own worker through window.orca; the frame has no network.
import { renderGlance } from "./glance-web.js";

const root = document.getElementById("root"), note = document.getElementById("note");
const html = document.documentElement;
const TAB_KEY = "quotasense.tab", WIN_KEY = "quotasense.win";  // the tab and the Projects window (24h, 7d, 30d)

// Orca marks the theme as a light/dark class on <html>; glance.css switches its tokens on :root[data-theme]
const theme = () => { html.dataset.theme = html.classList.contains("light") ? "light" : "dark"; };
new MutationObserver(theme).observe(html, { attributes: true, attributeFilter: ["class"] });
theme();

const saved = (k = TAB_KEY) => { try { return localStorage.getItem(k) || undefined; } catch { return undefined; } };
const keep = () => { try { localStorage.setItem(TAB_KEY, root._qg.tab); localStorage.setItem(WIN_KEY, root._qg.win); } catch { /* no storage */ } };
export function show(m) {
  if (!m) return;
  note.textContent = m.note || "";
  note.hidden = !m.note;
  if (!m.glance) return;
  const first = !root._qg;
  renderGlance(root, m.glance, { tab: (root._qg && root._qg.tab) || saved(), win: (root._qg && root._qg.win) || saved(WIN_KEY) });
  // added after renderGlance's own click handler, so the tab and window are already switched: kept for the next time it opens
  if (first) root.addEventListener("click", keep);
}

const plugin = window.orca && window.orca.plugin;
if (plugin) {
  plugin.on("glance.update", show);
  plugin.request("glance.get", undefined, { timeoutMs: 30000 }).then(show, () => show({ note: "QuotaSense worker not answering" }));
} else show({ note: "Open this panel in Orca" });
