# Harbor Drift: Booth Sprint — project guidance for Junie

75-second event mini game for the Cloud9 x JetBrains hackathon (category 3,
Event Mini Game). Vanilla JS + Canvas2D, no build step, no dependencies,
runs offline from `index.html`.

## Layout
- `booth.js` — booth state machine (attract -> reaction lights -> sprint ->
  results/leaderboard -> clean reset), scoring, rendering. Pure logic in
  `BOOTH.step` so Node can simulate full runs headlessly.
- `track.js` / `kart.js` / `ai.js` / `audio.js` — reused Harbor Drift engine.
- `index.html` — browser shell only: keys/touch, fixed-step loop, sound events.
- `tools/selftest.mjs` — headless simulation tests. Run before and after
  any change: `node tools/selftest.mjs` (must stay all-pass).
- `tools/screenshot.mjs` + `tools/render.py` — real-render screenshots.
- `tools/record.mjs` + `tools/record.py` — demo video from real draw commands.

## Rules
- Scoring balance is calibrated against the headless expert simulation
  (~5,667, grade S at 4,200). Do not change points/grades without re-running
  the self-test and updating the calibration note in README.md.
- Booth invariants: clean reset between players, idle/results timeouts back
  to attract, hard caps on particles/popups, no NaN state over a 10-minute
  attract soak. The self-test covers all of these; keep it that way and add
  a check for any new mechanic.
- No network calls, no external assets, no analytics. Leaderboard is
  localStorage only.
- English UI text, big condensed type, flat colour, one signal-yellow
  accent. No gradients/glow/glass effects.
