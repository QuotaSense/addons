# QuotaSense for Claude Code

A Claude Code mod that keeps QuotaSense beside the chat.

- **Session** (top of Now, this mod only): the Claude Code session's model and effort, turns, context used of its window (a Braille meter and %), its Ŧ and ≈ $, its last turn, and on Pro the prompt cache's minutes left (1 h on a plan, 5 min on an API key, else the lifetime its last write named). Status top right: a ⠦⠆⠃⠋⠉⠙⠘⠰⠴⠤ spinner (10 frames a second) and busy while a turn runs, ◻ idle otherwise. The cache as the app's Top turns card, a glyph and the minutes left: 🔥 43m warm (clay), 🔥 3m cooling (5 min or less, amber), ❄ cold (blue, the meter empty). From the mod API (`$.session.usage`, `model`, `turns`, the turn hooks); nothing leaves the machine.
- **Pane**, docked beside the transcript in fullscreen: the app's tabs Now (the Quota and Machines cards), Usage (with Last 24 hours on Pro) and Projects (the 12 biggest by Ŧ over 24 hours, 7 days or 30 days, picked with the app's `│ 24h │ 7d │ 30d │` switch above the card (30 days first, the pick kept), two rows each: ▪ before this session's project, the name, machine tags in their colours and last active; then a bar, Ŧ and ≈ $) and Trends (the app's Weekly rhythm as a weekday by hour heat grid in dot heights ⡀ ⣀ ⣤ ⣶ ⣿, Activity, the app's time by category in Ŧ and %, and Shell commands with Ŧ and % of shell use) and Tips (Pro: one card a tip, its name as the title and △ / ▲ at the right, with the problem, the app's evidence lines, what it used in Ŧ and ≈ $, the step to take and the saving; only the tips this session fits: a cache tip once the cache is cooling or cold, a context tip from 70% context, a model tip on Opus, a quota tip on a plan, the reply and subagent habits always, set-up tips never; a tip whose title names another listed project is left out), the same rows and order as `quotasense glance --text --header`, a title row on top (`[Q] QuotaSenseᵖʳᵒ`, [Q] bold brand, QuotaSense bold, the app version such as `v796` at the right edge; narrow, the version goes first, then pro), the tab switch under it (`│ Now │ Usage │ Projects │ Trends │ Tips │`, short labels such as `Use`, `Prj`, `Tre` and `Tip` when the pane is narrow, the chosen tab filled brand yellow; click a tab to switch). Alerts on top, a card each titled "▲ Claude 7d limit" (border and title in the level colour, △ for warn; a limit forecast reads "Hits limit ≈ Mo 21:18" over "Reset ↻ Tu 10:00"). Free shows every tab, Usage, Projects and Trends included, with no forecast and no 24 h strip; its Tips tab shows the app's Pro line. Bars are whole Braille cells: ⠶ used, the forecast to the reset ⠶ in grey ending in ⠾ (Pro), ⠶ unused in the dark track tone (⠤ in plain text); red ⠶…⠾ when the forecast reaches the limit.
- **Band**, one line above the prompt outside fullscreen:
  - Pro: `5h 38% · hits limit ≈ 16:40 · today Ŧ 12M` (the reset time when the window resets first)
  - Free: `5h 38% · ↻ 19:20 · today Ŧ 12M`
- **Toasts**: one per new alert id, once each (the ids already shown are kept across sessions).
- `/quotasense` opens the pane on any screen. `/quotasense now`, `usage`, `projects`, `trends` or `tips` prints that tab as plain text in the transcript instead (up to 72 columns wide).

It reads the glance every 60 s from the local QuotaSense server, `GET http://127.0.0.1:8765/glance.json?project=<this folder>`, and falls back to `quotasense glance --json --project <this folder>` when the server is down. When neither answers it keeps the last reading, dimmed with its age. Display only: it calls no write API, stores nothing but the shown alert ids, and has no licence logic (Free and Pro come from the glance).

## Install

Not yet published. Once the public add-ons repository is live:

```
/plugin marketplace add QuotaSense/addons
/plugin install quotasense --marketplace QuotaSense/addons
```

QuotaSense itself must be installed and running on the same machine (the server at 127.0.0.1:8765, or the `quotasense` CLI on PATH).

## Develop

```
cd claude-mod                           # from the public add-ons repo root
claude --plugin-dir .                    # load it for one session
claude plugin validate .
claude plugin test .                     # the mod against the engine (tests/mod.test.tsx)
```

`hooks/glance.ts` is the renderer (a port of `quotasense/glance_text.py`), `hooks/register.tsx` the hooks, `types/index.d.ts` the glance v1 type and the mod's state. Claude Code mods are early access (2.1.289+) and their API can change; the mod stays a thin renderer over the glance so a change touches only `register.tsx`.
