# QuotaSense for Cursor agents

A Cursor plugin with one skill and two hooks. It needs the QuotaSense app on the same machine (the `quotasense` command on PATH).

- **Skill `quotasense-glance`**: before big work the agent runs `quotasense glance --json` and `quotasense glance --text now`, shows the quota rows, and acts on the level. `ok`: it starts. `warn`: it names the window, for example "Claude 5h 78%, hits limit approx. 16:40", and asks first. `bad` or an alert: it stops, quotes the alert and asks whether to wait for the reset, use a cheaper model or continue.
- **Hooks**: `sessionStart` runs `quotasense log --hook cursor-start` and `sessionEnd` runs `quotasense log --hook cursor-stop`. Each writes one line ("Cursor agent started", "Cursor agent stopped") to the Log card in the QuotaSense Insights tab. The line holds the time and the event only. QuotaSense never reads the hook's input, so no prompt text, file path or email reaches it. The Log card is opt-in: set `"agent_log": true` in config.json, else the hooks do nothing.

Free and Pro: the skill only quotes what QuotaSense prints. Free has no run-out times or forecast alerts, so the skill acts on used % and the alerts for windows already at your alert threshold. The plugin holds no licence logic.

## Layout

```
.cursor-plugin/plugin.json          manifest
skills/quotasense-glance/SKILL.md   the skill
hooks/hooks.json                    sessionStart, sessionEnd
```

This follows Cursor's plugin format (cursor.com/docs/plugins, cursor.com/docs/reference/plugins, cursor.com/docs/agent/hooks, cursor.com/docs/skills), checked 2026-11-21.

## Install

- **Local test**: copy or link this folder to `~/.cursor/plugins/local/quotasense`, then run Developer: Reload Window in Cursor.
- **Without the plugin system**: copy `skills/quotasense-glance` to `.cursor/skills/` in a project (or `~/.cursor/skills/`), and merge `hooks/hooks.json` into `.cursor/hooks.json` (or `~/.cursor/hooks.json`).

If the hooks do nothing, Cursor cannot find `quotasense` on its PATH (Cursor started from the desktop often lacks `~/.local/bin`). Use the full path in `hooks.json`, for example `~/.local/bin/quotasense log --hook cursor-start`.

## Test

With QuotaSense installed, run `quotasense glance --json` and `quotasense glance --text now` in a terminal. Load the plugin in Cursor and ask an agent to check the quota with the skill. With `agent_log` enabled, start and end an agent session and check the Log card for the two hook events.
