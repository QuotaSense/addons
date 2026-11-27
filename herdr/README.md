# QuotaSense for Herdr

A Herdr plugin that opens a QuotaSense side panel next to your agents. It needs the QuotaSense app on the same machine (the `quotasense` command on PATH) and Herdr 0.9.5 or later on Linux or macOS.

The panel has the app's tabs, the same rows as every QuotaSense add-on, with a title row on top (`[Q] QuotaSenseᵖʳᵒ`, [Q] bold brand, QuotaSense bold, the app version such as `v796` at the right edge) and the shared tab switch under it (`│ Now │ Usage │ Projects │ Trends │ Tips │`; short labels such as `Use`, `Prj`, `Tre` and `Tip` when the panel is narrow):

- **Now**: the Quota card, a section per provider (Claude, Codex, Ollama, Antigravity) with a bar per window (5h, 7d): used % in Braille (⠶ on ⠤), the reset time (↻), and on Pro the run-out time and the prediction (⠦) to the projected %, red when it reaches the limit. Then the Machines card, two lines a PC: live (◼) or idle (◻), a bar of today's Ŧ, last seen, then its providers and their sign-in or state on one line (Claude to 30 Nov · Codex signed in), as the app's Machines card.
- **Usage**: today, 7 days and 30 days in Ŧ and ≈ $ (approx. list price), this workspace's project by name (cut with …) for 30 days, a bar for each of the last 7 days, and on Pro the Last 24 hours card (each machine's hourly Ŧ). Amounts in $ are approx. list price, not money spent.
- **Projects**: the app's 12 projects by 30 day Ŧ, biggest first, two rows each: ▪ before this workspace's project, the name, the machines that worked on it (short tags such as `PC Mac` in their Machines card colour, busiest first) and last active; then a bar on one scale, Ŧ and ≈ $. When narrow the name is cut, then the tags go; the bar gives way to 3 cells, then ≈ $ goes.
- **Trends**: the app's Weekly rhythm, a row per weekday, its 24 hours stretched over the panel width as Last 24 hours does, in its five heat levels as dot height (⡀ ⣀ ⣤ ⣶ ⣿), today's row in the brand yellow, its label bold; then Activity, what each agent turn was doing (Coding, Running, Exploring and more, from the tools it used) in Ŧ with its % of recorded turns (Unknown, tools not recorded, last with no %); then Shell commands, the commands Claude Code ran by the Ŧ of the reply that read each result (top 10 and Other), with a bar and the % of shell use. Both over 30 days.
- **Tips** (Pro): the app's tips from your use in the last 7 days, worst first, one card a tip: its name as the title (△ / ▲ at the right), the problem, the app's evidence lines, what it used in Ŧ and ≈ $, the step to take and the saving; a tip about another project is left out. Free shows the app's Pro line.

Alerts show on top of every tab, a card each titled "▲ Claude 7d limit" (border and title in the level colour, ▲ bad, △ warn); a limit forecast reads "Hits limit ≈ Mo 21:18" over "Reset ↻ Tu 10:00". Free shows every tab without forecasts, run-out times or tips. The plugin holds no licence logic.

Keys in the panel: `1`, `n`, `2` or `m` Now, `3`, `s` or `u` Usage, `4` or `p` Projects, `5` or `t` Trends, `6` or `i` Tips, Tab for the next tab, `w` for the Projects window (24h, 7d or 30d, as the app's Projects card), `r` to refresh, `q` to close. The panel refreshes every 60 s.

## How it reads data

Each refresh runs `quotasense glance --text <tab> --width <panel width> --color --project <workspace folder>`. That command builds the glance from the app's own snapshot on this machine and draws it with the shared text renderer (`quotasense/glance_text.py`). The panel writes nothing, calls no network service and reads only the workspace folder from Herdr's plugin context.

Herdr plugin v1 has terminal panes only, no native sidebar API. So the side panel is a plugin pane opened as a split on the right of the focused pane.

## Install

```
herdr plugin link /path/to/addons/herdr
herdr plugin action invoke quotasense.open      # opens the side panel
```

To bind a key, add this to Herdr's `config.toml` and run `herdr server reload-config`:

```toml
[[keys.command]]
key = "prefix+q"
type = "plugin_action"
command = "quotasense.open"
description = "QuotaSense side panel"
```

If the panel says "QuotaSense is not running here", Herdr cannot find the `quotasense` command. Start Herdr from a shell where `quotasense` works, or set `QUOTASENSE_BIN` to its full path (for example `~/.local/bin/quotasense`).

## Test

```
cd herdr                                         # from the public add-ons repo root
python3 -m unittest discover -s tests
```

The tests check the manifest against Herdr plugin v1, the keys, the command the panel runs, and the message when QuotaSense does not answer. Checked by hand on Herdr 0.9.5 in a separate Herdr home: `plugin link`, `plugin action invoke quotasense.open`, then each tab read back with `herdr pane read`.
