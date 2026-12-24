// Harbor Drift — kart physics and rendering.
'use strict';
const HD = window.HD;

HD.KART_DEFS = [
  { name: 'YOU',   color: '#f2c230', accent: '#1d2733' },
  { name: 'MARA',  color: '#d64541', accent: '#ffffff' },
  { name: 'JUN',   color: '#2e7fb8', accent: '#ffffff' },
  { name: 'PIP',   color: '#3f9e6e', accent: '#10241a' },
  { name: 'SABLE', color: '#7a5fb0', accent: '#ffffff' },
  { name: 'OTTO',  color: '#e07b39', accent: '#2b1608' },
  { name: 'WREN',  color: '#e8e3d8', accent: '#d64541' },
  { name: 'KAI',   color: '#2bb3a3', accent: '#07302b' }
];

HD.makeKart = function (i, gridIdx) {
  const c = HD.START;
  // two-column starting grid behind the line
  const row = Math.floor(gridIdx / 2), col = gridIdx % 2;
  const back = 70 + row * 86, side = col ? 52 : -52;
  return {
    id: i, name: HD.KART_DEFS[i].name, color: HD.KART_DEFS[i].color, accent: HD.KART_DEFS[i].accent,
    isPlayer: i === 0,
    x: c.x - c.tx * back + c.nx * side, y: c.y - c.ty * back + c.ny * side,
    angle: c.angle, vx: 0, vy: 0, speed: 0,
    steer: 0, drifting: false, driftCharge: 0, driftDir: 0,
    boost: 0, spin: 0, shield: 0, star: 0, coins: 0, item: null, itemAge: 0, giant: 0, shrink: 0, golden: 0, z: 0, vz: 0, trick: 0, eliminated: false, hitCd: 0,
    idx: HD.START_IDX, progress: -back, lastS: ((c.s - back) % HD.TRACK_LENGTH + HD.TRACK_LENGTH) % HD.TRACK_LENGTH, lap: 1, finished: false, finishTime: 0,
    skill: i === 0 ? 1 : 0.962 + ((i * 37) % 10) * 0.0042,   // tighter AI pace spread: pack stays together
    draft: 0, draftTime: 0, personality: ['YOU','AGGRESSOR','SMOOTH','WILD','TACTICIAN','CHARGER','STEADY','DRAFTER'][i],
    lane: (i % 3 - 1) * 24, wobble: i * 1.7
  };
};

