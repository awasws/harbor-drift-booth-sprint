// Harbor Drift — rival drivers: follow the racing line, drift the hairpins,
// use items, and rubber-band gently so the pack stays in the fight.
'use strict';
const HD = window.HD;

HD.aiInput = function (k, race, dt) {
  if (k.eliminated) return { throttle: 0, steer: 0, drift: false, pace: 1 };
  const c = HD.CENTRE, n = c.length;
  // aim at a lookahead point on the centreline, offset to the kart's lane;
  // lane slowly weaves so rivals do not run in single file
  const look = Math.floor(15 + Math.abs(k.speed) * 0.032);
  const target = c[(k.idx + look) % n];
  let lane = k.lane + Math.sin(race.time * 0.35 + k.wobble) * 14;
  if (race.coins && (k.id % 2 === 0)) {
    let bestCoin = null, bestD = 420;
    for (const coin of race.coins) {
      if (coin.taken > 0) continue;
      const d = Math.hypot(coin.x - k.x, coin.y - k.y);
      if (d < bestD) { bestD = d; bestCoin = coin; }
    }
    if (bestCoin) lane += Math.max(-42, Math.min(42,
      (bestCoin.x - target.x) * target.nx + (bestCoin.y - target.y) * target.ny - lane));
  }
  const tx = target.x + target.nx * lane, ty = target.y + target.ny * lane;
  let diff = Math.atan2(ty - k.y, tx - k.x) - k.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // curvature ahead decides braking and drifting
  const ahead = c[(k.idx + 60) % n];
  let bend = ahead.angle - c[k.idx].angle;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;

  // gentle rubber-banding around the player keeps comebacks possible
  const player = race.karts[0];
  const gap = (player.progress - k.progress) / HD.TRACK_LENGTH;
  const leader = race.standings && race.standings[0];
  const leaderGap = leader ? (leader.progress - k.progress) / HD.TRACK_LENGTH : 0;
  const pace = Math.max(0.92, Math.min(1.12, 1 + gap * 0.85 + Math.max(0, leaderGap) * 0.45));
  // racecraft: swing out to overtake a kart just ahead, defend the inside
  // when one is close behind, and steer around oil slicks
  lane += racecraftLane(k, race, target);

  const offLine = HD.nearest(k.x, k.y, k.idx).dist > 135;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const sharp = Math.abs(bend) > 0.85 && k.speed > 250;
  const bendBrake = Math.abs(bend) > 1.05 && k.speed > 330 ? -0.55
    : Math.abs(bend) > 0.8 && k.speed > 400 ? 0.25 : 1;
  return {
    // wrong-way recovery: brake if fast, drive-and-turn if slow (reversing
    // with flipped steering was sending spun karts the wrong way for ages)
    throttle: Math.abs(diff) > 2.1 ? (Math.abs(k.speed) > 180 ? -0.6 : 0.55)
      : Math.abs(diff) > 1.15 ? 0.2 : offLine ? Math.min(bendBrake, 0.65) : bendBrake,
    steer,
    drift: sharp && Math.abs(steer) > 0.35,
    pace
  };
};

// AI item use: turbo on straights, oil when someone is close behind,
// shield immediately. Deterministic-ish timing via race clock.
HD.aiUseItem = function (k, race, dt) {
  if (!k.item || k.finished || k.eliminated || k.spin > 0) return;
  k.itemAge += dt || 1 / 60;
  const behind = race.karts.some(o => o !== k && k.progress - o.progress > 0 && k.progress - o.progress < 460);
  const ahead = race.karts.some(o => o !== k && o.progress - k.progress > 0 && o.progress - k.progress < 900);
  if (k.item === 'shield' && k.itemAge > 0.4) HD.useItem(k, race);
  else if (k.item === 'star' && k.itemAge > 0.5) HD.useItem(k, race);
  else if (k.item === 'magnet' && k.itemAge > 0.5) HD.useItem(k, race);
  else if (k.item === 'rocket' && ahead && k.itemAge > 0.35) HD.useItem(k, race);
  else if ((k.item === 'trirocket') && ahead && k.itemAge > 0.3) HD.useItem(k, race);
  else if ((k.item === 'lightning' || k.item === 'giant' || k.item === 'golden') && k.itemAge > 0.6) HD.useItem(k, race);
  else if (k.item === 'bomb' && behind && k.itemAge > 0.4) HD.useItem(k, race);
  else if ((k.item === 'turbo' || k.item === 'triple') && k.itemAge > 1.1 && !k.drifting) HD.useItem(k, race);
  else if (k.item === 'oil' && behind && k.itemAge > 0.3) HD.useItem(k, race);
  else if (k.itemAge > 4.5) HD.useItem(k, race);
};

function racecraftLane(k, race, target) {
  let adj = 0;
  for (const o of race.karts) {
    if (o === k) continue;
    const dProg = o.progress - k.progress;
    const d = Math.hypot(o.x - k.x, o.y - k.y);
    if (dProg > 0 && dProg < 340 && d < 360) {
      // overtake: pick the side with more room, commit to it
      const side = ((o.x - target.x) * target.nx + (o.y - target.y) * target.ny) > 0 ? -1 : 1;
      adj += side * 62 * (1 - dProg / 340);
    } else if (dProg < 0 && dProg > -260 && d < 300 && k.id % 2 === 0) {
      adj += Math.sign((k.x - target.x) * target.nx + (k.y - target.y) * target.ny || 1) * 26;
    }
  }
  for (const oil of [...(race.oils || []), ...(race.bombs || [])]) {
    const dx = oil.x - k.x, dy = oil.y - k.y, d = Math.hypot(dx, dy);
    const ahead = (dx * Math.cos(k.angle) + dy * Math.sin(k.angle)) / (d || 1);
    if (d < 300 && ahead > 0.75) adj += ((dx * target.nx + dy * target.ny) > 0 ? -1 : 1) * 74 * (1 - d / 300);
  }
  return Math.max(-64, Math.min(64, adj));
}
