# Harbor Drift: Booth Sprint

A 75-second booth mini game built for the Cloud9 x JetBrains hackathon
(Category 3: Event Mini Game). One player, one button to start, a full
run in about ninety seconds — designed for a conference booth queue.

![Attract mode](screenshots/01-attract.png)

## How to play

Open `index.html` in any browser. No build step, no dependencies, works
offline.

1. **Attract mode** — AI karts demo the harbor circuit with the local
   leaderboard on screen. Press **Enter** (or tap) to race.
2. **Reaction start** — three red lights, a random hold, then lights out.
   Hit **Space** the instant they go out: under 250 ms earns a
   perfect-start boost; jumping the lights costs a 0.5 s hold.
3. **75-second sprint** — auto-throttle; you only steer (**←/→** or
   **A/D**) and drift (**Space**). Thread the 9 yellow aim rings
   (3 sweep side to side), overtake rivals, and chain actions into a
   combo multiplier (capped at x2). Rings re-arm each lap at decaying
   value, so clean lines beat ring farming.
4. **Results** — score, grade (S/A/B/C), reaction time, rings and
   overtakes. Type 3 letters + **Enter** to save to the local top-10
   leaderboard (localStorage). **Enter** races again instantly.

Booth keys: **R** resets to attract from any state, **M** mutes.
Touch: tap to start/launch, hold the left/right half to steer.
Walk-away safety: 25 s without input mid-run (30 s on results) returns
to attract mode automatically, so the booth never stalls on an
abandoned run.

![Racing](screenshots/02-racing-rings.png)
![Results](screenshots/03-results.png)

## Scoring

Start bonus ≤300 · rings 150 (moving 210, centre +60), decaying per lap ·
overtake 80 with per-rival cooldown · combo multiplier 1 + 0.12 per
chain step, capped at x2, 4 s window. Grades calibrated against an
expert AI simulation ceiling of 5,667 points (S ≥ 4,200 / A ≥ 3,000 /
B ≥ 1,800).

## Built with JetBrains tools

- **WebStorm 2026.3.2** (official JetBrains download, SHA-256 verified)
  was used on this codebase: a format dry-run over the 6 game files and
  a full headless code inspection (`inspect.sh`) over 15 project files,
  producing 11 XML inspection reports (172 findings: duplicated code,
  unresolved references, unused symbols) with exit code 0. Findings were
  reviewed during the polish pass.
- **Junie CLI 26.12.2** (official installer, SHA-256 verified) was
  installed and run in the project; `.junie/AGENTS.md` carries the
  project guidance for Junie. Agent tasks were blocked by the sandbox
  egress authentication path, so Junie is supporting evidence, not the
  primary claim.
- Licences: All Products Pack + AI Ultimate promo licences from the
  hackathon, redeemed on the participant JetBrains account.

## Project layout

- `index.html` — browser shell (keys/touch, fixed-step loop)
- `booth.js` — booth state machine, scoring, leaderboard, rendering
- `track.js` / `kart.js` / `ai.js` / `audio.js` — harbor kart engine
  (reused from the earlier Harbor Drift project; booth mode is new)
- `tools/selftest.mjs` — headless simulation tests
- `screenshots/` — attract / racing / results / start-lights frames
- `.junie/AGENTS.md` — Junie project guidance

## Tests

```
node tools/selftest.mjs
```

31/31 checks: full booth loop, reaction timing, 75 s timer accuracy,
expert-simulation ceiling, leaderboard rules, idle timeouts, and a
10-minute attract-mode soak (leak guard).

## Licence

MIT — see `LICENSE`.
