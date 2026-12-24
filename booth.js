// Harbor Drift: Booth Sprint — 75-second event mini game (Cloud9 category 3).
// Reuses the Harbor Drift track/kart/AI modules (track.js, kart.js, ai.js).
// Booth loop: attract demo -> reaction start lights -> sprint + aim rings
// -> results + local leaderboard -> clean reset back to attract.
// Pure logic lives in BOOTH.step so Node can simulate a full run headlessly;
// the browser shell (index.html) only maps keys and drives requestAnimationFrame.
'use strict';
const BOOTH = window.BOOTH = window.BOOTH || {};

BOOTH.RUN_SECONDS = 75;
BOOTH.RING_COUNT = 9;
BOOTH.SCORE_VERSION = 1;
// Score budget (design review): start ~10%, rings ~55%, overtakes bounded.
BOOTH.POINTS = { startMax: 300, ring: 150, ringMoving: 210, ringCentre: 60, overtake: 80 };
BOOTH.BOARD_KEY = 'booth-sprint-board-v1';

BOOTH.GRADE_STEPS = [[4200, 'S'], [3000, 'A'], [1800, 'B']];
BOOTH.grade = function (score) {
  // Calibrated against the headless expert simulation (~5,700 ceiling);
  // a first-time booth player landing half the rings scores ~2,500-3,500.
  for (const [at, g] of BOOTH.GRADE_STEPS) if (score >= at) return g;
  return 'C';
};
// Next grade up, for the results-screen "one more run" hook. Null at S.
BOOTH.nextGrade = function (score) {
  const steps = BOOTH.GRADE_STEPS.slice().reverse(); // B, A, S
  for (const [at, g] of steps) if (score < at) return { grade: g, need: at - score };
  return null;
};

