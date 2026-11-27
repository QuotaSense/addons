#!/usr/bin/env python3
"""QuotaSense side panel for Herdr (addons/herdr): the glance tabs, Now (the Quota and Machines cards), Usage, Projects, Trends and Tips, drawn by
`quotasense glance --text` (glance_text.py, the same rows as the Waybar tooltip and the Claude Code mod).
Keys: 1, n, 2 or m Now (2 and m were Machines, now on Now), 3, s or u Usage, 4 or p Projects, 5 or t Trends, 6 or i Tips, Tab next tab,
w the Projects window (24h, 7d, 30d: the app's Projects card switch), r refresh, q close. Refreshes every 60 s.
Read-only: it runs one quotasense command per refresh and writes nothing. --once [tab] prints one frame and exits."""
import json
import os
import select
import shutil
import signal
import subprocess
import sys

TABS = (("now", "Now"), ("spend", "Usage"), ("projects", "Projects"), ("trends", "Trends"), ("tips", "Tips"))
KEYS = {"1": 0, "n": 0, "2": 0, "m": 0, "3": 1, "s": 1, "u": 1, "4": 2, "p": 2, "5": 3, "t": 3, "6": 4, "i": 4}
WINS = ("24h", "7d", "30d")  # the Projects card's windows, w steps through them; 30d first shown, as the app
REFRESH_S = 60  # the snapshot changes at most every 5 minutes; faster gains nothing
QS = os.path.expanduser(os.environ.get("QUOTASENSE_BIN", "quotasense"))


def project():
    """The workspace folder from Herdr's plugin context, for the project line on Usage; None outside Herdr."""
    try:
        ctx = json.loads(os.environ.get("HERDR_PLUGIN_CONTEXT_JSON") or "{}")
    except ValueError:
        return None
    return ctx.get("workspace_cwd") or ctx.get("focused_pane_cwd") if isinstance(ctx, dict) else None


def rows(tab, width, color=True, win="30d"):
    """The tab's lines from the CLI, the shared tab switch on top (--header), Projects over win; a plain message when
    QuotaSense does not answer."""
    p = project()
    argv = [QS, "glance", "--text", TABS[tab][0], "--width", str(width), "--header"] + (["--color"] if color else []) + (["--project", p] if p else [])
    argv += ["--win", win] if TABS[tab][0] == "projects" and win != "30d" else []
    try:
        r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return ["QuotaSense is not running here.", "Install it, or set QUOTASENSE_BIN to its full path."]
    if r.returncode or not r.stdout.strip():
        return [(r.stderr.strip().splitlines() or ["No reading from QuotaSense yet."])[-1][:width]]
    return r.stdout.rstrip("\n").split("\n")


def key(tab, ch):
    """The tab after a key press; None closes the panel. Any other key refreshes the same tab."""
    if ch in ("q", "Q", "\x03"):
        return None
    if ch == "\t":
        return (tab + 1) % len(TABS)
    return KEYS.get(ch.lower(), tab)


def frame(tab, width, color=True, win="30d"):
    dim, off = ("\033[2m", "\033[0m") if color else ("", "")
    w = "w 24h/7d/30d · " if TABS[tab][0] == "projects" else ""
    return [*rows(tab, width, color, win), "",
            dim + f"1 Now · 3 Usage · 4 Projects · 5 Trends · 6 Tips · {w}r refresh · q close"[:width] + off]


def width():
    return max(shutil.get_terminal_size((49, 24)).columns - 1, 20)


def main(argv):
    if argv[:1] == ["--once"]:
        tab = next((i for i, (k, _) in enumerate(TABS) if argv[1:2] == [k]), 0)  # machines: Now
        print("\n".join(frame(tab, width(), color=sys.stdout.isatty())))
        return 0
    import termios
    import tty
    fd, state = sys.stdin.fileno(), {"tab": 0, "win": "30d"}

    def draw(*_):
        sys.stdout.write("\033[H\033[2J" + "\n".join(frame(state["tab"], width(), win=state["win"])))
        sys.stdout.flush()

    old = termios.tcgetattr(fd)
    tty.setcbreak(fd)
    signal.signal(signal.SIGWINCH, draw)
    sys.stdout.write("\033[?25l")
    try:
        while state["tab"] is not None:
            draw()
            if select.select([fd], [], [], REFRESH_S)[0]:
                ch = os.read(fd, 8).decode(errors="ignore")[:1]
                if ch in ("w", "W"):
                    state["win"] = WINS[(WINS.index(state["win"]) + 1) % len(WINS)]
                state["tab"] = key(state["tab"], ch)
    except KeyboardInterrupt:
        pass
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, old)
        sys.stdout.write("\033[?25h\033[0m\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
