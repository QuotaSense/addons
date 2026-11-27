# QuotaSense for Waybar and Omarchy

A Waybar module that shows your Claude quota from the QuotaSense app running on this machine.

- **Bar text**: `QS 5h 38% · 7d 61% · resets 19:20`, the same line as the Claude Code status line.
- **Colour**: green, amber or red by the worst live window (classes `ok`, `warn`, `bad`; `none` without a live reading). Grey with the class `stale` when the reading is over 15 minutes old.
- **Tooltip**: the two panel tabs one under the other, Now (the Quota card, a section per provider with a bar per window, then the Machines card: a bar of today's Ŧ, last seen, its providers' sign-in on one line) and Usage (today, 7 days, 30 days, a bar per day, and on Pro the Last 24 hours card). Alerts on top, the tip at the end (Pro). Amounts in $ are approx. list price, not money spent.
- **Click**: opens the QuotaSense dashboard (`quotasense open`).

The module runs `quotasense glance --waybar` every 60 s. That command reads the app's own snapshot on this machine, prints approx. 2 KB of JSON and exits. It writes nothing and calls no network service.

## Free and Pro

Free shows used %, the alerts for windows already at your alert threshold, and both tabs, Usage included. Pro adds the run-out time, the prediction (⠦, red at the limit) on each bar, forecast alerts, the hourly strip per machine and the tip. The module only shows what the app sends; it holds no licence logic.

## Install on Omarchy

1. Check that `quotasense glance --waybar` prints JSON in a terminal. QuotaSense must be installed on this machine (any of your machines).
2. Open `~/.config/waybar/config.jsonc` and add `"custom/quotasense"` to `"modules-right"`, for example before `"cpu"`.
3. Paste the `"custom/quotasense"` block from `module.jsonc` into the same file, next to the other module blocks.
4. Append `style.css` to `~/.config/waybar/style.css`.
5. Run `omarchy-restart-waybar` (or `killall -SIGUSR2 waybar` on other setups).

If the module stays empty, Waybar cannot find the `quotasense` command on its PATH. Use the full path in `exec` and `on-click`, for example `~/.local/bin/quotasense glance --waybar` (where `uv tool install` puts it).

Other Waybar setups (Hyprland, Sway, niri) use the same two snippets: the config file is `~/.config/waybar/config` or `config.jsonc`, the stylesheet `~/.config/waybar/style.css`.

Keep `"escape"` off: the tooltip is Pango markup (`<tt>` so the bars line up), already escaped by QuotaSense.

## Test

With QuotaSense installed, run `quotasense glance --waybar` in a terminal and check that it prints JSON with `text`, `tooltip` and `class` fields. Load the module in Waybar, check the bar and tooltip, and click it to open the QuotaSense dashboard.