// --- leaderboard (storage adapter: {get(k), set(k,v)}; localStorage in browser)
BOOTH.loadBoard = function (storage) {
  try {
    const raw = storage && storage.get(BOOTH.BOARD_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(e => e && typeof e.score === 'number') : [];
  } catch (e) { return []; }
};
BOOTH.saveScore = function (storage, entry) {
  const board = BOOTH.loadBoard(storage);
  const clean = {
    name: String(entry.name || 'ACE').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ACE',
    score: Math.round(entry.score), reactionMs: entry.reactionMs == null ? null : Math.round(entry.reactionMs),
    rings: entry.rings | 0, grade: BOOTH.grade(entry.score), v: BOOTH.SCORE_VERSION,
    at: entry.at || 0
  };
  board.push(clean);
  // ties keep the earlier run first (stable for booth boards)
  board.sort((a, b) => b.score - a.score || (a.at || 0) - (b.at || 0));
  const top = board.slice(0, 10);
  try { if (storage) storage.set(BOOTH.BOARD_KEY, JSON.stringify(top)); } catch (e) { /* offline booth: ignore */ }
  return { board: top, rank: top.indexOf(clean) };
};

// --- run setup
function makeRings() {
  // 9 gates around the lap, alternating lateral offset so the racing line
  // alone does not collect them; 3 of them sweep side to side (aim test).
  const fracs = [0.16, 0.26, 0.36, 0.46, 0.56, 0.66, 0.76, 0.86, 0.96];
  const offs = [-58, 52, 0, -64, 58, 0, -52, 64, 0];
  return fracs.map((f, i) => {
    const idx = Math.floor(f * HD.CENTRE.length) % HD.CENTRE.length;
    const p = HD.CENTRE[idx];
    return {
      i, idx, baseOff: offs[i], moving: i % 3 === 2, phase: i * 1.37,
      // position around the lap measured from the start line (progress space)
      progFrac: (((p.s - HD.START.s) / HD.TRACK_LENGTH) % 1 + 1) % 1,
      x: p.x + p.nx * offs[i], y: p.y + p.ny * offs[i],
      nx: p.nx, ny: p.ny, cx: p.x, cy: p.y, r: 46, hit: false, hitT: 0
    };
  });
}

BOOTH.create = function (opts) {
  opts = opts || {};
  HD.setTrack(0); // Sunset Quay: brightest, reads best across a booth aisle
  const g = {
    state: 'attract', time: 0, stateT: 0,
    rng: opts.rng || Math.random,
    storage: opts.storage || null,
    karts: [], race: null, rings: makeRings(),
    cam: { x: HD.START.x, y: HD.START.y },
    score: 0, combo: 0, comboT: 0, bestCombo: 0,
    ringsHit: 0, overtakes: 0, reactionMs: null, falseStart: false,
    lightsT: 0, greenAt: 0, launched: false, holdUntil: 0,
    runT: 0, idleT: 0, popups: [], particles: [], banner: '', bannerT: 0,
    nameEntry: '', saved: false, savedRank: -1, lastTick: null, board: BOOTH.loadBoard(opts.storage),
    prevAhead: {}, passCd: {}, attractResetT: 0, muted: false, events: []
  };
  BOOTH.resetGrid(g);
  return g;
};

BOOTH.resetGrid = function (g) {
  // Player starts mid-pack (slot 4 of 6) so overtakes are on the table.
  const slots = [4, 0, 1, 2, 3, 5];
  g.karts = Array.from({ length: 6 }, (_, i) => HD.makeKart(i, slots[i]));
  g._ringLap = 0;
  g.race = {
    karts: g.karts, standings: g.karts.slice(), laps: 99, time: 0, cc: 1,
    coins: [], oils: [], rockets: [], bombs: [], bolts: [],
    particles: g.particles, banner: '', bannerT: 0, shake: 0, addCombo: null
  };
  g.rings = makeRings();
  g.cam.x = g.karts[0].x; g.cam.y = g.karts[0].y;
};

// The next unhit ring ahead of the player in lap order (for the guide
// chevron). Null when every ring this lap is already collected.
BOOTH.nextRing = function (g) {
  const lapFrac = (((g.karts[0].progress / HD.TRACK_LENGTH) % 1) + 1) % 1;
  let best = null, bestAhead = Infinity;
  for (const r of g.rings) {
    if (r.hit) continue;
    const ahead = ((r.progFrac - lapFrac) % 1 + 1) % 1;
    if (ahead < bestAhead) { bestAhead = ahead; best = r; }
  }
  return best;
};

// Full clean reset: no score/combo/ring/popup residue between booth players.
BOOTH.toAttract = function (g) {
  g.state = 'attract'; g.stateT = 0; g.attractResetT = 0;
  g.score = 0; g.combo = 0; g.comboT = 0; g.bestCombo = 0;
  g.ringsHit = 0; g.overtakes = 0; g.reactionMs = null; g.falseStart = false;
  g.launched = false; g.runT = 0; g.idleT = 0;
  g.popups.length = 0; g.particles.length = 0; g.banner = ''; g.bannerT = 0;
  g.nameEntry = ''; g.saved = false; g.savedRank = -1; g.lastTick = null;
  g.prevAhead = {}; g.passCd = {};
  g.board = BOOTH.loadBoard(g.storage);
  BOOTH.resetGrid(g);
};

BOOTH.startRun = function (g) {
  BOOTH.toAttract(g); // guarantee a clean slate, then arm the lights
  g.state = 'lights'; g.stateT = 0; g.lightsT = 0;
  // three reds at 0.6s steps, then a random hold so it cannot be counted
  g.greenAt = 1.8 + 0.4 + g.rng() * 1.1;
  g.events.push('lights');
};

function addScore(g, base, label, x, y) {
  g.combo = g.comboT > 0 ? Math.min(g.combo + 1, 9) : 1;
  g.comboT = 4; g.bestCombo = Math.max(g.bestCombo, g.combo);
  const mult = Math.min(2, 1 + 0.12 * (g.combo - 1)); // capped: no snowball
  const pts = Math.round(base * mult);
  g.score += pts;
  g.popups.push({ text: '+' + pts + ' ' + label, x, y, life: 1.4 });
  if (g.popups.length > 8) g.popups.shift();
  return pts;
}

function stepKarts(g, playerInput, dt) {
  const race = g.race;
  race.time += dt;
  for (const k of g.karts) {
    let input;
    if (k.isPlayer && playerInput) input = playerInput;
    else {
      input = HD.aiInput(k, race, dt);
      const base = k.skill; k.skill = base * (input.pace || 1);
      HD.stepKart(k, input, dt, race);
      k.skill = base;
      continue;
    }
    HD.stepKart(k, input, dt, race);
  }
  // gentle kart separation (same as the main game)
  for (let i = 0; i < g.karts.length; i++) for (let j = i + 1; j < g.karts.length; j++) {
    const a = g.karts[i], b = g.karts[j], dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 46) {
      const p = (46 - d) / 2;
      a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p;
    }
  }
  race.standings = g.karts.slice().sort((a, b) => b.progress - a.progress);
  // particles are cosmetic and hard-capped: booth runs for hours
  for (let i = g.particles.length - 1; i >= 0; i--) {
    const p = g.particles[i];
    p.life -= dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
    if (p.life <= 0) g.particles.splice(i, 1);
  }
  if (g.particles.length > 240) g.particles.splice(0, g.particles.length - 240);
  for (let i = g.popups.length - 1; i >= 0; i--) {
    g.popups[i].life -= dt; g.popups[i].y -= 34 * dt;
    if (g.popups[i].life <= 0) g.popups.splice(i, 1);
  }
  if (g.bannerT > 0) g.bannerT -= dt;
  if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
}