// input: {throttle:-1..1, steer:-1..1, drift:bool}
HD.stepKart = function (k, input, dt, race) {
  const MAX = 455 * ((race && race.cc) || 1) * (k.isPlayer ? (k.statSpeed || 1) : k.skill) * (k.giant > 0 ? 1.10 : 1) * (k.shrink > 0 ? 0.70 : 1) * (k.golden > 0 ? 1.16 : 1);
  const near = HD.nearest(k.x, k.y, k.idx);
  k.idx = near.idx;
  const offRoad = !(near.dist <= HD.TRACK_WIDTH / 2 || HD.onShortcut(k.x, k.y));

  if (k.spin > 0) { k.spin -= dt; k.angle += dt * 11; input = { throttle: 0, steer: 0, drift: false }; }
  k.boost = Math.max(0, k.boost - dt);
  k.shield = Math.max(0, k.shield - dt);
  k.star = Math.max(0, (k.star || 0) - dt);
  k.giant = Math.max(0, (k.giant || 0) - dt); k.shrink = Math.max(0, (k.shrink || 0) - dt); k.golden = Math.max(0, (k.golden || 0) - dt); k.hitCd = Math.max(0, (k.hitCd || 0) - dt);
  if (k.eliminated) input = { throttle: 0, steer: 0, drift: false };
  // jump ramps + air tricks: launch, press drift mid-air, land for boost
  k.rampCd = Math.max(0, (k.rampCd || 0) - dt);
  if ((k.z || 0) <= 0 && k.rampCd === 0 && k.speed > 260 && HD.onRamp && HD.onRamp(k.x, k.y)) {
    k.vz = 430 + k.speed * 0.35; k.z = 1; k.rampCd = 3; k.trick = 0;
    if (k.isPlayer) { race.banner = 'AIRBORNE! SPACE = TRICK!'; race.bannerT = 1.1; }
  }
  if ((k.z || 0) > 0) {
    k.z += k.vz * dt; k.vz -= 980 * dt;
    if (input.drift && !k.trick && k.z > 24) { k.trick = 1; if (k.isPlayer) { race.banner = 'TRICK!'; race.bannerT = 0.9; } }
    if (k.z <= 0) { k.z = 0; k.vz = 0; if (k.trick && k.spin <= 0) { k.boost = Math.max(k.boost, 1.15); for (let i=0;i<14;i++) race.particles.push(HD.flame(k)); if (k.isPlayer && race.addCombo) race.addCombo(1); } k.trick = 0; }
  }

  // drift: hold drift while steering at speed to charge, release for a boost
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && k.speed > 190;
  if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftCharge = 0; }
  if (k.drifting) {
    if (!input.drift || k.speed < 120 || Math.abs(input.steer) < 0.15 || Math.sign(input.steer) !== k.driftDir) {
      if (k.driftCharge > 0.45) { const ultra = k.driftCharge > 1.55; k.boost = Math.max(k.boost, ultra ? 2.0 : 0.55 + Math.min(0.8, k.driftCharge * 0.45)); if (ultra && k.isPlayer) { race.banner = 'ULTRA DRIFT BOOST!'; race.bannerT = 1.2; if (race.addCombo) race.addCombo(1); } HD.audio && HD.audio.boost(); }
      k.drifting = false; k.driftCharge = 0;
    } else {
      k.driftCharge += dt * (k.statDrift || 1);
      if (Math.random() < 0.85) race.particles.push(HD.spark(k));
    }
  }

  const turnRate = (k.drifting ? 2.65 : 2.05) * (k.statTurn || 1) * Math.min(1, Math.abs(k.speed) / 150);
  k.angle += input.steer * turnRate * dt * (k.speed < 0 ? -1 : 1);
  k.steer += ((input.steer || 0) - k.steer) * Math.min(1, dt * 10);

  // slipstream: tuck in behind a rival to build draft, then slingshot past
  k.draft = Math.max(0, (k.draft || 0) - dt * 0.55);
  if (race && race.karts && k.speed > 240 && !offRoad) {
    for (const o of race.karts) {
      if (o === k || o.eliminated || o.finished) continue;
      const dx = o.x - k.x, dy = o.y - k.y, d = Math.hypot(dx, dy);
      const ahead = (dx * Math.cos(k.angle) + dy * Math.sin(k.angle)) / (d || 1);
      if (d > 55 && d < 230 && ahead > 0.93) {
        k.draft = Math.min(1, k.draft + dt * 0.85);
        if (k.draft >= 1 && k.boost <= 0) {
          k.boost = 0.9; k.draft = 0; k.draftTime = (k.draftTime || 0) + 1;
          if (k.isPlayer) { race.banner = 'SLIPSTREAM!'; race.bannerT = 1.0; }
          for (let i = 0; i < 12; i++) race.particles.push(HD.flame(k));
        }
        break;
      }
    }
  }
  let top = MAX * ((offRoad && (k.z||0) <= 0) ? 0.42 : 1) * (k.boost > 0 ? 1.38 : 1) * (1 + (k.draft || 0) * 0.06)
    * (1 + Math.min(10, k.coins || 0) * 0.008) * (k.star > 0 ? 1.22 : 1) * ((k.z||0) > 0 ? 1.12 : 1);
  if (input.throttle > 0) k.speed += (k.boost > 0 ? 520 : 300 * (k.statAccel || 1)) * dt;
  else if (input.throttle < 0) k.speed -= (k.speed > 10 ? 520 : 170) * dt;
  k.speed -= k.speed * (offRoad ? 1.15 : 0.32) * dt;                 // drag
  if (k.drifting) k.speed -= k.speed * 0.16 * dt;
  k.speed = Math.max(-130, Math.min(top, k.speed));
  if (Math.abs(k.speed) < 2 && !input.throttle) k.speed = 0;

  // velocity blends toward heading; drifting keeps more sideways slide
  const grip = k.drifting ? 2.6 : 7.5;
  const hvx = Math.cos(k.angle) * k.speed, hvy = Math.sin(k.angle) * k.speed;
  const blend = Math.min(1, grip * dt);
  k.vx += (hvx - k.vx) * blend; k.vy += (hvy - k.vy) * blend;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(30, Math.min(HD.WORLD.w - 30, k.x));
  k.y = Math.max(30, Math.min(HD.WORLD.h - 30, k.y));

  if (k.boost > 0 && Math.random() < 0.9) race.particles.push(HD.flame(k));
  if (k.star > 0 && Math.random() < 0.9) race.particles.push(HD.starTrail(k));
  if (k.golden > 0 && Math.random() < 0.95) race.particles.push(HD.coinSpark(k.x, k.y));
  if ((k.boost > 0 || k.giant > 0) && Math.random() < 0.8) race.particles.push({x:k.x-Math.cos(k.angle)*30,y:k.y-Math.sin(k.angle)*30,vx:-k.vx*0.15,vy:-k.vy*0.15,life:0.5,max:0.5,r:k.giant>0?13:9,color:k.color,smoke:true});
  // boost pads fire a short surge (with a per-kart re-arm delay)
  k.padCd = Math.max(0, (k.padCd || 0) - dt);
  if (k.padCd === 0 && Math.abs(k.speed) > 60 && HD.onBoostPad(k.x, k.y)) {
    k.boost = Math.max(k.boost, 0.95); k.padCd = 2.2;
    if (k.isPlayer) { race.banner = 'BOOST PAD!'; race.bannerT = 0.9; HD.audio && HD.audio.boost(); }
    for (let i = 0; i < 10; i++) race.particles.push(HD.flame(k));
  }
  // tyre smoke + skid marks while drifting
  if (k.drifting && Math.random() < 0.75) race.particles.push(HD.smoke(k));
  if (k.drifting && race.skids) {
    race.skids.push({ x: k.x - Math.cos(k.angle) * 22, y: k.y - Math.sin(k.angle) * 22,
      a: k.angle, life: 5 });
    if (race.skids.length > 600) race.skids.splice(0, race.skids.length - 600);
  }
  if (offRoad && Math.abs(k.speed) > 90 && Math.random() < 0.5) race.particles.push(HD.spray(k));

  // race progress from centreline arc length, unwrapped across laps
  const s = HD.CENTRE[k.idx].s;
  let delta = s - (k.lastS === undefined ? s : k.lastS);
  if (delta > HD.TRACK_LENGTH / 2) delta -= HD.TRACK_LENGTH;
  if (delta < -HD.TRACK_LENGTH / 2) delta += HD.TRACK_LENGTH;
  // only count forward progress when roughly on the circuit, so cutting
  // across the infield cannot farm laps
  if (near.dist < HD.TRACK_WIDTH * 0.95) k.progress += delta;
  k.lastS = s;
  k.lap = Math.max(1, Math.min(race.laps, Math.floor(k.progress / HD.TRACK_LENGTH) + 1));
  if (!k.finished && k.progress >= HD.TRACK_LENGTH * race.laps) {
    k.finished = true; k.finishTime = race.time;
  }
  if (race.particles && race.particles.length > 750) race.particles.splice(0, race.particles.length - 750);
  // stuck rescue: 3s at walking pace under power -> back on the centreline,
  // so one bad spin/off-road excursion cannot end a kart's race
  if (race && race.time > 5 && !k.finished && !k.eliminated && input.throttle > 0 && Math.abs(k.speed) < 32 && k.spin <= 0) {
    k.stuckT = (k.stuckT || 0) + dt;
    if (k.stuckT > 3) {
      const c = HD.CENTRE[k.idx];
      k.x = c.x; k.y = c.y; k.angle = c.angle; k.speed = 190;
      k.vx = c.tx * 190; k.vy = c.ty * 190; k.z = 0; k.vz = 0; k.trick = 0;
      k.lastS = c.s; k.stuckT = 0; k.hitCd = Math.max(k.hitCd || 0, 2);
      if (k.isPlayer) { race.banner = 'BACK ON TRACK!'; race.bannerT = 1.2; }
    }
  } else k.stuckT = 0;
};

