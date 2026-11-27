# QuotaSense for Orca

An Orca plugin that shows your Claude, Codex, Ollama and Antigravity quota from the QuotaSense app running on this machine. It needs the QuotaSense app on the same machine and Orca 1.4.248 or later (the first release with plugin status bar items).

- **Status bar**: the app's status line, for example `5h 8% · 7d 7% · resets Sun 02:30`. It turns amber or red when a window gets close to its limit, and stays neutral on old data. Hover for the alerts and today's Ŧ. Click it to refresh now.
- **Right sidebar panel** (QuotaSense, gauge icon): the same panel as the VS Code extension and the app's glance, drawn by the shared renderer (`quotasense/pwa/glance-web.js` and `glance.css`, copied in unchanged). Tabs Now, Usage, Projects, Trends and Tips, alert cards on top. It follows Orca's light or dark theme and its colours. The Projects card has the app's 24h, 7d and 30d switch. The panel keeps the tab and the window you chose.
- **Command**: QuotaSense: Refresh.

Free shows what the app sends on Free: used %, the alerts for windows already at your threshold, and every tab without forecasts or tips. The plugin holds no licence logic. Amounts in $ are approx. list price, not money spent.

## How it reads data

The plugin's worker (`src/worker.ts`) runs `quotasense glance --json` every 30 s. If that command is not on Orca's PATH (it also tries `~/.local/bin/quotasense`) or fails, it reads `http://127.0.0.1:8765/glance.json` from the local app instead (read-only GET, 5 s timeout). It sets the status bar item from the feed's `line` and posts the feed to the panel. If neither answers, the status bar says "QuotaSense not running" and the panel keeps the last reading with a note.

The panel runs in Orca's sandboxed frame. It loads only its own files, under a strict Content-Security-Policy, and gets its data from the worker through `window.orca`. The plugin asks for no capabilities, writes nothing, stores no secrets and sends nothing anywhere: no telemetry, no remote scripts.

## Install from this folder (local testing)

The public add-ons repo ships the shared renderer in `orca/panel/`. Use the `orca` folder from that repo as the plugin folder.

1. Load the folder as a development plugin, either:
   - Orca: Settings, Plugins, **Turn on plugins**, then **Development folders…** and add `orca`. Review and enable it. It loads as `local.quotasense`.
   - or from a terminal: `orca plugin dev load orca`. It runs code, so the first load stops with `approval_required` and prints the command to re-run with `--approve <fingerprint>`. `orca plugin dev watch orca` keeps it loaded and prints the panel's and worker's logs.
2. Open the QuotaSense panel from the right sidebar, or `orca plugin open local.quotasense --panel glance`. `orca plugin shot local.quotasense --width 320 --theme dark` saves a PNG of it.
3. `orca plugin dev unload orca` removes it.

When developing in the QuotaSense monorepo, run `npm run copy` from `addons/orca` after the shared renderer changes. In the public repo, the copy script uses the shipped renderer. Orca reloads the panel when its files change.

## Test

```
cd orca        # from the public add-ons repo root
npm test       # worker feed handling, status bar item and panel rendering
```

The public repo ships the sample glance in `test/glance-fixture.mjs`. Node 22.18 or later runs the TypeScript worker directly.

## Files

- `orca-plugin.json`: manifest format 2, `trusted-worker`, one panel, one command, one status bar item, no capabilities.
- `src/feed.ts`: reads and checks the glance, builds the status bar item. `src/worker.ts`: the 30 s loop.
- `panel/index.html`, `panel.js`, `panel.css`: the panel, mapping `--orca-*` theme variables onto the renderer's `--bg`, `--ink`, `--muted` and `--line`.

## Licence

MIT, see `LICENSE`.
