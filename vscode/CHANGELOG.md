# Changelog

## 0.1.0

- Status bar item `QS 5h 21% · 7d 72%`, coloured by the worst shown window, with the Now rows on hover.
- Side panel with the Now, Machines and Spend tabs, drawn by the app's own glance renderer, in the editor's light or dark theme.
- One warning per new quota alert, remembered so it shows once.
- Reads `glance.json` from the local app every 60 s (paused while the window is unfocused), else `quotasense glance --json`.