function updateRings(g, dt) {
  const player = g.karts[0];
  for (const r of g.rings) {
    if (r.moving) {
      const off = r.baseOff + Math.sin(g.time * 0.9 + r.phase) * 62;
      r.x = r.cx + r.nx * off; r.y = r.cy + r.ny * off;
    }
    if (r.hitT > 0) r.hitT -= dt;
    if (g.state !== 'racing' || r.hit) continue;
    const d = Math.hypot(player.x - r.x, player.y - r.y);
    if (d < r.r) {
      r.hit = true; r.hitT = 0.8; g.ringsHit++;
      const centre = d < 20;
      // Ring value decays per lap (1 / 0.5 / 0.25 ...) so lap-4 farming
      // cannot swamp the reaction start and overtakes.
      const lapFactor = Math.pow(0.5, g._ringLap || 0);
      addScore(g, Math.round(((r.moving ? BOOTH.POINTS.ringMoving : BOOTH.POINTS.ring) + (centre ? BOOTH.POINTS.ringCentre : 0)) * lapFactor),
        centre ? 'CENTRE RING' : 'RING', r.x, r.y - 56);
      g.events.push('ring');
      for (let i = 0; i < 12; i++) g.particles.push({
        x: r.x, y: r.y, vx: (g.rng() - 0.5) * 260, vy: (g.rng() - 0.5) * 260,
        life: 0.55, max: 0.55, r: 4, color: '#f7d154'
      });
    }
  }
  // rings re-arm each new lap so a fast player still has targets at 60s
  const lap = Math.floor(Math.max(0, player.progress) / HD.TRACK_LENGTH);
  if (lap > (g._ringLap || 0)) {
    g._ringLap = lap;
    for (const r of g.rings) r.hit = false;
    if (g.state === 'racing') { g.banner = 'RINGS RE-ARMED'; g.bannerT = 1.2; }
  }
}

function updateOvertakes(g, dt) {
  if (g.state !== 'racing') return;
  const player = g.karts[0];
  for (const k of g.karts.slice(1)) {
    g.passCd[k.id] = Math.max(0, (g.passCd[k.id] || 0) - dt);
    const ahead = player.progress > k.progress;
    const was = g.prevAhead[k.id];
    if (was === false && ahead && g.passCd[k.id] === 0 && Math.abs(player.progress - k.progress) < 900) {
      g.overtakes++; g.passCd[k.id] = 0.7; // per-pair cooldown: no band farming
      addScore(g, BOOTH.POINTS.overtake, 'OVERTAKE', player.x, player.y - 64);
      g.events.push('overtake');
    }
    g.prevAhead[k.id] = ahead;
  }
}

