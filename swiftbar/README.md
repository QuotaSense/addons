# QuotaSense for SwiftBar and xbar (macOS menu bar)

A menu bar plugin that shows the QuotaSense status line, for example `QS 5h 8% · 7d 7% · resets Sun 02:30`. Click it for the Now tab (alerts, the Quota card and the Machines card) in a monospace font, Open QuotaSense and Refresh. It refreshes every 30 s (the `30s` in the file name).

It runs `quotasense glance --json` and `quotasense glance --text now`. Both read the app's own snapshot on this Mac and write nothing. Amounts in $ are approx. list price, not money spent.

## Install

1. Check that `quotasense glance --text now` prints the panel in a terminal.
2. Copy `quotasense.30s.sh` into your SwiftBar (or xbar) plugin folder and make it executable: `chmod +x quotasense.30s.sh`.
3. Refresh SwiftBar. If the title says `QS –`, the menu bar app cannot find `quotasense`: set `QUOTASENSE_BIN` to its full path at the top of the script (for example `QUOTASENSE_BIN=$HOME/.local/bin/quotasense`).