HD.spark = k => ({ x: k.x - Math.cos(k.angle) * 20, y: k.y - Math.sin(k.angle) * 20,
  vx: -k.vx * 0.25 + (Math.random() - 0.5) * 90, vy: -k.vy * 0.25 + (Math.random() - 0.5) * 90,
  life: 0.32, max: 0.32, r: 3.4, color: k.driftCharge > 1.55 ? '#c77dff' : k.driftCharge > 0.9 ? '#ff9f2e' : '#57c7ff' });
HD.flame = k => ({ x: k.x - Math.cos(k.angle) * 26, y: k.y - Math.sin(k.angle) * 26,
  vx: -Math.cos(k.angle) * 160, vy: -Math.sin(k.angle) * 160,
  life: 0.26, max: 0.26, r: 8, color: '#ff7a2e' });
HD.smoke = k => ({ x: k.x - Math.cos(k.angle) * 24 + (Math.random() - 0.5) * 18,
  y: k.y - Math.sin(k.angle) * 24 + (Math.random() - 0.5) * 18,
  vx: -k.vx * 0.12, vy: -k.vy * 0.12 - 14,
  life: 0.65, max: 0.65, r: 9 + Math.random() * 7, color: '#e8e3d8', smoke: true });
HD.confetti = (x, y) => ({ x, y, vx: (Math.random() - 0.5) * 330, vy: -160 - Math.random() * 260,
  life: 1.9, max: 1.9, r: 5, confetti: true,
  color: ['#d64541', '#f7d154', '#2e7fb8', '#3f9e6e', '#e07b39'][Math.floor(Math.random() * 5)] });
