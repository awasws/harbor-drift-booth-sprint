// Headless self-test for Booth Sprint: simulates full booth runs in Node.
// Player kart is steered by the same AI the rivals use (plus ring aiming),
// so scoring paths are exercised without a browser.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['track.js', 'kart.js', 'ai.js', 'booth.js']) {
  eval(readFileSync(join(root, f), 'utf8'));
}
const HD = globalThis.HD, BOOTH = globalThis.BOOTH;
const dt = 1 / 60;
let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures++;
}
function memStorage() {
  const m = new Map();
  return { get: k => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v), _m: m };
}
// Deterministic rng so the run is reproducible.
function seeded(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }

// Steer the player like a decent booth player: AI line + bias toward next ring.
function playerInput(g) {
  const p = g.karts[0];
  const ai = HD.aiInput(p, g.race, dt);
  let steer = ai.steer;
  const next = g.rings.filter(r => !r.hit)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (next && Math.hypot(next.x - p.x, next.y - p.y) < 700) {
    let diff = Math.atan2(next.y - p.y, next.x - p.x) - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = Math.max(-1, Math.min(1, steer * 0.4 + diff * 1.6));
  }
  return { steer, drift: ai.drift, any: true };
}

// --- 1. Full run: attract -> lights (220ms reaction) -> 75s -> results
{
  const storage = memStorage();
  const g = BOOTH.create({ storage, rng: seeded(42) });
  check('starts in attract', g.state === 'attract');
  for (let i = 0; i < 60 * 5; i++) BOOTH.step(g, {}, dt);
  check('attract demo drives itself', g.karts[0].progress > 500, 'player kart progress ' + Math.round(g.karts[0].progress));

  BOOTH.startRun(g);
  check('lights armed, score clean', g.state === 'lights' && g.score === 0 && g.ringsHit === 0);
  let launchedAt = null, steps = 0;
  while (g.state === 'lights' && steps++ < 60 * 10) {
    const launch = g.lightsT >= g.greenAt + 0.22 && !g.launched;
    BOOTH.step(g, { launch, any: launch }, dt);
    if (g.launched && launchedAt === null) launchedAt = g.lightsT;
  }
  check('reaction measured ~220ms', g.reactionMs >= 200 && g.reactionMs <= 260, 'reactionMs=' + g.reactionMs);
  check('start bonus awarded, no false start', g.score > 150 && !g.falseStart, 'score=' + g.score);
  check('entered racing', g.state === 'racing');

  let raceSteps = 0;
  while (g.state === 'racing' && raceSteps++ < 60 * 120) BOOTH.step(g, playerInput(g), dt);
  const raceSeconds = raceSteps * dt;
  check('run ends in results', g.state === 'results');
  check('75s timer accurate', Math.abs(g.runT - 75) < 0.05 && raceSeconds > 73 && raceSeconds < 76,
    'runT=' + g.runT.toFixed(3) + ' simulated=' + raceSeconds.toFixed(2) + 's');
  check('rings were hit', g.ringsHit >= 3, 'ringsHit=' + g.ringsHit);
  check('score in sane band', g.score >= 800 && g.score <= 6500,
    'score=' + g.score + ' overtakes=' + g.overtakes + ' bestCombo=' + g.bestCombo + ' grade=' + BOOTH.grade(g.score));
  check('no NaN in kart state', g.karts.every(k => Number.isFinite(k.x + k.y + k.speed + k.progress)));

  g.nameEntry = 'ACE';
  const res = BOOTH.confirmName(g, 1000);
  check('score saved to leaderboard', res && res.rank === 0 && BOOTH.loadBoard(storage).length === 1);
  BOOTH.confirmName(g, 1001);
  check('double-save blocked', BOOTH.loadBoard(storage).length === 1);

  BOOTH.toAttract(g);
  check('reset is clean', g.state === 'attract' && g.score === 0 && g.combo === 0 && g.ringsHit === 0 &&
    g.popups.length === 0 && g.particles.length === 0 && g.rings.every(r => !r.hit) &&
    g.karts.every(k => Math.abs(k.speed) < 0.001));
  check('board survives reset', g.board.length === 1 && g.board[0].name === 'ACE');
}

// --- 2. False start: hold penalty, no score wipe, still races
{
  const g = BOOTH.create({ storage: memStorage(), rng: seeded(7) });
  BOOTH.startRun(g);
  for (let i = 0; i < 60 * 1; i++) BOOTH.step(g, { launch: i === 30, any: i === 30 }, dt); // press during reds
  check('false start flagged', g.falseStart === true);
  let steps = 0;
  while (g.state === 'lights' && steps++ < 60 * 10) BOOTH.step(g, {}, dt);
  check('false start still launches after hold', g.state === 'racing' && g.reactionMs === null && g.score === 0);
}

