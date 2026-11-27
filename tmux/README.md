# QuotaSense in the tmux status line

Shows the QuotaSense status line, for example `QS 5h 8% · 7d 7% · resets Sun 02:30`, at the right of the tmux status bar. No plugin to install: tmux runs one command every 30 s.

The CLI has no one-line flag; the feed's `line` field is that line. Add this to `~/.tmux.conf`:

```tmux
set -g status-interval 30
set -g status-right-length 60
set -g status-right '#(quotasense glance --json | jq -r "\"QS \" + .line")'
```

Without `jq`:

```tmux
set -g status-right '#(quotasense glance --json | sed -n "s/.*\"line\":\"\\([^\"]*\\)\".*/QS \\1/p")'
```

Then `tmux source-file ~/.tmux.conf`. If the right side stays empty, tmux cannot find `quotasense`: use its full path (for example `~/.local/bin/quotasense`).

`quotasense glance` reads the app's own snapshot on this machine and writes nothing. Do not use `quotasense statusline` here: it reads a Claude Code status line payload on stdin and records it.

For the whole panel in a pane, `quotasense glance --text now --color` (or `--text spend`) prints the Now or Usage tab; `watch -c -n 60 quotasense glance --text now --color` keeps it current.
