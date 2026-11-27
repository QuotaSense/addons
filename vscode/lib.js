// Pure helpers for the extension (no vscode import), so node --test covers them. The glance is the QuotaSense JSON feed with glance: 1.
"use strict";

const NAMES = { claude: "Claude", codex: "Codex", ollama: "Ollama", antigravity: "Antigravity" };
const ORDER = { none: -1, ok: 0, warn: 1, bad: 2 };
const SEEN_MAX = 200;

const glanceUrl = (base, project) => base + "/glance.json" + (project ? "?project=" + encodeURIComponent(project) : "");
const cliArgs = (project) => ["glance", "--json", ...(project ? ["--project", project] : [])];

// The windows the status bar shows: Claude's, else the first provider with a reading (as the glance `line`).
function shown(g) {
  const q = (g && g.quota) || [];
  const p = q.some((x) => x.provider === "claude") ? "claude" : q[0] && q[0].provider;
  return q.filter((x) => x.provider === p);
}

const pct = (q) => q.stale ? "–" : Math.round(q.used_pct) + "%";

// "QS 5h 21% · 7d 72%": used % only on every tier (Free never gets a projection from the glance anyway).
function statusText(g) {
  const rows = shown(g);
  return rows.length ? "QS " + rows.map((q) => q.window + " " + pct(q)).join(" · ") : "QS –";
}

// Worst level among the shown windows; none when stale (no colour on old data). Free levels are used % only (glance.enforce).
function statusLevel(g) {
  if (!g || g.stale) return "none";
  return shown(g).filter((q) => !q.stale).reduce((w, q) => ORDER[q.level] > ORDER[w] ? q.level : w, "none");
}

const pad = (n) => String(n).padStart(2, "0");
// = glance-web.js `at`: "19:20" today, else "Sa 16:00" (local time)
function at(epoch, now) {
  const d = new Date(epoch * 1000), hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
  return d.toDateString() === new Date(now * 1000).toDateString() ? hm : d.toLocaleDateString("en", { weekday: "short" }).slice(0, 2) + " " + hm;
}
// = glance-web.js `tok`: Ŧ, a thin space, then the amount
const kfmt = (v) => v >= 1e9 ? (v / 1e9).toFixed(1) + "B" : v >= 1e7 ? (v / 1e6).toFixed(0) + "M" : v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? (v / 1e3).toFixed(0) + "k" : Math.round(v).toLocaleString("en");
const tok = (v) => "Ŧ " + kfmt(v || 0);

// = app.js ago / explore.js quotaAge (glance-web.js old)
const appAgo = (t, now) => { const m = Math.round((now - t) / 60);
  return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 2880 ? Math.round(m / 60) + " hr ago" : Math.round(m / 1440) + " d ago"; };
const old = (q, now) => q.seen && (q.stale || now - q.seen > 3600) ? "seen " + appAgo(q.seen, now) : "";

// The hover: the Now rows, one per window, then today's Ŧ. Markdown with theme icons ($(lock) on Free).
function tooltip(g, now = Date.now() / 1000, note = "") {
  const lines = ["**QuotaSense**" + (g.tier === "free" ? " · $(lock) Free" : "")];
  if (note) lines.push(note);
  if (g.stale) lines.push("Updated " + Math.max(1, Math.round((now - Date.parse(g.generated_at) / 1000) / 60)) + " min ago");
  for (const q of g.quota || []) {  // as the app's Quota rows: "not started", "seen 6 hr ago" for a reading over an hour old
    const name = (NAMES[q.provider] || q.provider) + " " + q.window;
    if (q.resets_at == null) { lines.push(name + " not started"); continue; }
    lines.push([name + " " + pct(q), q.runs_out_at ? "runs out approx. " + at(q.runs_out_at, now) : "", old(q, now) || "reset " + at(q.resets_at, now)].filter(Boolean).join(" · "));
  }
  if (!(g.quota || []).length) lines.push("No live quota reading");
  if (g.use && g.use.today) lines.push("Today " + tok(g.use.today.tok));
  return lines.join("  \n");
}

// Alerts this host has not shown yet. Ids are stable per window, reset and threshold (glance._alerts), so one each.
const newAlerts = (g, seen) => ((g && g.alerts) || []).filter((a) => a && a.id && !seen.includes(a.id));
const markSeen = (seen, alerts) => [...seen, ...alerts.map((a) => a.id)].slice(-SEEN_MAX);

// The webview page: no remote anything, one nonce'd module script; data arrives by postMessage from the extension host.
function panelHTML({ cspSource, nonce, media }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource}; img-src ${cspSource}; font-src ${cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${media}/glance.css"><link rel="stylesheet" href="${media}/panel.css">
<title>QuotaSense</title></head><body>
<div id="note" class="qs-note" hidden></div><div id="root"><div class="qs-wait">Reading QuotaSense</div></div>
<script type="module" nonce="${nonce}" src="${media}/panel.js"></script></body></html>`;
}

module.exports = { glanceUrl, cliArgs, statusText, statusLevel, tooltip, newAlerts, markSeen, panelHTML, at, tok, SEEN_MAX };
