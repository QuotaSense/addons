"""addons/herdr: the manifest follows Herdr plugin v1, and panel.py draws the three tabs from `quotasense glance --text`.
python3 -m unittest discover -s addons/herdr/tests (from the repo root)."""
import json
import os
import re
import stat
import sys
import tempfile
import tomllib
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import panel  # noqa: E402


class Manifest(unittest.TestCase):
    def test_plugin_v1(self):
        m = tomllib.loads((HERE / "herdr-plugin.toml").read_text(encoding="utf-8"))
        for k in ("id", "name", "version", "min_herdr_version"):
            self.assertTrue(m[k], k)
        self.assertRegex(m["id"], r"^[A-Za-z0-9.:_-]+$")
        (pane,), (action,) = m["panes"], m["actions"]
        for x in (pane, action):
            self.assertRegex(x["id"], r"^[A-Za-z0-9:_-]+$")  # no dots in local ids
        self.assertEqual(pane["command"], ["python3", "panel.py"])
        self.assertTrue((HERE / "panel.py").exists())
        cmd = action["command"][-1]
        self.assertIn(f"--plugin {m['id']} --entrypoint {pane['id']} --placement split", cmd)


class Panel(unittest.TestCase):
    def fake_cli(self, body):
        d = tempfile.mkdtemp()
        self.addCleanup(lambda: [os.remove(os.path.join(d, f)) for f in os.listdir(d)] and os.rmdir(d))
        p = Path(d) / "quotasense"
        p.write_text(f"#!/bin/sh\n{body}\n")
        p.chmod(p.stat().st_mode | stat.S_IEXEC)
        return mock.patch.object(panel, "QS", str(p))

    def test_keys(self):
        self.assertEqual([panel.key(0, c) for c in "12nms3u\tr4p5t6i"], [0, 0, 0, 0, 1, 1, 1, 1, 0, 2, 2, 3, 3, 4, 4])  # 2 and m: Machines, now on Now
        self.assertEqual(panel.key(len(panel.TABS) - 1, "\t"), 0)
        self.assertIsNone(panel.key(1, "q"))
        self.assertEqual(panel.key(1, "\x1b"), 1)  # arrow keys start with Esc: never close

    def test_frame_runs_the_text_tab_and_marks_the_tab(self):
        ctx = json.dumps({"workspace_cwd": "/home/u/projects/Foo", "focused_pane_cwd": "/x"})
        with self.fake_cli('echo "$@"'), mock.patch.dict(os.environ, {"HERDR_PLUGIN_CONTEXT_JSON": ctx}):
            f = panel.frame(1, 40, color=False)
        self.assertEqual(f[0], "glance --text spend --width 40 --header --project /home/u/projects/Foo")  # the switch: glance_text
        self.assertTrue(f[-1].startswith("1 Now · 3 Usage"))
        self.assertLessEqual(len(f[-1]), 40)  # the rows' width is glance_text's (tests/test_glance.py)

    def test_projects_window(self):
        """w steps the Projects window: --win reaches the CLI on Projects only (30d is its default), the footer names the key."""
        with self.fake_cli('echo "$@"'), mock.patch.dict(os.environ, {"HERDR_PLUGIN_CONTEXT_JSON": "{}"}):
            self.assertEqual(panel.rows(2, 30, color=False, win="7d"), ["glance --text projects --width 30 --header --win 7d"])
            self.assertEqual(panel.rows(2, 30, color=False), ["glance --text projects --width 30 --header"])
            self.assertEqual(panel.rows(0, 30, color=False, win="24h"), ["glance --text now --width 30 --header"])
            self.assertIn("w 24h/7d/30d", panel.frame(2, 120, color=False, win="24h")[-1])
            self.assertNotIn("w 24h", panel.frame(0, 120, color=False)[-1])

    def test_no_context_no_project_and_colour(self):
        with self.fake_cli('echo "$@"'), mock.patch.dict(os.environ, {"HERDR_PLUGIN_CONTEXT_JSON": "not json"}):
            self.assertEqual(panel.rows(0, 30), ["glance --text now --width 30 --header --color"])

    def test_cli_missing_or_failing(self):
        with mock.patch.object(panel, "QS", "/nonexistent/quotasense"):
            self.assertIn("not running", panel.rows(0, 40)[0])
        with self.fake_cli('echo "glance: no snapshot (FileNotFoundError)" >&2; exit 1'):
            self.assertEqual(panel.rows(1, 40), ["glance: no snapshot (FileNotFoundError)"])

    def test_once(self):
        with self.fake_cli('echo "$2 $3"'), mock.patch("sys.stdout") as out:
            out.isatty.return_value = False
            self.assertEqual(panel.main(["--once", "machines"]), 0)
        printed = "".join(c.args[0] for c in out.write.call_args_list)
        self.assertTrue(re.match(r"--text now\n\n1 Now", printed), printed)  # machines: an older tab, now Now


if __name__ == "__main__":
    unittest.main()