// input: {steer:-1..1, drift:bool, launch:bool(edge), any:bool(edge or held steer)}
BOOTH.step = function (g, input, dt) {
  input = input || {};
  g.time += dt; g.stateT += dt;
  const player = g.karts[0];

  if (g.state === 'attract') {
    stepKarts(g, null, dt); // every kart AI-driven, player kart included
    updateRings(g, dt);
    const lead = g.race.standings[0];
    g.cam.x += (lead.x - g.cam.x) * Math.min(1, dt * 2.2);
    g.cam.y += (lead.y - g.cam.y) * Math.min(1, dt * 2.2);
    g.attractResetT += dt;
    if (g.attractResetT > 50) { BOOTH.resetGrid(g); g.attractResetT = 0; } // re-grid the demo
    if (input.any) BOOTH.startRun(g);
    return g;
  }

  if (g.state === 'lights') {
    g.lightsT += dt;
    const green = g.lightsT >= g.greenAt;
    if (input.launch && !green && !g.falseStart) {
      g.falseStart = true; g.holdUntil = g.greenAt + 0.5; // small time hold, no score wipe
      g.banner = 'FALSE START — HOLD!'; g.bannerT = 1.4; g.events.push('falseStart');
    }
    if (green && !g.launched) {
      const sinceGreen = g.lightsT - g.greenAt;
      if (g.falseStart) {
        if (g.lightsT >= g.holdUntil) { g.launched = true; g.reactionMs = null; g.events.push('launch'); }
      } else if (input.launch) {
        g.launched = true; g.reactionMs = Math.round(sinceGreen * 1000);
        const bonus = Math.max(0, Math.round(BOOTH.POINTS.startMax - 0.55 * Math.max(0, g.reactionMs - 200)));
        g.score += bonus;
        g.banner = g.reactionMs < 250 ? 'PERFECT START +' + bonus : 'REACTION ' + g.reactionMs + 'ms +' + bonus;
        g.bannerT = 1.6;
        if (g.reactionMs < 250) player.boost = Math.max(player.boost, 1.1);
        g.events.push('launch');
      } else if (sinceGreen > 2) { // never launched: auto-go so the booth never stalls
        g.launched = true; g.reactionMs = 2000; g.banner = 'GO!'; g.bannerT = 1; g.events.push('launch');
      }
    }
    // rivals launch shortly after green; player kart waits for the launch
    const aiGo = green && g.lightsT >= g.greenAt + 0.25;
    stepKarts(g, { throttle: 0, steer: 0, drift: false }, dt);
    if (!aiGo) for (const k of g.karts.slice(1)) { k.vx = 0; k.vy = 0; k.speed = 0; }
    g.cam.x += (player.x - g.cam.x) * Math.min(1, dt * 3);
    g.cam.y += (player.y - g.cam.y) * Math.min(1, dt * 3);
    if (g.launched) { g.state = 'racing'; g.stateT = 0; g.runT = Math.max(0, g.lightsT - g.greenAt); }
    return g;
  }

  if (g.state === 'racing') {
    g.runT += dt;
    // auto-throttle: booth players only steer (+ space to drift)
    stepKarts(g, { throttle: 1, steer: input.steer || 0, drift: !!input.drift }, dt);
    updateRings(g, dt);
    updateOvertakes(g, dt);
    g.cam.x += (player.x + Math.cos(player.angle) * 70 - g.cam.x) * Math.min(1, dt * 3.2);
    g.cam.y += (player.y + Math.sin(player.angle) * 70 - g.cam.y) * Math.min(1, dt * 3.2);
    g.idleT = (input.any || Math.abs(input.steer || 0) > 0) ? 0 : g.idleT + dt;
    if (g.idleT > 25) { BOOTH.toAttract(g); return g; } // walked away: reset for next player
    // final-seconds countdown: one tick event per whole second, big banner
    const left = Math.ceil(BOOTH.RUN_SECONDS - g.runT);
    if (left <= 5 && left >= 1 && left !== g.lastTick) {
      g.lastTick = left; g.banner = String(left); g.bannerT = 0.85; g.events.push('tick');
    }
    if (g.runT >= BOOTH.RUN_SECONDS) {
      g.state = 'results'; g.stateT = 0; g.events.push('finish');
    }
    return g;
  }

  if (g.state === 'results') {
    stepKarts(g, null, dt); // background keeps rolling behind the score panel
    updateRings(g, dt);
    const lead = g.race.standings[0];
    g.cam.x += (lead.x - g.cam.x) * Math.min(1, dt * 2);
    g.cam.y += (lead.y - g.cam.y) * Math.min(1, dt * 2);
    if (g.stateT > 30) BOOTH.toAttract(g); // booth timeout
    return g;
  }
  return g;
};

// Called by the shell when the player confirms their 3-letter name.
BOOTH.confirmName = function (g, at) {
  if (g.state !== 'results' || g.saved) return null;
  const res = BOOTH.saveScore(g.storage, {
    name: g.nameEntry || 'ACE', score: g.score, reactionMs: g.reactionMs,
    rings: g.ringsHit, at: at || 0
  });
  g.saved = true; g.savedRank = res.rank; g.board = res.board;
  g.events.push('saved');
  return res;
};

// --- rendering. Design: sunset-harbour flat colour, one signal-yellow accent,
// big condensed type, solid panels. No gradients, no glow, no glass cards.
const INK = '#14202b', PAPER = '#f4ead8', SIGNAL = '#f7d154', RED = '#d64541', GREEN = '#3f9e6e';
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,28,38,0.88)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = SIGNAL; ctx.fillRect(x, y, w, 5);
}
function text(ctx, s, x, y, size, color, align) {
  ctx.font = '900 ' + size + 'px "Arial Black", Arial, sans-serif';
  ctx.textAlign = align || 'center'; ctx.fillStyle = color || PAPER;
  ctx.fillText(s, x, y);
}

