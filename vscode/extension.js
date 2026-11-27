// QuotaSense for VS Code, Cursor and Windsurf: a status bar item, a side panel and one warning per new alert, all
// drawn from the QuotaSense glance JSON feed. Display only: reads GET /glance.json on loopback, else the CLI.
"use strict";
const vscode = require("vscode");
const crypto = require("crypto");
const { execFile } = require("child_process");
const lib = require("./lib");

const BASE = "http://127.0.0.1:8765";
const POLL_MS = 60 * 1000;
const VIEW = "quotasense.glance";
const SEEN_KEY = "quotasense.seenAlerts";

// Server first; if it is down, the CLI (only works when `quotasense` is on PATH). null when neither answers.
async function load(project) {
  try {
    const r = await fetch(lib.glanceUrl(BASE, project), { signal: AbortSignal.timeout(5000) });
    const g = r.ok && await r.json();
    if (g && g.glance === 1) return { g, src: "server" };
  } catch { /* server down: try the CLI */ }
  return new Promise((done) => execFile("quotasense", lib.cliArgs(project), { timeout: 20000, windowsHide: true }, (err, out) => {
    try {
      const g = !err && JSON.parse(out);
      done(g && g.glance === 1 ? { g, src: "cli" } : null);
    } catch { done(null); }
  }));
}

class Panel {
  constructor(uri) { this.uri = uri; this.view = null; this.msg = null; }
  resolveWebviewView(view) {
    this.view = view;
    const media = vscode.Uri.joinPath(this.uri, "media");
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    view.webview.html = lib.panelHTML({ cspSource: view.webview.cspSource, nonce: crypto.randomBytes(16).toString("base64"),
      media: view.webview.asWebviewUri(media).toString() });
    view.webview.onDidReceiveMessage((m) => m && m.type === "ready" && this.post());
    view.onDidDispose(() => { this.view = null; });
  }
  post(msg) {
    if (msg) this.msg = msg;
    if (this.view && this.msg) this.view.webview.postMessage(this.msg);
  }
}

function activate(ctx) {
  const item = vscode.window.createStatusBarItem("quotasense.status", vscode.StatusBarAlignment.Right, 100);
  item.name = "QuotaSense";
  item.text = "QS …";
  item.command = "quotasense.show";
  item.show();
  const panel = new Panel(ctx.extensionUri);
  let last = null, busy = false;

  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
      const res = await load(folder ? folder.name : "");
      const note = res && res.src === "cli" ? "QuotaSense not running, read with the CLI" : res ? "" : "QuotaSense not running";
      if (res) last = res.g;
      if (!res) {
        item.text = "QuotaSense not running";
        item.tooltip = "Start QuotaSense, then this updates within a minute.";
        item.backgroundColor = undefined;
      } else {
        const lvl = lib.statusLevel(last);
        item.text = lib.statusText(last);
        const md = new vscode.MarkdownString(lib.tooltip(last, Date.now() / 1000, note), true);
        item.tooltip = md;
        item.backgroundColor = lvl === "bad" ? new vscode.ThemeColor("statusBarItem.errorBackground")
          : lvl === "warn" ? new vscode.ThemeColor("statusBarItem.warningBackground") : undefined;
        const fresh = lib.newAlerts(last, ctx.globalState.get(SEEN_KEY, []));
        if (fresh.length) {
          await ctx.globalState.update(SEEN_KEY, lib.markSeen(ctx.globalState.get(SEEN_KEY, []), fresh));
          for (const a of fresh) {
            vscode.window.showWarningMessage("QuotaSense: " + a.text, "Open panel")
              .then((pick) => pick && vscode.commands.executeCommand("quotasense.show"));
          }
        }
      }
      panel.post({ glance: last, note });  // the last good glance stays in the panel while the server is down
    } finally { busy = false; }
  };

  const timer = setInterval(() => { if (vscode.window.state.focused) tick(); }, POLL_MS);  // paused while unfocused
  ctx.subscriptions.push(item, { dispose: () => clearInterval(timer) },
    vscode.window.registerWebviewViewProvider(VIEW, panel),
    vscode.window.onDidChangeWindowState((s) => s.focused && tick()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => tick()),
    vscode.commands.registerCommand("quotasense.show", () => vscode.commands.executeCommand(VIEW + ".focus")),
    vscode.commands.registerCommand("quotasense.refresh", () => tick()),
    vscode.commands.registerCommand("quotasense.openApp", () => vscode.env.openExternal(vscode.Uri.parse(BASE + "/"))));
  tick();
}

function deactivate() {}

module.exports = { activate, deactivate };