HD.starTrail = k => ({ x: k.x - Math.cos(k.angle) * 24, y: k.y - Math.sin(k.angle) * 24,
  vx: -k.vx * 0.2, vy: -k.vy * 0.2, life: 0.45, max: 0.45, r: 7,
  color: ['#ff4fd8', '#f7d154', '#57c7ff', '#3f9e6e'][Math.floor(Math.random() * 4)] });
HD.coinSpark = (x, y) => ({ x, y, vx: (Math.random() - 0.5) * 130, vy: -70 - Math.random() * 90,
  life: 0.5, max: 0.5, r: 4, color: '#ffd94d' });
HD.spray = k => ({ x: k.x, y: k.y, vx: -k.vx * 0.3, vy: -k.vy * 0.3,
  life: 0.4, max: 0.4, r: 5, color: '#bfe6f2' });

HD.drawKart = function (ctx, k, time) {
  ctx.save(); ctx.translate(k.x, k.y);
  // neon underglow + headlight cone at night
  ctx.globalAlpha = 0.35 + Math.sin(time*6+k.id)*0.10; ctx.fillStyle = k.golden>0 ? '#ffd94d' : k.color;
  ctx.beginPath(); ctx.ellipse(0, 6, 48, 28, k.angle, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  if (HD.PALETTE.night) { ctx.save(); ctx.rotate(k.angle); ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffe9a8';
    HD.poly(ctx, [[34,-10],[210,-64],[210,64],[34,10]], '#ffe9a8'); ctx.globalAlpha = 1; ctx.restore(); }
  const lean = 1 + Math.min(0.05, Math.abs(k.speed) / 9000);
  const sizeMul = (k.giant > 0 ? 1.55 : k.shrink > 0 ? 0.62 : 1) * (1 + Math.min(0.55, (k.z||0)/260));
  ctx.translate(0, -(k.z||0)*0.22); ctx.scale(1.28 * lean * sizeMul, 1.28 / lean * sizeMul);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 7, 30, 19, k.angle, 0, 7); ctx.fill();
  ctx.rotate(k.angle);
  const slide = (k.drifting ? k.driftDir * 0.30 : 0) + ((k.z||0)>0 && k.trick ? Math.sin(time*10)*0.7 : 0);
  ctx.rotate(slide);
  // wheels
  ctx.fillStyle = '#16181d';
  for (const [wx, wy] of [[17, -19], [17, 19], [-18, -20], [-18, 20]]) {
    ctx.save(); ctx.translate(wx, wy); if (wx > 0) ctx.rotate(k.steer * 0.45);
    ctx.fillRect(-9, -6, 18, 12); ctx.restore();
  }
  // body: rounded nose cone, side pods, rear wing, seat + driver helmet
  ctx.fillStyle = k.color;
  HD.poly(ctx, [[34, 0], [20, -13], [-6, -16], [-24, -13], [-28, 0], [-24, 13], [-6, 16], [20, 13]], k.color);
  ctx.fillStyle = k.accent; ctx.fillRect(-30, -20, 9, 40);            // rear wing
  ctx.fillStyle = k.color; ctx.fillRect(-32, -22, 5, 10); ctx.fillRect(-32, 12, 5, 10); // wing endplates
  ctx.fillStyle = '#16181d'; ctx.fillRect(26, -17, 10, 34);           // front wing
  ctx.fillStyle = k.accent; ctx.fillRect(26, -17, 10, 6); ctx.fillRect(26, 11, 10, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-22, -4, 52, 8); // racing stripe
  ctx.fillStyle = '#9aa4ae';                                          // exhausts
  ctx.beginPath(); ctx.arc(-30, -8, 4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(-30, 8, 4, 0, 7); ctx.fill();
  if (k.boost > 0) {                                                  // layered boost flame
    const fl = 34 + Math.sin(time * 42 + k.id) * 9;
    HD.poly(ctx, [[-30, -11], [-30 - fl, 0], [-30, 11]], '#ff7a2e');
    HD.poly(ctx, [[-30, -7], [-30 - fl * 0.66, 0], [-30, 7]], '#f7d154');
    HD.poly(ctx, [[-30, -3.5], [-30 - fl * 0.36, 0], [-30, 3.5]], '#fff3c4');
  }
  ctx.fillStyle = k.color; ctx.fillRect(-4, -21, 22, 8); ctx.fillRect(-4, 13, 22, 8); // side pods
  ctx.fillStyle = '#22262e'; ctx.beginPath(); ctx.ellipse(-8, 0, 13, 11, 0, 0, 7); ctx.fill(); // seat
  ctx.fillStyle = k.accent; ctx.beginPath(); ctx.arc(-4, 0, 10, 0, 7); ctx.fill();            // helmet
  ctx.fillStyle = '#9fd8ef'; ctx.fillRect(1, -7, 6, 14);                                       // visor
  ctx.fillStyle = k.color;                                                                     // driver shoulders + arms
  ctx.beginPath(); ctx.ellipse(-11, -9, 8, 5, 0.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-11, 9, 8, 5, -0.6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#22262e'; ctx.lineWidth = 3.4;                                            // steering wheel
  ctx.beginPath(); ctx.ellipse(4, 0, 4.5, 8, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';                                                  // glossy body highlight
  HD.poly(ctx, [[30, -3], [16, -11], [-14, -12], [-22, -6], [8, -4]], 'rgba(255,255,255,0.35)');
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 0, 9, 0, 7); ctx.fill();            // number roundel
  ctx.fillStyle = '#1d2733'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center';
  ctx.fillText(String(k.id + 1), 16, 5);                                                       // nose number
  ctx.restore();
  if (k.isPlayer) {  // golden glow ring so you never lose yourself in a pack
    ctx.strokeStyle = 'rgba(247,209,84,' + (0.55 + Math.sin(time * 5) * 0.25) + ')';
    ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(k.x, k.y, 46, 0, 7); ctx.stroke();
  }
  // name tag + player marker
  ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,18,26,0.72)';
  const w = ctx.measureText(k.name).width + 14;
  ctx.fillRect(k.x - w / 2, k.y - 58, w, 18);
  ctx.fillStyle = k.isPlayer ? '#f7d154' : '#ffffff';
  ctx.fillText(k.name, k.x, k.y - 44);
  if (k.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    HD.poly(ctx, [[k.x - 9, k.y - 66 + bob], [k.x + 9, k.y - 66 + bob], [k.x, k.y - 54 + bob]], '#f7d154');
  }
  if (k.star > 0) {
    const cols = ['#ff4fd8', '#f7d154', '#57c7ff'];
    ctx.strokeStyle = cols[Math.floor(time * 9 + k.id) % 3]; ctx.lineWidth = 6;
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(k.x, k.y, 50 + Math.sin(time * 10) * 4, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (k.shield > 0) {
    ctx.strokeStyle = 'rgba(87,199,255,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(k.x, k.y, 40 + Math.sin(time * 6) * 2, 0, 7); ctx.stroke();
  }
  if (k.spin > 0) {
    ctx.fillStyle = '#f7d154'; ctx.font = 'bold 20px Arial';
    ctx.fillText('* * *', k.x, k.y - 62);
  }
};