// --- 3. Perfect start + no-launch auto-go
{
  const g = BOOTH.create({ storage: memStorage(), rng: seeded(9) });
  BOOTH.startRun(g);
  let steps = 0;
  while (g.state === 'lights' && steps++ < 60 * 10) {
    BOOTH.step(g, { launch: g.lightsT >= g.greenAt + 0.15, any: true }, dt);
  }
  check('perfect start boosts', g.reactionMs < 250 && g.karts[0].boost > 0, 'reactionMs=' + g.reactionMs);

  const g2 = BOOTH.create({ storage: memStorage(), rng: seeded(9) });
  BOOTH.startRun(g2);
  steps = 0;
  while (g2.state === 'lights' && steps++ < 60 * 10) BOOTH.step(g2, {}, dt);
  check('no launch auto-goes (booth never stalls)', g2.state === 'racing' && g2.reactionMs === 2000);
}

// --- 4. Leaderboard ordering, cap, name sanitising
{
  const storage = memStorage();
  for (let i = 0; i < 12; i++) BOOTH.saveScore(storage, { name: 'P' + i, score: 100 * i, reactionMs: 300, rings: 5, at: i });
  const board = BOOTH.loadBoard(storage);
  check('board capped at 10, sorted desc', board.length === 10 && board[0].score === 1100 && board[9].score === 200);
  const r = BOOTH.saveScore(storage, { name: 'a!b@c#d', score: 5000, reactionMs: null, rings: 9, at: 99 });
  check('name sanitised to 3 chars', r.board[0].name === 'ABC' && r.rank === 0);
}

// --- 5. Booth timeouts: idle racing + stale results return to attract
{
  const g = BOOTH.create({ storage: memStorage(), rng: seeded(3) });
  BOOTH.startRun(g);
  let steps = 0;
  while (g.state === 'lights' && steps++ < 60 * 10) BOOTH.step(g, { launch: g.lightsT >= g.greenAt + 0.3, any: true }, dt);
  steps = 0;
  while (g.state === 'racing' && steps++ < 60 * 40) BOOTH.step(g, { steer: 0, any: false }, dt);
  check('idle player resets to attract', g.state === 'attract', 'after ' + (steps * dt).toFixed(1) + 's idle');
}

// --- 6. Long attract soak: bounded particles/popups, no NaN (leak guard)
{
  const g = BOOTH.create({ storage: memStorage(), rng: seeded(5) });
  for (let i = 0; i < 60 * 600; i++) BOOTH.step(g, {}, dt); // 10 booth-minutes
  check('10min attract soak bounded', g.particles.length <= 240 && g.popups.length <= 8 &&
    g.karts.every(k => Number.isFinite(k.x + k.y + k.progress)),
    'particles=' + g.particles.length + ' state=' + g.state);
}


// --- 7. Polish pass (2026-12-24): next-grade hook, ring guide, countdown
{
  check('nextGrade from C', (() => { const n = BOOTH.nextGrade(1000); return n.grade === 'B' && n.need === 800; })());
  check('nextGrade from A', (() => { const n = BOOTH.nextGrade(4199); return n.grade === 'S' && n.need === 1; })());
  check('nextGrade null at S', BOOTH.nextGrade(4200) === null && BOOTH.grade(4200) === 'S');

  const g = BOOTH.create({ storage: memStorage(), rng: seeded(11) });
  BOOTH.startRun(g);
  let steps = 0;
  while (g.state === 'lights' && steps++ < 60 * 10) BOOTH.step(g, { launch: g.lightsT >= g.greenAt + 0.2, any: true }, dt);
  const nr = BOOTH.nextRing(g);
  check('nextRing points at an unhit ring ahead', !!nr && !nr.hit && nr.progFrac >= 0 && nr.progFrac < 1,
    nr ? 'ring ' + nr.i + ' progFrac=' + nr.progFrac.toFixed(3) : 'none');
  for (const r of g.rings) r.hit = true;
  check('nextRing null when lap cleared', BOOTH.nextRing(g) === null);

  // countdown: exactly one tick per whole second in the last five
  const g2 = BOOTH.create({ storage: memStorage(), rng: seeded(13) });
  BOOTH.startRun(g2);
  steps = 0;
  while (g2.state === 'lights' && steps++ < 60 * 10) BOOTH.step(g2, { launch: g2.lightsT >= g2.greenAt + 0.2, any: true }, dt);
  g2.events.length = 0; g2.runT = 69.5;
  steps = 0;
  while (g2.state === 'racing' && steps++ < 60 * 20) BOOTH.step(g2, playerInput(g2), dt);
  const ticks = g2.events.filter(e => e === 'tick').length;
  check('final countdown ticks 5..1 once each', g2.state === 'results' && ticks === 5, 'ticks=' + ticks);

  // shell wiring guards: name entry must precede R/M handling, music wired
  const shell = readFileSync(join(root, 'index.html'), 'utf8');
  check('name-entry keys handled before reset/mute',
    shell.indexOf("g.state === 'results' && !g.saved") < shell.indexOf("e.code === 'KeyR'") &&
    shell.indexOf("g.state === 'results' && !g.saved") < shell.indexOf("e.code === 'KeyM'"));
  check('music + engine wired in shell', shell.includes('HD.audio.music(') && shell.includes('HD.audio.engine('));
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : '\n' + failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
