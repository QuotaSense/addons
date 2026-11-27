// The QuotaSense glance JSON feed as an HTML panel: the design of the text panels (quotasense/glance_text.py and the
// Claude Code mod's hooks/glance.ts) with the same structure, order, wording, glyphs and colours: the title row, the tab
// switch Now | Usage | Projects | Trends | Tips, alert cards, then the tab's cards. Bars and charts are Braille cells as in
// the text panels; renderGlance fits their cell count to the width they get. ES module, no dependencies, styles in
// glance.css, no inline styles (works under a strict CSP, style-src 'self'), in a VS Code webview and in the PWA alike.
// The Session card is the mod's own (it needs Claude Code session data): not drawn here.
//   import { renderGlance } from "./glance-web.js"; renderGlance(el, glance, { tab: "now" });
//   glanceHTML(glance, tab, { now, fit, win }) returns the same markup as a string (tests, server-side use).
//   win: the Projects card's window, "24h", "7d" or "30d" (the default); renderGlance keeps it in el._qg.win as the tab.

// the app's tab order: id, label, the label when the full ones do not fit; the old machines tab id shows Now
export const TABS = [["now", "Now", "Now"], ["spend", "Usage", "Use"], ["projects", "Projects", "Prj"], ["trends", "Trends", "Tre"], ["tips", "Tips", "Tip"]];
const NAMES = { claude: "Claude", codex: "Codex", ollama: "Ollama", antigravity: "Antigravity" };
const LEVEL = { warn: "△", bad: "▲" };  // level as a glyph too, never colour alone
const ALERT = "⚠︎ ";  // an alert card's mark, its text form (U+FE0E) and a space
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DAY2 = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NOT_STARTED = "not started";  // = the app's Quota row for a window not running
const HEAT = "⠀⡀⣀⣤⣶⣿";  // the Weekly rhythm's heat levels 0-5 as dot height
const CELLS = 20;  // a bar's cells before renderGlance has measured the room it gets

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Python's format rounds a tie to even; toFixed rounds it up: this matches glance_text.py (= glance.ts fix)
const fix = (x, d = 0) => { const y = x * 10 ** d, r = Math.round(y); return ((Math.abs(y % 1) === 0.5 && r % 2 ? r - 1 : r) / 10 ** d).toFixed(d); };
const commas = (v) => fix(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
// = advice._tok: Ŧ, a thin space, then 1.2B / 12M / 1.2M / 340k / 999
export const tok = (v) => {
  v = Number(fix(v || 0));
  return "Ŧ " + (v >= 1e9 ? fix(v / 1e9, 1) + "B" : v >= 1e7 ? fix(v / 1e6) + "M" : v >= 1e6 ? fix(v / 1e6, 1) + "M" : v >= 1e3 ? fix(v / 1e3) + "k" : commas(v));
};
// usd is plan-equivalent list price, never money spent: always ≈
export const usd = (v) => "≈ $" + (v >= 100 ? commas(v) : fix(v || 0, 2));
const pad = (n) => String(n).padStart(2, "0");
const sameDay = (a, b) => a.toDateString() === b.toDateString();
// "19:20" today, else "Sa 16:00" (local time, the app's two-letter weekday)
export const at = (epoch, now) => {
  const d = new Date(epoch * 1000), hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
  return sameDay(d, new Date(now * 1000)) ? hm : DAY2[d.getDay()] + " " + hm;
};
// "14:20" today, else "30 Nov" (= glance_text._day)
const day = (t, now) => { const d = new Date(t * 1000); return sameDay(d, new Date(now * 1000)) ? pad(d.getHours()) + ":" + pad(d.getMinutes()) : d.getDate() + " " + MON[d.getMonth()]; };
export const ago = (iso, now) => {
  const t = Date.parse(iso);
  if (!isFinite(t)) return "·";
  const s = now - t / 1000;
  return s < 120 ? "now" : s < 3600 ? Math.floor(s / 60) + " min ago" : s < 86400 ? Math.floor(s / 3600) + " h ago" : Math.floor(s / 86400) + " d ago";
};
// t seconds ago, compact: "now", "20m ◷", "2h ◷", "3d ◷" (= glance_text._since)
const since = (t) => t < 120 ? "now" : t < 3600 ? Math.floor(t / 60) + "m ◷" : t < 86400 ? Math.floor(t / 3600) + "h ◷" : Math.floor(t / 86400) + "d ◷";
export const seen = (iso, now) => { const t = Date.parse(iso); return isFinite(t) ? since(now - t / 1000) : "·"; };
// = events._dur: "2d 3h", "1h 5m", "12m"
export const dur = (sec) => {
  const m = Number(fix(Math.max(0, sec) / 60)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
};
// a reading over an hour old (or stale), in place of the reset: its age as Machines' last seen ("9h ◷")
const old = (q, now) => q.seen && (q.stale || now - q.seen > 3600) ? since(now - q.seen) : q.stale ? "stale" : "";
const clamp01 = (x) => Math.max(0, Math.min(x || 0, 1));

/* Braille bars, = glance_text._cells / dots / spark. A bar is runs of [class, text]; its cells are in a .qg-b span
   carrying data-bar, the key renderGlance measures (every bar of one key gets the same count). */
function cells(frac, n, pace = null) {
  const u = frac > 0 ? Math.max(Math.round(clamp01(frac) * n), 1) : 0, p = pace === null ? 0 : Math.round(clamp01(pace) * n);
  const out = Array.from({ length: n }, (_, i) => i < u ? ["used", "■"] : i < p ? ["pace", i === p - 1 ? "■" : "■"] : ["track", "■"]);
  if (pace !== null && pace >= 1 && n) out[n - 1] = ["limit", "■"];  // the forecast's end at the limit, red
  return out;
}
// whole cells: ■ filled (any use shows one) on the track
const dots = (frac, n, cls) => { const u = frac > 0 ? Math.max(Math.round(clamp01(frac) * n), 1) : 0;
  return Array.from({ length: n }, (_, i) => i < u ? [cls, "■"] : ["qg-tr", "■"]); };
const EIGHTHS = " ▁▂▃▄▅▆▇█";  // block eighths: the Last 24 hours bars (owner 2026-11-22, was Braille). = glance_text.spark
function spark(vals, top) {  // two rows, one cell per pair of values (their larger): idle the ▁ baseline, use 2..16 eighths (square root of top)
  let up = "", lo = "";
  for (let i = 0; i < vals.length; i += 2) {
    const v = Math.max(...vals.slice(i, i + 2)), h = v ? Math.min(Math.floor(Math.sqrt(Math.min(v / top, 1)) * 15), 14) + 2 : 1;
    up += EIGHTHS[Math.max(h - 8, 0)]; lo += EIGHTHS[Math.min(h, 8)];
  }
  return [up, lo];
}
const runs = (cs) => {  // neighbours of one class joined, each run a span
  const out = [];
  for (const [c, t] of cs) out.length && out[out.length - 1][0] === c ? out[out.length - 1][1] += t : out.push([c, t]);
  return out.map(([c, t]) => c ? `<span class="${c}">${grid(t)}</span>` : grid(t)).join("");
};
// each cell its own 1ch box: a font without Braille falls back to one whose glyphs (and the blank U+2800) differ in width,
// which drifts the two rows of a chart apart; fixed boxes keep every row on the same columns
const grid = (t) => [...t].map((c) => `<i>${c}</i>`).join("");
const bar = (key, cs, extra = "") => `<span class="qg-b${extra}" data-bar="${key}" aria-hidden="true">${runs(cs)}</span>`;
// a quota bar: used bold in the level colour, the prediction muted (red when it reaches the limit), the limit mark red
const meter = (frac, n, pace, lv) => cells(frac, n, pace).map(([k, c]) =>
  [k === "used" ? "qg-u qg-" + lv : k === "pace" ? (pace >= 1 ? "qg-red" : "qg-pace") : k === "limit" ? "qg-red" : "qg-tr", c]);
// hour labels under the 24 h charts, by position: 0, 6, 12, 18 under the cell holding that hour (= glance_text._axis)
function axis(hour, ncells, n) {
  const out = Array(ncells).fill(" ");
  for (let j = 0; j < n; j++) {
    const hr = ((hour - (n - 1) + j) % 24 + 24) % 24, a = Math.floor(Math.ceil(j * ncells * 2 / n) / 2), s = String(hr);
    if (hr % 6 === 0 && a + s.length <= ncells && out.slice(Math.max(a - 1, 0), a + s.length + 1).every((c) => c === " ")) out.splice(a, s.length, ...s);
  }
  return out.join("");
}

/* Cards: 1px square borders, the title bold in the top border, an optional dim note at its right end; a level card
   (alerts) has its border and mark in the level colour. */
const card = (title, body, { right = "", lv = "", mark = "", cls = "" } = {}) =>
  `<section class="qg-card${lv ? " qg-c-" + lv : ""}${cls ? " " + cls : ""}"><h3 class="qg-ct"><span class="qg-cn">${mark ? `<span class="qg-mark">${esc(mark)}</span>` : ""}${esc(title)}</span>`
  + `${right ? `<span class="qg-cr">${right}</span>` : ""}</h3>${body}</section>`;
const dim = (t) => `<span class="qg-dim">${esc(t)}</span>`;
const empty = (t) => `<div class="qg-dim">${esc(t)}</div>`;
const lvCls = (lv) => lv ? " qg-" + lv : "";
const lvMark = (lv, t) => (LEVEL[lv] ? LEVEL[lv] + " " : "") + t;

function title(g) {  // [Q] (brand, bold), QuotaSense (bold), ᵖʳᵒ (brand, Pro only), the version dim at the right
  return `<div class="qg-title"><span><b class="qg-brand">[Q]</b> <b>QuotaSense</b>${g.tier === "pro" ? `<span class="qg-pro" title="Pro">ᵖʳᵒ</span>` : ""}</span>`
    + `${g.version ? `<span class="qg-dim">v${esc(g.version)}</span>` : ""}</div>`;
}

function alertCard(a, now) {  // a limit forecast as rows, the values at the right; else its text, ≈ for approx.
  let body = `<div class="qg-text">${esc((a.body || a.text || "").replaceAll("approx. ", "≈ "))}</div>`;
  if (a.hits_at && a.resets_at) {
    const rows = [["Hits limit", "≈ " + at(a.hits_at, now)], ["Reset", "↻ " + at(a.resets_at, now)],
      ...(a.burn != null ? [["Burn rate", `≈ ${a.burn}%/${a.per}`]] : []), ["Blocked for", "≈ " + dur(a.resets_at - a.hits_at)]];  // no To last (owner 2026-11-21)
    body = `<div class="qg-kv">` + rows.map(([k, v]) => `<span>${esc(k)}</span><span class="qg-r">${esc(v)}</span>`).join("") + `</div>`;
  } else if (a.forecast != null && a.resets_at) {  // a warn forecast as rows too (owner 2026-11-22)
    const rows = [["Forecast", `≈ ${a.forecast}%`], ["Reset", "↻ " + at(a.resets_at, now)], ...(a.burn != null ? [["Burn rate", `≈ ${a.burn}%/${a.per}`]] : [])];
    body = `<div class="qg-kv">` + rows.map(([k, v]) => `<span>${esc(k)}</span><span class="qg-r">${esc(v)}</span>`).join("") + `</div>`;
  }
  return card(a.title ? a.title + " limit" : "Alert", body, { lv: a.level === "bad" ? "bad" : "warn", mark: ALERT });
}

// The Quota card: a section per provider headed by its name in its series colour (the plan dim), a row per window:
// window, bar, %, ▲, ↻ reset (or the reading's age "9h ◷"); a Pro run-out time under it.
function quotaCard(g, now, fit) {
  const qs = g.quota || [], plans = g.plans || {}, n = fit.q || CELLS;
  if (!qs.length) return empty("No live quota reading");
  const rows = qs.map((q, i) => {
    const head = i && qs[i - 1].provider === q.provider ? "" : `<div class="qg-ph"><span class="qg-p-${esc(q.provider)}">${esc(NAMES[q.provider] || q.provider)}</span>`
      + `${plans[q.provider] ? " " + dim(plans[q.provider]) : ""}</div>`;
    const name = (NAMES[q.provider] || q.provider) + " " + q.window;
    if (q.resets_at == null) return head + `<div class="qg-qr" aria-label="${esc(name)}: not started"><span class="qg-dim">${esc(q.window)}</span>`
      + bar("q", meter(0, n, null, "ok")) + `<span class="qg-dim qg-ns">${NOT_STARTED}</span></div>`;
    const pace = q.projected_pct == null ? null : q.projected_pct / 100, lv = q.stale ? "stale" : q.level, tail = old(q, now);
    const said = `${name}: ${Math.round(q.used_pct)}%` + (q.runs_out_at ? ", hits limit ≈ " + at(q.runs_out_at, now) : "") + (tail ? ", seen " + tail.replace(" ◷", " ago") : ", reset " + at(q.resets_at, now));
    return head + `<div class="qg-qr${q.stale ? " qg-isold" : ""}" aria-label="${esc(said)}"><span class="qg-dim">${esc(q.window)}</span>`
      + bar("q", meter(q.used_pct / 100, n, pace, lv)) + `<b class="qg-r">${Math.round(q.used_pct)}%</b>`
      + `<span class="qg-lv${lvCls(q.level)}">${LEVEL[q.level] || ""}</span><span class="qg-dim qg-r">${esc(tail || "↻ " + at(q.resets_at, now))}</span></div>`
      + (q.runs_out_at ? `<div class="qg-qs qg-dim">hits limit ≈ ${esc(at(q.runs_out_at, now))}</div>` : "");
  }).join("");
  return card("Quota", `<div class="qg-quota">${rows}</div>`);
}

// The Machines card (app.js renderHosts): per machine ◼ live / ◻ idle, its name, a bar of today's Ŧ against the busiest
// machine in its machine colour, △ / ▲ when a provider line needs attention, today's Ŧ and last seen; then a line per
// provider: provider (series colour) | version | plan | sign-in (▪ its light, ▫ unknown) | last active.
function machinesCard(g, now, fit) {
  const ms = g.machines || [];
  if (!ms.length) return "";
  const n = fit.m || CELLS, top = Math.max(0, ...ms.map((m) => m.today_tok || 0)) || 1;
  const rows = ms.map((m, i) => {
    const ps = m.providers || [], lv = ps.some((p) => p.lv === "bad") ? "bad" : ps.some((p) => p.lv === "warn") ? "warn" : "";
    return `<div class="qg-mn"><span class="${m.live ? "qg-ok" : "qg-dim"}" aria-label="${m.live ? "live" : "idle"}">${m.live ? "◼" : "◻"}</span> ${esc(m.name)}</div>`
      + `<div class="qg-mb">${bar("m", dots((m.today_tok || 0) / top, n, "qg-u qg-h" + (i % 6)))}<span class="qg-mt${lvCls(lv)}" title="today">${esc(lvMark(lv, tok(m.today_tok)))}</span></div>`
      + `<span class="qg-dim qg-r" title="last seen">${esc(seen(m.last_seen, now))}</span>`
      + ps.map((p) => {
        const si = p.si === "to" && p.until ? "to " + day(p.until, now) : p.si, light = p.si === "–" ? "qg-dim" : p.si_lv ? "qg-" + p.si_lv : "qg-ok";
        const act = p.hook_off ? `<span class="qg-warn qg-r">△ hook off</span>` : `<span class="qg-dim qg-r">${esc(p.active ? day(p.active, now) : "·")}</span>`;
        return `<span class="qg-pn qg-p-${esc(p.k)}">${esc(NAMES[p.k] || p.k)}</span>`
          + `<span class="qg-mv ${p.ver_lv ? "qg-" + p.ver_lv : "qg-dim"}">${esc(lvMark(p.ver_lv, p.ver))}</span><span class="qg-mp qg-dim">${esc(p.plan)}</span>`
          + `<span class="qg-ms"><span class="${light}">${p.si === "–" ? "▫" : "▪"}</span> <span class="${p.si_lv ? "qg-" + p.si_lv : "qg-dim"}">${esc(lvMark(p.si_lv, si))}</span></span>${act}`;
      }).join("");
  }).join("");
  const live = ms.filter((m) => m.live).length;
  return card("Machines", `<div class="qg-mach">${rows}</div>`, { right: `${live} of ${ms.length} live` });
}

// The Usage card: Today, 7 days, 30 days and this project (Ŧ, ≈ $), a rule, then the 7 day bars (day ┤ bar Ŧ).
function usageCard(g, fit) {
  const u = g.use || {}, p = g.project, n = fit.d || CELLS;
  const figs = [["Today", u.today], ["7 days", u.d7], ["30 days", u.d30]].map(([k, x]) => [k, (x || {}).tok, (x || {}).usd])
    .concat(p ? [[p.name, p.d30_tok, p.d30_usd]] : []);
  const days = (g.spend && g.spend.days) || [], top = Math.max(0, ...days.map((d) => d.tok)) || 1;
  return card("Usage", `<div class="qg-sum">` + figs.map(([k, t, d], i) => `<span class="qg-cut${i === 3 ? " qg-proj" : ""}"${i === 3 ? ` title="this project, its last 30 days"` : ""}>${esc(k)}</span>`
    + `<span class="qg-r">${tok(t)}</span><span class="qg-r">${usd(d)}</span>`).join("") + `</div>`
    + (days.length ? `<hr class="qg-rule"><div class="qg-days">` + days.map((d) => {
      const [y, mo, da] = d.date.split("-").map(Number);
      return `<span>${DAYS[new Date(y, mo - 1, da).getDay()]}</span><span class="qg-dim qg-mono">┤</span>${bar("d", dots(d.tok / top, n, "qg-u qg-brand"))}<span class="qg-r">${tok(d.tok)}</span>`;
    }).join("") + `</div>` : ""));
}

// Last 24 hours (Pro): per machine its name and 24 h Ŧ, a 2-row Braille chart in its machine colour on one scale shared
// by every machine (the current hour bold), its busiest hour ↑Ŧ and ≈ $ beside it; an hour axis under the last chart.
function last24Card(g, now, fit) {
  const ms = (g.machines || []).map((m, i) => [i, m]).filter(([, m]) => m.h24 && m.h24.length);
  if (!ms.length) return "";
  const top = Math.max(0, ...ms.flatMap(([, m]) => m.h24)) || 1, cn = fit.l || CELLS, nh = ms[0][1].h24.length;
  const slot = (k) => Math.floor(k * nh / (cn * 2));  // the hour a dot column draws: the chart fills the card's width
  const rows = ms.map(([i, m]) => {
    const h = m.h24, [up, lo] = spark(Array.from({ length: cn * 2 }, (_, k) => slot(k) < h.length ? h[slot(k)] : 0), top);
    const ink = (j, idle) => idle ? "qg-tr" : "qg-h" + (i % 6) + (slot(2 * j + 1) === nh - 1 ? " qg-u" : "");
    return `<div class="qg-lh"><span><span class="${m.live ? "qg-ok" : "qg-dim"}">${m.live ? "◼" : "◻"}</span> ${esc(m.name)}</span><span class="qg-r">${tok(m.h24_tok ?? h.reduce((a, b) => a + b, 0))}</span></div>`
      + bar("l", [...up].map((c, j) => [ink(j, false), c]), " qg-sp") + `<span class="qg-dim qg-lv2">↑${tok(m.h24_peak ?? Math.max(...h))}</span>`
      + bar("l", [...lo].map((c, j) => [ink(j, c === "▁"), c]), " qg-sp") + `<span class="qg-dim qg-lv2">${m.h24_usd != null ? usd(m.h24_usd) : ""}</span>`;
  }).join("");
  return card("Last 24 hours", `<div class="qg-l24">${rows}<span class="qg-b qg-dim" data-bar="l">${grid(axis(new Date(now * 1000).getHours(), cn, nh))}</span><span class="qg-dim qg-lv2">now</span></div>`);
}

// short machine names for tags: the prefix every name shares dropped (HomeMac, HomePC -> Mac, PC), 4 letters at most
function tags(ms) {
  const names = ms.map((m) => m.name);
  let pre = "";
  if (names.length > 1) for (let i = Math.min(...names.map((x) => x.length)); i > 0; i--) if (names.every((x) => x.startsWith(names[0].slice(0, i)))) { pre = names[0].slice(0, i); break; }
  return names.map((x) => (x.slice(pre.length) || x).slice(0, 4));
}

// The Projects card in Ŧ, two rows a project: ▪ when it is this one, its name, the machines that worked on it (tags in their
// machine colour, busiest first) and last active; then a bar against the top project, Ŧ and ≈ $. Over win, picked with the
// app's 24h | 7d | 30d switch at the card's right (24h and 7d: glance projects_win; a glance without it: no switch).
export const WINS = [["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]];
function projectsCard(g, now, fit, win) {
  const pw = g.projects_win, [k, span] = (pw && WINS.find(([x]) => x === win)) || WINS[2];
  const ps = (k === "30d" ? g.projects : pw[k]) || [], cur = (g.project || {}).name, n = fit.p || CELLS;
  const right = pw ? `<span class="qg-wins" role="group" aria-label="Window">` + WINS.map(([x, l]) =>
    `<button type="button" class="qg-win" data-win="${x}" aria-pressed="${x === k}" aria-label="${l}">${x}</button>`).join("") + `</span>` : "30 days";
  if (!ps.length) return card("Projects", empty("No projects in " + span), { right });
  const tg = (g.machines || []).length ? tags(g.machines) : [], top = Math.max(...ps.map((p) => p.tok)) || 1;
  return card("Projects", `<div class="qg-projs">` + ps.map((p) => `<span class="qg-brand">${p.name === cur ? "▪" : ""}</span><span class="qg-cut">${esc(p.name)}</span>`
    + `<span class="qg-tags">${(p.hosts || []).filter((i) => i < tg.length).map((i) => `<span class="qg-h${i % 6}">${esc(tg[i])}</span>`).join(" ")}</span>`
    + `<span class="qg-dim qg-r">${esc(p.last ? day(p.last, now) : "·")}</span>`
    + `<span></span>${bar("p", dots(p.tok / top, n, "qg-u qg-brand"))}<span class="qg-r">${tok(p.tok)}</span><span class="qg-dim qg-r">${usd(p.usd)}</span>`).join("") + `</div>`, { right });
}

// The Weekly rhythm: a row per weekday (today bold), its 24 hours stretched over the card's width in the app's five heat
// levels (a cell narrower than an hour shows the highest level it holds), an hour axis under it.
function rhythmCard(g, now, fit) {
  const days = (g.trends || {}).rhythm || [], cn = fit.r || 24;
  if (!days.length) return card("Weekly rhythm", empty("No use in 30 days"), { right: "30 days" });
  const today = (new Date(now * 1000).getDay() + 6) % 7;
  const span = Array.from({ length: cn }, (_, j) => { const lo = Math.floor(j * 24 / cn); return [lo, Math.max(Math.floor((j + 1) * 24 / cn), lo + 1)]; });
  const ax = Array(cn).fill(" ");
  for (const h of [0, 6, 12, 18]) { const a = Math.ceil(h * cn / 24), s = String(h); if (a + s.length <= cn) ax.splice(a, s.length, ...s); }
  return card("Weekly rhythm", `<div class="qg-rh">` + days.slice(0, 7).map((lv, d) => {
    const b = d === today ? " qg-today" : "";
    const row = b ? " qg-rt" : d > 4 ? " qg-rwe" : " qg-rwd";  // owner 2026-11-22: weekdays blue, the weekend grey, today brand
    return `<span class="${b ? "qg-brand" + b : "qg-dim"}">${DAY2[(d + 1) % 7]}</span>` + bar("r", span.map(([lo, hi]) => {
      const k = Math.max(...[...lv.slice(lo, hi)].map(Number)); return ["qg-k" + k, k ? "◼" : "◻"]; }), row + b);
  }).join("") + `<span></span><span class="qg-b qg-dim" data-bar="r">${grid(ax.join(""))}</span>`
    + `<span></span><span class="qg-rl qg-dim">Less <span class="qg-b qg-rwe">${runs([1, 2, 3, 4, 5].map((k) => ["qg-k" + k, "◼"]))}</span> More</span></div>`, { right: "30 days" });
}

// A Trends share card in Ŧ (Activity, Shell commands): name, a bar against the top row, Ŧ and its %; Other and Unknown muted.
function shareCard(key, t, rs, none, fit) {
  if (!rs || !rs.length) return card(t, empty(none), { right: "30 days" });
  const n = fit[key] || CELLS, top = Math.max(...rs.map((r) => r[1])) || 1, rest = (k) => k === "Other" || k === "Unknown";
  return card(t, `<div class="qg-share">` + rs.map(([k, v, p]) => `<span class="qg-cut${rest(k) ? " qg-dim" : ""}">${esc(k)}</span>`
    + bar(key, dots(v / top, n, rest(k) ? "qg-pace" : "qg-u qg-brand")) + `<span class="qg-r">${tok(v)}</span><span class="qg-dim qg-r">${p == null ? "" : p + "%"}</span>`).join("") + `</div>`, { right: "30 days" });
}

// The tip cards, one card a tip, its name as the title and its level at the right: the problem (brand), the evidence
// (dim), what the pattern used (Ŧ, ≈ $), the step to take. Free: the app's Pro line.
function tipsCards(g) {
  if (g.tier !== "pro") return card("Tips", empty("Pro shows tips from your own usage"));
  const ts = g.tips || [];
  if (!ts.length) return card("Tips", empty("No tips apply now"));
  return ts.map((t) => {
    const used = [t.tok != null ? tok(t.tok) : "", t.usd != null ? usd(t.usd) : ""].filter(Boolean);
    return card(t.name || "Tip", `<div class="qg-brand">${esc(t.title)}</div>` + (t.why || []).map((x) => `<div class="qg-dim">${esc(x)}</div>`).join("")
      + (used.length ? `<div class="qg-used"><span class="qg-dim">Used</span><span class="qg-r">${used.map((x) => `<span>${esc(x)}</span>`).join("")}</span></div>` : "")
      + (t.fix ? `<div>${esc(t.fix)}</div>` : ""), { right: esc(LEVEL[t.level] || "") });
  }).join("");
}

export function glanceHTML(g, tab = "now", { now = Date.now() / 1000, fit = {}, win = "30d" } = {}) {
  tab = TABS.some(([k]) => k === tab) ? tab : "now";  // "machines" (an older saved tab) shows Now
  const tabs = TABS.map(([k, label, short]) => `<button type="button" role="tab" class="qg-tab" data-tab="${k}" aria-selected="${k === tab}" aria-label="${label}">`
    + `<span class="qg-tl" data-l="${label}">${label}</span><span class="qg-ts" data-l="${short}" aria-hidden="true">${short}</span></button>`).join("");
  const top = (g.stale ? `<div class="qg-stalebar qg-dim">Updated ${esc(ago(g.generated_at, now))}</div>` : "") + (g.alerts || []).map((a) => alertCard(a, now)).join("");
  const t = g.trends || {};
  const body = tab === "spend" ? usageCard(g, fit) + last24Card(g, now, fit)
    : tab === "projects" ? projectsCard(g, now, fit, win)
    : tab === "trends" ? rhythmCard(g, now, fit) + shareCard("a", "Activity", t.activity, "No turns in 30 days", fit) + shareCard("s", "Shell commands", t.shell, "No shell commands in 30 days", fit)
    : tab === "tips" ? tipsCards(g)
    : quotaCard(g, now, fit) + machinesCard(g, now, fit);
  return `<div class="qg${g.stale ? " qg-isstale" : ""}" data-tab="${tab}">${title(g)}<div class="qg-tabs" role="tablist">${tabs}</div>`
    + `${top}<div class="qg-body" role="tabpanel">${body}</div><span class="qg-b qg-probe" aria-hidden="true">${grid("■■■■■■■■■■")}</span></div>`;
}

// The cells each bar key has room for, from the drawn widths (a bar's width comes from its grid column, not its cells).
function measure(el) {
  const pr = el.querySelector && el.querySelector(".qg-probe"), cw = pr ? pr.getBoundingClientRect().width / 10 : 0, fit = {};
  if (!cw) return null;
  for (const b of el.querySelectorAll("[data-bar]")) {
    const n = Math.max(Math.floor(b.getBoundingClientRect().width / cw), 3);
    fit[b.dataset.bar] = Math.min(fit[b.dataset.bar] ?? n, n);
  }
  return fit;
}

// Renders into el and keeps the tab buttons working; call again with a new glance to refresh (the tab is kept). Bars are
// drawn again with the cells that fit, and again when the panel's width changes.
export function renderGlance(el, g, opts = {}) {
  const prev = el._qg || {};
  el._qg = { g, tab: opts.tab || prev.tab || "now", win: opts.win || prev.win || "30d", now: opts.now, fit: prev.fit || {} };
  const draw = () => {
    const o = { fit: el._qg.fit, win: el._qg.win, ...(el._qg.now == null ? {} : { now: el._qg.now }) };
    el.innerHTML = glanceHTML(el._qg.g, el._qg.tab, o);
    const fit = measure(el);
    if (fit && JSON.stringify(fit) !== JSON.stringify(el._qg.fit)) { el._qg.fit = fit; el.innerHTML = glanceHTML(el._qg.g, el._qg.tab, { ...o, fit }); }
  };
  el._qg.draw = draw;
  draw();
  if (!el._qgClick) {
    el._qgClick = (e) => {
      const b = e.target.closest && e.target.closest("[data-tab]");
      const w = e.target.closest && e.target.closest("[data-win]");  // the Projects card's window switch
      if (b && b.tagName === "BUTTON" && b.dataset.tab) { el._qg.tab = b.dataset.tab; el._qg.draw(); }
      else if (w && w.tagName === "BUTTON" && w.dataset.win) { el._qg.win = w.dataset.win; el._qg.draw(); }
    };
    el.addEventListener("click", el._qgClick);
    if (typeof ResizeObserver === "function") {
      let w = 0;
      new ResizeObserver(([e]) => { if (Math.round(e.contentRect.width) !== w) { w = Math.round(e.contentRect.width); el._qg.draw(); } }).observe(el);
    }
  }
  return el;
}