BOOTH.draw = function (ctx, g, W, H) {
  const player = g.karts[0];
  const zoom = 1.0 - Math.min(0.12, Math.abs(player.speed) / 5200);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = HD.PALETTE.water; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-g.cam.x, -g.cam.y);
  HD.drawWorld(ctx, g.cam, { w: W / zoom, h: H / zoom }, g.time);
  // aim rings: signal-yellow hoops, moving ones carry a red core dot
  for (const r of g.rings) {
    if (r.hit && r.hitT <= 0) continue;
    ctx.globalAlpha = r.hit ? Math.max(0, r.hitT) : 1;
    ctx.strokeStyle = SIGNAL; ctx.lineWidth = 9;
    // collected rings burst outward as they fade, so a hit reads at a glance
    const burst = r.hit ? (0.8 - Math.max(0, r.hitT)) * 55 : Math.sin(g.time * 3 + r.i) * 3;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r + burst, 0, 7); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r - 8, 0, 7); ctx.stroke();
    if (r.moving) { ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(r.x, r.y, 9, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / (p.max || 1));
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const k of g.karts.slice(1)) HD.drawKart(ctx, k, g.time);
  HD.drawKart(ctx, player, g.time);
  // player marker: one clear triangle, readable from the aisle
  if (g.state === 'racing' || g.state === 'lights') {
    ctx.fillStyle = SIGNAL;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 52); ctx.lineTo(player.x - 13, player.y - 76); ctx.lineTo(player.x + 13, player.y - 76);
    ctx.closePath(); ctx.fill();
  }
  // guide chevron: points from the player toward the next unhit ring so a
  // first-time booth player always knows where the points are
  if (g.state === 'racing') {
    const nr = BOOTH.nextRing(g);
    if (nr) {
      const a = Math.atan2(nr.y - player.y, nr.x - player.x);
      const cx = player.x + Math.cos(a) * 86, cy = player.y + Math.sin(a) * 86;
      const pulse = 1 + Math.sin(g.time * 6) * 0.15;
      ctx.fillStyle = SIGNAL;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20 * pulse, cy + Math.sin(a) * 20 * pulse);
      ctx.lineTo(cx + Math.cos(a + 2.5) * 15, cy + Math.sin(a + 2.5) * 15);
      ctx.lineTo(cx + Math.cos(a - 2.5) * 15, cy + Math.sin(a - 2.5) * 15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  for (const p of g.popups) {
    ctx.globalAlpha = Math.min(1, p.life);
    text(ctx, p.text, p.x, p.y, 30, SIGNAL);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // --- HUD / screens (screen space)
  if (g.state === 'racing' || g.state === 'lights') {
    panel(ctx, 28, 24, 300, 96);
    text(ctx, 'SCORE', 52, 62, 22, SIGNAL, 'left');
    text(ctx, String(g.score), 52, 108, 46, PAPER, 'left');
    if (g.combo > 1) text(ctx, 'COMBO x' + Math.min(2, 1 + 0.12 * (g.combo - 1)).toFixed(2), 304, 62, 20, SIGNAL, 'right');
    // combo window bar: drains over the 4s chain window
    if (g.combo > 0 && g.comboT > 0) {
      ctx.fillStyle = 'rgba(244,234,216,0.25)'; ctx.fillRect(52, 118, 252, 6);
      ctx.fillStyle = SIGNAL; ctx.fillRect(52, 118, 252 * Math.min(1, g.comboT / 4), 6);
    }
    panel(ctx, W - 328, 24, 300, 96);
    const left = g.state === 'racing' ? Math.max(0, BOOTH.RUN_SECONDS - g.runT) : BOOTH.RUN_SECONDS;
    text(ctx, 'TIME', W - 52, 62, 22, SIGNAL, 'right');
    text(ctx, left.toFixed(1), W - 52, 108, 46, left < 10 ? RED : PAPER, 'right');
    text(ctx, 'RINGS ' + g.ringsHit, W / 2, 58, 26, PAPER);
    ctx.fillStyle = 'rgba(16,28,38,0.72)'; ctx.fillRect(W / 2 - 330, H - 52, 660, 36);
    text(ctx, '← → STEER · SPACE DRIFT · R RESET · M ' + (g.muted ? 'UNMUTE' : 'MUTE'), W / 2, H - 26, 20, PAPER);
  }
  if (g.bannerT > 0 && g.banner) text(ctx, g.banner, W / 2, 150, 44, SIGNAL);

  if (g.state === 'lights') {
    const lit = g.lightsT >= g.greenAt ? 0 : Math.min(3, Math.floor(g.lightsT / 0.6));
    panel(ctx, W / 2 - 190, 190, 380, 170);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = g.lightsT >= g.greenAt ? GREEN : (i < lit ? RED : '#3a4654');
      ctx.beginPath(); ctx.arc(W / 2 - 110 + i * 110, 262, 42, 0, 7); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    }
    text(ctx, g.lightsT >= g.greenAt ? 'GO!' : 'SPACE WHEN THE LIGHTS GO OUT', W / 2, 338, 24, PAPER);
  }

  if (g.state === 'attract') {
    ctx.fillStyle = 'rgba(10,22,32,0.62)'; ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 470, 58, 940, 392);
    text(ctx, 'HARBOR DRIFT', W / 2, 150, 88, PAPER);
    text(ctx, 'BOOTH SPRINT', W / 2, 238, 88, SIGNAL);
    text(ctx, '75 SECONDS · REACTION START · AIM RINGS · OVERTAKES', W / 2, 292, 26, PAPER);
    if (Math.floor(g.time * 1.6) % 2 === 0) text(ctx, 'PRESS ENTER TO RACE', W / 2, 378, 48, PAPER);
    text(ctx, 'STEER ← → · DRIFT SPACE · NO TUTORIAL NEEDED', W / 2, 430, 24, 'rgba(244,234,216,0.9)');
    if (g.board.length) {
      const rows = Math.min(5, g.board.length);
      panel(ctx, W / 2 - 230, 462, 460, 52 + rows * 36);
      text(ctx, 'BOOTH LEGENDS', W / 2, 500, 24, SIGNAL);
      g.board.slice(0, 5).forEach((e, i) => {
        text(ctx, (i + 1) + '. ' + e.name, W / 2 - 190, 540 + i * 36, 24, PAPER, 'left');
        text(ctx, String(e.score), W / 2 + 190, 540 + i * 36, 24, PAPER, 'right');
      });
    }
  }

  if (g.state === 'results') {
    ctx.fillStyle = 'rgba(10,22,32,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 330, 92, 660, 536);
    text(ctx, 'TIME! GRADE ' + BOOTH.grade(g.score), W / 2, 168, 54, SIGNAL);
    text(ctx, String(g.score), W / 2, 258, 96, PAPER);
    const rows = [
      ['REACTION', g.falseStart ? 'FALSE START' : (g.reactionMs == null ? '—' : g.reactionMs + ' ms')],
      ['RINGS HIT', String(g.ringsHit)],
      ['OVERTAKES', String(g.overtakes)],
      ['BEST COMBO', 'x' + Math.min(2, 1 + 0.12 * Math.max(0, g.bestCombo - 1)).toFixed(2)]
    ];
    rows.forEach((r, i) => {
      text(ctx, r[0], W / 2 - 270, 330 + i * 44, 26, 'rgba(244,234,216,0.8)', 'left');
      text(ctx, r[1], W / 2 + 270, 330 + i * 44, 26, PAPER, 'right');
    });
    const ng = BOOTH.nextGrade(g.score);
    if (ng) text(ctx, ng.need + ' PTS SHORT OF GRADE ' + ng.grade, W / 2, 508, 22, 'rgba(244,234,216,0.85)');
    if (!g.saved) {
      text(ctx, 'TYPE 3 LETTERS FOR THE BOARD', W / 2, 532, 24, SIGNAL);
      const shown = (g.nameEntry + '___').slice(0, 3).split('').join(' ');
      text(ctx, shown, W / 2, 586, 54, PAPER);
      text(ctx, 'ENTER = SAVE · ESC = SKIP', W / 2, 622, 20, 'rgba(244,234,216,0.8)');
    } else {
      text(ctx, g.savedRank >= 0 ? 'RANK #' + (g.savedRank + 1) + ' ON THE BOARD' : 'SAVED', W / 2, 556, 34, SIGNAL);
      text(ctx, 'ENTER = RACE AGAIN · R = RESET', W / 2, 600, 24, PAPER);
    }
  }
};
