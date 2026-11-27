# QuotaSense for VS Code, Cursor and Windsurf

Shows your Claude, Codex, Ollama and Antigravity quota from the QuotaSense app running on this machine.

- **Status bar**: `QS 5h 21% · 7d 72%` shows your Claude 5-hour and 7-day windows. It turns amber or red when a window gets close to its limit. Hover to see every window with its reset time, and your Ŧ today.
- **Side panel**: click the status bar item, or the QuotaSense icon in the activity bar. The panel has five tabs, and it reopens on the tab and Projects window you last used.
- **Alerts**: you get one warning message per new alert, for example "Claude 5h at 90%, reset 16:40", with an Open panel button. Each alert shows once. Active alerts also appear as cards at the top of every tab.

## The panel tabs

- **Now**: your quota for each provider (Claude, Codex, Ollama, Antigravity) with a bar per window, the used %, and the reset time. A window you have not used shows "not started". Below it, the Machines card shows each of your machines, live or idle, with its Ŧ today, its last seen time, and each provider's version, plan and sign-in.
- **Usage**: your Ŧ today, in 7 days and in 30 days, and your Ŧ in the current project over 30 days, each with its approx. list price in $. Below them, one bar per day for the past 7 days. With Pro, a Last 24 hours card shows each machine's use per hour and its busiest hour.
- **Projects**: your projects ranked by Ŧ, with a bar, the machines that worked on each one, and its last active time. The project you have open is marked. Switch the card between **24h**, **7d** and **30d** (30d is the default). If the app does not send 24h and 7d data, the card shows the 30 days only.
- **Trends**: your Weekly rhythm (a grid of weekday by hour for the past 30 days), then Activity and Shell commands, which rank where your Ŧ went over 30 days.
- **Tips**: with Pro, advice to improve your token use and reduce waste, based on your own usage. On Free, this tab tells you Pro shows tips.

Amounts in $ are approx. list price, not money spent. The panel follows your editor theme, light or dark.

## How it reads data

Every 60 s, while the editor window has focus, it reads `http://127.0.0.1:8765/glance.json?project=<folder>` from the QuotaSense app (approx. 2 KB). If the app is not running it tries `quotasense glance --json`, when the `quotasense` command is on your PATH. If neither answers the status bar says "QuotaSense not running" and the panel keeps the last reading.

The extension sends nothing anywhere else: no telemetry, no remote scripts, read-only. The panel gets its data from the extension, not from the network.

## Commands

- QuotaSense: Show Panel (opens the side panel; the status bar item runs it too)
- QuotaSense: Refresh (reads the app again now; also a button in the panel title)
- QuotaSense: Open QuotaSense App (opens http://127.0.0.1:8765/ in your browser; also a button in the panel title)

## Build

```
npm test                 # copies the glance renderer from quotasense/pwa, then node --test
npm run package          # .vsix (vsce, no dependencies)
```

`media/glance-web.js` and `media/glance.css` are copied from `quotasense/pwa/` by `scripts/copy-glance.js`; edit them there.
