// The webview: draws the glance the extension host posts in, with the shared renderer (copied from quotasense/pwa).
import { renderGlance } from "./glance-web.js";

const api = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;
const root = document.getElementById("root"), note = document.getElementById("note");

// VS Code marks the theme on body; glance.css switches its tokens on :root[data-theme]
const theme = () => {
  const c = document.body.classList;
  document.documentElement.dataset.theme = c.contains("vscode-light") || c.contains("vscode-high-contrast-light") ? "light" : "dark";
};
new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
theme();

window.addEventListener("message", (e) => {
  const m = e.data || {};
  note.textContent = m.note || "";
  note.hidden = !m.note;
  const st = api && api.getState() || {};
  if (m.glance) renderGlance(root, m.glance, { tab: st.tab, win: st.win });
});
// after renderGlance's own click handler, so the tab and the Projects window are already switched: kept across reloads of the view
root.addEventListener("click", () => api && root._qg && api.setState({ tab: root._qg.tab, win: root._qg.win }));
api && api.postMessage({ type: "ready" });
