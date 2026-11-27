---
name: quotasense-glance
description: Check the Claude, Codex, Ollama and Antigravity quota with QuotaSense before big work (a refactor, a long agent run, a change across many files). Pause and warn the user when a quota window is close to its limit.
---

# QuotaSense quota check

Run this check before big work, and again when a long task is half done.

## Steps

1. Run `quotasense glance --json`. Read four fields: `level`, `stale`, `alerts` and `tier`. Do not paste the JSON to the user.
2. Run `quotasense glance --text now --width 60`. Show the output to the user in a code block.
3. Act on `level`:
   - `ok` or `none`: start the work. Say one line, for example "Claude 5h 38%, resets 19:20".
   - `warn`: name the window and its used %, and when it hits its limit if the rows show that, for example "Claude 5h 78%, hits limit approx. 16:40". Ask the user before you start the big work.
   - `bad`, or `alerts` is not empty: stop. Quote each alert text exactly. Ask the user to choose: wait for the reset, use a cheaper model, or continue anyway.
4. When `stale` is true, say that the reading is old and give the age from the first output line ("Updated 20 min ago").

## Rules

- Never compute a forecast or a run-out time yourself. Only quote what QuotaSense prints. Free has no forecasts.
- Amounts in $ are approx. list price, not money spent. Write "approx.", never "about".
- If the `quotasense` command is not found, say "QuotaSense is not installed on this machine" once and continue the work.
