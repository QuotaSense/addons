# QuotaSense add-ons

QuotaSense tracks your Claude, Codex, Ollama and Antigravity quota and token use on your machines. These add-ons show that data inside the tools you already use: your editor, your terminal, your menu bar and your agents.

Each add-on needs QuotaSense installed and running on the same machine. The API below is the local QuotaSense API at `http://127.0.0.1:8765/glance.json`. These add-ons send no data to remote services.

| Add-on | What it reads | What it writes |
|---|---|---|
| Claude mod | The API or `quotasense glance --json`, the current folder, and Claude Code session usage, model and turn events. | Keeps the glance, session values and tab choices in mod state. Stores shown alert ids across sessions. |
| Cursor | The skill reads `quotasense glance --json` and `quotasense glance --text now`. The hooks do not read their input. | With `agent_log` enabled, the hooks run `quotasense log` to append fixed session start and stop events to the local QuotaSense database. |
| Herdr | `quotasense glance --text` and the workspace folder from Herdr's plugin context. | Displays the panel. Saves no data. |
| Orca | `quotasense glance --json`, or the API if the CLI fails, and saved panel choices. | Saves the selected tab and Projects window in the panel's local storage. |
| SwiftBar | `quotasense glance --json` and `quotasense glance --text now`. | Prints the menu. Saves no data. |
| tmux | `quotasense glance --json`, or `quotasense glance --text` for a full panel. | Prints the status line or panel. Saves no data. |
| VS Code | The API or `quotasense glance --json`, the workspace folder, editor theme and saved preferences. | Stores shown alert ids in extension state and the selected tab and Projects window in webview state. |
| Waybar | `quotasense glance --waybar`. | Prints the module's JSON. Saves no data. |

Get QuotaSense at [quotasense.com](https://quotasense.com).

## The add-ons

| Folder | Works with | What it shows |
|---|---|---|
| [`claude-mod`](claude-mod/) | Claude Code | A docked pane, a one-line band above the prompt and alert toasts, with this session's model, context and cache. |
| [`cursor`](cursor/) | Cursor agents | A skill that checks your quota before big work, and hooks that log when an agent session starts and stops. |
| [`herdr`](herdr/) | Herdr | A side panel next to your agents with the Now, Usage, Projects, Trends and Tips tabs. |
| [`orca`](orca/) | Orca | A status bar item with your quota and a right sidebar panel with the QuotaSense tabs. |
| [`swiftbar`](swiftbar/) | SwiftBar and xbar (macOS) | Your quota in the menu bar, with the Now tab in its menu. |
| [`tmux`](tmux/) | tmux | Your quota at the right of the tmux status bar. |
| [`vscode`](vscode/) | VS Code, Cursor and Windsurf | A status bar item, a side panel with five tabs and a warning for each new alert. |
| [`waybar`](waybar/) | Waybar and Omarchy | Your quota in the bar, coloured by level, with the Now and Usage tabs in its tooltip. |

Each folder has a README with its install steps.

## Free and Pro

The add-ons show what QuotaSense sends and hold no licence logic. Pro adds the forecasts, the hit limit times, the Last 24 hours card and the tips. Amounts in $ are approx. list price, not money spent.

## Licence

MIT, see [LICENSE](LICENSE).
