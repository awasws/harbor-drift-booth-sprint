// Harbor Drift — track geometry and scenery (original harbor circuit).
'use strict';
const HD = window.HD = window.HD || {};

// Four harbour circuits, each a closed Catmull-Rom loop with its own
// character, palette and plank-bridge shortcut (control points 8 -> 9).
//  1 Sunset Quay      — flowing bends, lighthouse hairpin, grandstand
//  2 Neon Night Docks — tighter technical loop under dock lights
//  3 Dawn Breakwater  — long fast sweeps along the breakwater
HD.TRACKS = [
  { name: 'SUNSET QUAY', sub: 'Lighthouse hairpin · grandstand straight',
    control: [
      [420, 1180], [900, 1240], [1420, 1220], [1880, 1120], [2120, 880],
      [2050, 600], [1720, 470], [1420, 560], [1180, 430], [980, 240],
      [680, 210], [430, 380], [300, 680], [320, 960]
    ],
    palette: { water: '#0e4a66', water2: '#17708f', glitter: '#f7c65c',
      quay: '#c7a878', quay2: '#dec096', asphalt: '#333d4a', worn: '#3d4856', night: false } },
  { name: 'NEON NIGHT DOCKS', sub: 'Technical · floodlit container maze',
    control: [
      [420, 1180], [820, 1280], [1280, 1150], [1650, 1280], [2050, 1050],
      [1900, 720], [2150, 430], [1750, 300], [1400, 520], [1120, 330],
      [820, 470], [560, 260], [330, 560], [520, 900]
    ],
    palette: { water: '#07182e', water2: '#0d2c4a', glitter: '#57c7ff',
      quay: '#3a4356', quay2: '#46536a', asphalt: '#232a38', worn: '#2c3547', night: true } },
  { name: 'DAWN BREAKWATER', sub: 'Fast sweeps · long boost straights',
    control: [
      [380, 1050], [760, 1240], [1300, 1300], [1850, 1180], [2220, 900],
      [2100, 520], [1680, 380], [1450, 560], [1150, 430], [900, 250],
      [560, 300], [300, 620], [340, 900], [350, 1020]
    ],
    palette: { water: '#155e75', water2: '#1d7f9e', glitter: '#ffd9a0',
      quay: '#b8a888', quay2: '#cfc09c', asphalt: '#37404e', worn: '#424e5e', night: false } },
  { name: 'AURORA FJORD', sub: 'Aurora skies · jump ramps · ice-blue straights',
    control: [
      [400, 1150], [860, 1320], [1400, 1180], [1800, 1300], [2160, 980],
      [1960, 640], [2220, 360], [1760, 230], [1380, 470], [1080, 260],
      [760, 430], [500, 220], [300, 540], [480, 880]
    ],
    palette: { water: '#04101f', water2: '#0a2a44', glitter: '#7dffce',
      quay: '#2c3e55', quay2: '#3a5068', asphalt: '#1d2738', worn: '#28364c', night: true, aurora: true } },
  { name: 'VOLCANO WHARF', sub: 'Lava-lit docks · ember straights · final cup round',
    control: [
      [460, 1220], [980, 1100], [1500, 1300], [1980, 1150], [2200, 820],
      [1880, 560], [2050, 300], [1600, 240], [1280, 480], [1020, 300],
      [700, 430], [420, 300], [300, 640], [360, 980]
    ],
    palette: { water: '#1a0b12', water2: '#38141c', glitter: '#ff7a2e',
      quay: '#4a3436', quay2: '#5c4240', asphalt: '#2b2328', worn: '#3a2e30', night: true, volcano: true } }
];
// World is scaled up so a 3-lap race runs about 90 seconds at full pace.
const SCALE = 1.7;
HD.TRACK_WIDTH = 238;
HD.WORLD = { w: 2450 * SCALE, h: 1500 * SCALE };
HD.trackIndex = 0;
HD.PALETTE = HD.TRACKS[0].palette;

// Catmull-Rom sampling of the closed loop -> dense centreline with tangents.
HD.buildCentreline = function () {
  const pts = HD.CONTROL, n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < 40; s++) {
      const t = s / 40, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push({ x, y });
    }
  }
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    out[i].tx = dx / len; out[i].ty = dy / len;          // tangent
    out[i].nx = -dy / len; out[i].ny = dx / len;         // normal
    out[i].angle = Math.atan2(dy, dx);
  }
  // cumulative length for progress / lap maths
  let acc = 0;
  for (let i = 0; i < out.length; i++) {
    const a = out[i], b = out[(i + 1) % out.length];
    a.s = acc; acc += Math.hypot(b.x - a.x, b.y - a.y);
  }
  HD.TRACK_LENGTH = acc;
  return out;
};
// Switch circuit: rebuild centreline, start line, shortcut and boost pads.
HD.setTrack = function (index) {
  HD.trackIndex = ((index % HD.TRACKS.length) + HD.TRACKS.length) % HD.TRACKS.length;
  const def = HD.TRACKS[HD.trackIndex];
  HD.PALETTE = def.palette;
  HD.CONTROL = def.control.map(([x, y]) => [x * SCALE, y * SCALE]);
  HD.CENTRE = HD.buildCentreline();
  // Start/finish sits on the south-quay straight, not in a bend.
  HD.START_IDX = Math.floor(HD.CENTRE.length * 0.075);
  HD.START = HD.CENTRE[HD.START_IDX];
  // Dock shortcut: a narrow plank bridge cutting the north hairpin.
  // Riding it is legal tarmac (no slowdown) but narrow, with crates to dodge.
  HD.SHORTCUT = { x1: HD.CONTROL[8][0], y1: HD.CONTROL[8][1], x2: HD.CONTROL[9][0], y2: HD.CONTROL[9][1], halfWidth: 52 };
  HD.BOOST_PADS = [0.115, 0.228, 0.42, 0.63, 0.905].map(frac => {
    const i = Math.floor(frac * HD.CENTRE.length), p = HD.CENTRE[i];
    return { x: p.x, y: p.y, angle: p.angle, idx: i };
  });
  HD.RAMPS = [0.18, 0.46, 0.74].map(frac => {
    const i = Math.floor(frac * HD.CENTRE.length), p = HD.CENTRE[i];
    return { x: p.x, y: p.y, angle: p.angle, idx: i };
  });
  return def;
};
HD.onShortcut = function (x, y) {
  const s = HD.SHORTCUT, dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy)));
  const px = s.x1 + dx * t, py = s.y1 + dy * t;
  return Math.hypot(x - px, y - py) < s.halfWidth;
};

// Nearest centreline sample, searching a window around a hint index.
HD.nearest = function (x, y, hint) {
  const c = HD.CENTRE, n = c.length;
  let best = hint || 0, bestD = Infinity;
  const span = hint === undefined ? n : 90;
  for (let k = -span; k <= span; k++) {
    const i = ((hint || 0) + k % n + n * 2) % n;
    const dx = x - c[i].x, dy = y - c[i].y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD), point: c[best] };
};
HD.onTrack = function (x, y, hint) {
  const near = HD.nearest(x, y, hint);
  return near.dist <= HD.TRACK_WIDTH / 2 || HD.onShortcut(x, y);
};

// Item-box rows: three rows spanning the track, respawning after pickup.
HD.itemRows = function () {
  const rows = [];
  for (const frac of [0.13, 0.205, 0.36, 0.50, 0.66, 0.81]) {
    const i = Math.floor(frac * HD.CENTRE.length), p = HD.CENTRE[i], boxes = [];
    for (const off of [-64, -32, 0, 32, 64]) {
      boxes.push({ x: p.x + p.nx * off, y: p.y + p.ny * off, taken: 0, spin: off });
    }
    rows.push(boxes);
  }
  return rows;
};

// Boost pads: glowing chevron strips on the racing line. Rolling over one
// fires a short boost — the fast line through a corner is now a decision.
// (Positions are built per-circuit in HD.setTrack.)
HD.BOOST_PADS = []; HD.RAMPS = [];

// Harbour coins: arcs of gold tokens on and off the racing line. Each coin
// a kart holds adds a little top speed (max 10), so the greedy line pays.
HD.coinRows = function () {
  const coins = [];
  for (const [frac, lane] of [[0.06, 0], [0.16, -56], [0.26, 52], [0.36, 0],
      [0.47, -58], [0.57, 54], [0.68, 0], [0.78, -52], [0.88, 56], [0.96, 0]]) {
    for (let j = 0; j < 5; j++) {
      const i = Math.floor(((frac + j * 0.0045) % 1) * HD.CENTRE.length), p = HD.CENTRE[i];
      const cx = p.x + p.nx * lane, cy = p.y + p.ny * lane;
      coins.push({ x: cx, y: cy, hx: cx, hy: cy, taken: 0, spin: j * 0.7 + frac * 9 });
    }
  }
  return coins;
};
HD.setTrack(0);
HD.onBoostPad = function (x, y) {
  for (const pad of HD.BOOST_PADS) {
    const dx = x - pad.x, dy = y - pad.y;
    const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
    const across = -dx * Math.sin(pad.angle) + dy * Math.cos(pad.angle);
    if (Math.abs(along) < 52 && Math.abs(across) < 58) return pad;
  }
  return null;
};

// ---- scenery drawing -------------------------------------------------------
function poly(ctx, pts, fill) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
HD.poly = poly;

HD.drawWorld = function (ctx, cam, view, time) {
  time = time || 0;
  // harbour water with soft wave flecks (deterministic pattern, no RNG state)
  const PAL = HD.PALETTE; ctx.fillStyle = PAL.water; ctx.fillRect(cam.x - view.w, cam.y - view.h, view.w * 2, view.h * 2);
  ctx.fillStyle = PAL.water2;
  for (let gx = Math.floor((cam.x - view.w) / 130); gx < (cam.x + view.w) / 130; gx++) {
    for (let gy = Math.floor((cam.y - view.h) / 130); gy < (cam.y + view.h) / 130; gy++) {
      const h = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
      const fx = gx * 130 + (h - Math.floor(h)) * 80, fy = gy * 130 + ((h * 7) % 1) * 80;
      ctx.fillRect(fx, fy, 26, 4); ctx.fillRect(fx + 8, fy + 8, 15, 3);
    }
  }
  // sunset glitter: golden flecks that twinkle as the water moves
  for (let gx = Math.floor((cam.x - view.w) / 210); gx < (cam.x + view.w) / 210; gx++) {
    for (let gy = Math.floor((cam.y - view.h) / 210); gy < (cam.y + view.h) / 210; gy++) {
      const h = Math.sin(gx * 311.7 + gy * 127.1) * 24634.63;
      const fx = gx * 210 + (h - Math.floor(h)) * 150, fy = gy * 210 + ((h * 3) % 1) * 150;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.7 + h));
      ctx.globalAlpha = 0.5 * tw; ctx.fillStyle = PAL.glitter;
      ctx.fillRect(fx, fy, 30 * tw + 8, 4);
    }
  }
  ctx.globalAlpha = 1;
  // quay island the circuit sits on
  const S = v => v * SCALE;
  poly(ctx, [[140, 1080], [260, 420], [560, 90], [1120, 60], [1780, 300], [2280, 620], [2260, 1180], [1700, 1400], [620, 1400], [220, 1300]].map(([x,y])=>[S(x),S(y)]), PAL.quay);
  poly(ctx, [[190, 1060], [310, 460], [590, 140], [1100, 110], [1720, 340], [2210, 640], [2190, 1130], [1660, 1340], [640, 1340], [270, 1250]].map(([x,y])=>[S(x),S(y)]), PAL.quay2);

  // quay paving: soft slabs, seams, stains and painted dock markings so
  // the infield reads as a worked harbour apron, not a flat wash
  for (let gx = 0; gx < 12; gx++) for (let gy = 0; gy < 8; gy++) {
    ctx.fillStyle = (gx + gy) % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(120,90,50,0.065)';
    ctx.fillRect(180 + gx * 340, 120 + gy * 320, 340, 320);
    ctx.strokeStyle = PAL.night ? 'rgba(160,200,235,0.13)' : 'rgba(110,82,48,0.20)';
    ctx.lineWidth = 3; ctx.strokeRect(180 + gx * 340, 120 + gy * 320, 340, 320);
    const h = Math.sin(gx * 91.7 + gy * 157.3) * 43758.5, f = h - Math.floor(h);
    ctx.globalAlpha = 0.10 + f * 0.10;
    ctx.fillStyle = PAL.night ? '#0a1220' : '#6e5230';
    ctx.beginPath();
    ctx.ellipse(300 + gx * 340 + f * 180, 260 + gy * 320 + ((f * 7) % 1) * 140,
      46 + f * 70, 22 + f * 30, f * 3, 0, 7);
    ctx.fill(); ctx.globalAlpha = 1;
    if ((gx * 3 + gy) % 7 === 0) {  // faded painted bay numbers / arrows
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#f7d154';
      ctx.font = 'bold 54px Arial'; ctx.textAlign = 'center';
      ctx.fillText(String((gx + gy * 3) % 9 + 1), 350 + gx * 340, 300 + gy * 320);
      ctx.globalAlpha = 1;
    }
  }
  // asphalt grain + dark tyre-wear bands either side of the centreline
  for (let i = 0; i < HD.CENTRE.length; i += 3) {
    const p = HD.CENTRE[i], h = Math.sin(i * 127.1) * 43758.5, f = h - Math.floor(h);
    const off = (f - 0.5) * (HD.TRACK_WIDTH - 60);
    ctx.globalAlpha = 0.16; ctx.fillStyle = f > 0.5 ? '#ffffff' : '#0c1016';
    ctx.fillRect(p.x + p.nx * off, p.y + p.ny * off, 5, 3);
    ctx.globalAlpha = 1;
  }
  HD.drawProps(ctx, time);
  const c = HD.CENTRE, n = c.length, hw = HD.TRACK_WIDTH / 2;
  const ribbon = (half, fill) => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const p = c[i % n]; const x = p.x + p.nx * half, y = p.y + p.ny * half; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let i = n; i >= 0; i--) { const p = c[i % n]; ctx.lineTo(p.x - p.nx * half, p.y - p.ny * half); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  ribbon(hw + 26, '#8a6f4d');            // dock apron under the road
  ribbon(hw + 14, '#e8e3d8');            // pale edge line
  // red/white kerbs in alternating blocks
  for (let i = 0; i < n; i += 6) {
    const a = c[i], b = c[(i + 6) % n], fill = (i / 6) % 2 ? '#d64541' : '#f4f1e8';
    for (const side of [1, -1]) {
      poly(ctx, [
        [a.x + a.nx * hw * side, a.y + a.ny * hw * side],
        [b.x + b.nx * hw * side, b.y + b.ny * hw * side],
        [b.x + b.nx * (hw + 13) * side, b.y + b.ny * (hw + 13) * side],
        [a.x + a.nx * (hw + 13) * side, a.y + a.ny * (hw + 13) * side]
      ], fill);
    }
  }
  ribbon(hw, PAL.asphalt);                 // asphalt
  ribbon(hw - 34, PAL.worn);            // worn racing surface
  // centre dashes
  ctx.fillStyle = '#f7d154';
  for (let i = 0; i < n; i += 14) {
    const p = c[i];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle); ctx.fillRect(-16, -3, 32, 6); ctx.restore();
  }
  if (PAL.night) {
    // floodlit dock lamps + neon edge glow for the night circuit
    for (let i = 0; i < n; i += 26) {
      const p = c[i], side = (i / 26) % 2 ? 1 : -1;
      const lx = p.x + p.nx * (hw + 42) * side, ly = p.y + p.ny * (hw + 42) * side;
      const glow = 0.20 + 0.10 * Math.sin(time * 2.4 + i);
      ctx.globalAlpha = glow; ctx.fillStyle = '#57c7ff';
      ctx.beginPath(); ctx.arc(lx, ly, 74, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#dff4ff';
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#101826'; ctx.fillRect(lx - 3, ly, 6, 26);
    }
    ctx.globalAlpha = 0.5; ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const p = c[i % n]; const x = p.x + p.nx * (hw + 20), y = p.y + p.ny * (hw + 20); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  // painted direction arrows on corner entries
  for (const frac of [0.16, 0.27, 0.40, 0.60, 0.78, 0.95]) {
    const p = c[Math.floor(frac * n)];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff';
    poly(ctx, [[34, 0], [2, -30], [2, -12], [-30, -12], [-30, 12], [2, 12], [2, 30]], '#ffffff');
    ctx.globalAlpha = 1; ctx.restore();
  }
  // boost pads: dark plate, pulsing cyan chevrons pointing down-track
  for (const pad of HD.BOOST_PADS) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(8,30,44,0.92)'; ctx.fillRect(-52, -58, 104, 116);
    ctx.strokeStyle = '#57c7ff'; ctx.lineWidth = 4; ctx.strokeRect(-52, -58, 104, 116);
    for (let i = 0; i < 3; i++) {
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(time * 5 - i * 0.9));
      ctx.globalAlpha = pulse; ctx.fillStyle = '#57c7ff';
      const ox = -34 + i * 34;
      poly(ctx, [[ox + 22, 0], [ox - 6, -38], [ox - 6, -16], [ox + 8, 0], [ox - 6, 16], [ox - 6, 38]], '#57c7ff');
    }
    ctx.globalAlpha = 1; ctx.restore();
  }
  // jump ramps: striped launch wedges across the racing line
  for (const ramp of HD.RAMPS || []) {
    ctx.save(); ctx.translate(ramp.x, ramp.y); ctx.rotate(ramp.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-40, -88, 92, 176);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#f7d154' : '#1d2733'; ctx.fillRect(-44 + i * 18, -84, 18, 168); }
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center';
    ctx.fillText('▲▲', 0, 10);
    ctx.restore();
  }
  if (PAL.aurora) {
    // aurora ribbons reflected over the fjord + starfield sparkle
    for (let band = 0; band < 3; band++) {
      ctx.globalAlpha = 0.22 - band * 0.05;
      ctx.fillStyle = ['#3dffb0', '#57c7ff', '#c77dff'][band];
      ctx.beginPath();
      for (let x = cam.x - view.w; x <= cam.x + view.w; x += 90) {
        const y = cam.y - view.h + 90 + band * 74 + Math.sin(x * 0.0022 + time * 0.7 + band * 2) * 64;
        x === cam.x - view.w ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let x = cam.x + view.w; x >= cam.x - view.w; x -= 90) {
        const y = cam.y - view.h + 210 + band * 74 + Math.sin(x * 0.0022 + time * 0.7 + band * 2) * 64;
        ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // shortcut plank bridge over the water gap
  const s = HD.SHORTCUT, ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
  ctx.save(); ctx.translate((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2); ctx.rotate(ang);
  const bl = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  ctx.fillStyle = '#9c7648'; ctx.fillRect(-bl / 2, -s.halfWidth, bl, s.halfWidth * 2);
  ctx.fillStyle = '#b08654';
  for (let x = -bl / 2; x < bl / 2; x += 26) ctx.fillRect(x, -s.halfWidth, 12, s.halfWidth * 2);
  ctx.fillStyle = '#f7d154'; ctx.fillRect(-bl / 2, -s.halfWidth, bl, 6); ctx.fillRect(-bl / 2, s.halfWidth - 6, bl, 6);
  ctx.restore();

  // start/finish chequer line at sample 0
  const p0 = HD.START;
  ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(p0.angle);
  for (let r = 0; r < 8; r++) for (let col = 0; col < 2; col++) {
    ctx.fillStyle = (r + col) % 2 ? '#16181d' : '#ffffff';
    ctx.fillRect(-14 + col * 14, -hw + r * (HD.TRACK_WIDTH / 8), 14, HD.TRACK_WIDTH / 8);
  }
  ctx.restore();
  // start gantry: posts, banner beam and pennant bunting over the line
  ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(p0.angle);
  ctx.fillStyle = '#274b63';
  ctx.fillRect(-10, -hw - 46, 20, 34); ctx.fillRect(-10, hw + 12, 20, 34);
  ctx.globalAlpha = 0.82; ctx.fillStyle = '#f7d154'; ctx.fillRect(-9, -hw - 52, 18, (hw + 52) * 2); ctx.globalAlpha = 1;
  ctx.fillStyle = '#1d2733'; ctx.font = 'bold 19px Arial'; ctx.textAlign = 'center';
  ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('HARBOR DRIFT', 0, 10); ctx.restore();
  const flagCols = ['#d64541', '#f7d154', '#2e7fb8', '#3f9e6e', '#e07b39'];
  for (let i = 0; i < 12; i++) {
    const fy = -hw + (i + 0.5) * (HD.TRACK_WIDTH / 12);
    const sag = Math.sin((i + 0.5) / 12 * Math.PI) * 16;
    poly(ctx, [[26 + sag, fy - 11], [26 + sag, fy + 11], [52 + sag, fy]], flagCols[i % 5]);
  }
  ctx.restore();
};

// Containers, cranes, lighthouse, boats — placed clear of the racing surface.
HD.drawProps = function (ctx, time) {
  time = time || 0;
  ctx.save(); ctx.scale(SCALE, SCALE);
  const box = (x, y, w, h, ang, fill, label) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
    ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    for (let i = -w / 2 + 12; i < w / 2 - 6; i += 18) ctx.fillRect(i, -h / 2 + 5, 6, h - 10);
    if (label) { ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.fillText(label, 0, 7); }
    ctx.restore();
  };
  box(760, 760, 190, 74, 0.12, '#c94f42', 'HARBOR');
  box(980, 860, 190, 74, -0.08, '#2e7fb8', 'DRIFT');
  box(760, 880, 170, 70, 0.05, '#e0a32e', 'KART-8');
  box(1500, 820, 200, 76, 0.3, '#3f9e6e', 'QUAY 7');
  box(1700, 950, 180, 72, -0.15, '#7a5fb0', 'TURBO');
  box(560, 620, 160, 66, 0.5, '#2e7fb8', 'PIER');
  box(1320, 950, 180, 72, 0.02, '#c94f42', 'OIL? NO');
  // harbour warehouses with pitched roofs and lit windows (infield)
  for (const [x, y, w, h, ang, roof] of [[1240, 790, 260, 130, 0.04, '#8a4a3a'],
      [1580, 1010, 260, 130, -0.10, '#3a5a74'], [620, 980, 240, 120, 0.14, '#74603a']]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(-w / 2 + 8, -h / 2 + 10, w, h);
    ctx.fillStyle = '#e8e0cc'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = roof; ctx.fillRect(-w / 2, -h / 2, w, h / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-w / 2, -6, w, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = HD.PALETTE.night ? '#ffd94d' : '#9fd8ef';
    for (let i = 0; i < 6; i++) ctx.fillRect(-w / 2 + 18 + i * (w - 36) / 6, h / 2 - 34, 22, 20);
    ctx.restore();
  }
  // stacked crates and barrels around the container yard
  for (const [x, y] of [[880, 760], [920, 800], [1080, 900], [1420, 760], [1760, 880], [700, 700]]) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 22, y - 18, 52, 52);
    ctx.fillStyle = '#b08654'; ctx.fillRect(x - 26, y - 26, 52, 52);
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 4; ctx.strokeRect(x - 26, y - 26, 52, 52);
    ctx.beginPath(); ctx.moveTo(x - 26, y - 26); ctx.lineTo(x + 26, y + 26);
    ctx.moveTo(x + 26, y - 26); ctx.lineTo(x - 26, y + 26); ctx.stroke();
  }
  for (const [x, y, col] of [[840, 840, '#2e7fb8'], [876, 852, '#d64541'], [1520, 900, '#3f9e6e'], [1556, 912, '#e0a32e']]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.stroke();
  }
  // quay lamp posts (lit at night, fixtures by day)
  for (const [x, y] of [[480, 900], [900, 1060], [1500, 1120], [1960, 700], [1760, 420], [980, 380], [520, 460]]) {
    if (HD.PALETTE.night) {
      ctx.globalAlpha = 0.18 + 0.06 * Math.sin(time * 2.6 + x);
      ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(x, y, 66, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#274b63'; ctx.fillRect(x - 3, y - 4, 6, 30);
    ctx.fillStyle = HD.PALETTE.night ? '#ffd94d' : '#e8e3d8';
    ctx.beginPath(); ctx.arc(x, y - 8, 9, 0, 7); ctx.fill();
  }
  // gantry crane over the infield
  ctx.strokeStyle = '#274b63'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(1020, 900); ctx.lineTo(1020, 660); ctx.lineTo(1480, 660); ctx.lineTo(1480, 900); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(1330, 660); ctx.lineTo(1330, 740); ctx.stroke();
  box(1330, 778, 130, 56, 0, '#e0a32e', 'LIFT');
  // grandstand with a crowd near the start straight
  ctx.save(); ctx.translate(1180, 1370);
  ctx.fillStyle = '#274b63'; ctx.fillRect(-260, -46, 520, 92);
  ctx.fillStyle = '#f7d154'; ctx.fillRect(-260, -46, 520, 12);
  const crowdCols = ['#d64541', '#f2c230', '#2e7fb8', '#3f9e6e', '#e8e3d8', '#e07b39'];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 34; i++) {
    const h = Math.sin(i * 91.7 + r * 47.3) * 1000;
    ctx.fillStyle = crowdCols[Math.abs(Math.floor(h)) % 6];
    const bob = Math.sin(time * 4 + i * 0.7 + r) * 2.5;
    ctx.beginPath(); ctx.arc(-244 + i * 14.6, -20 + r * 19 + bob, 5.2, 0, 7); ctx.fill();
  }
  ctx.restore();
  // palm trees dotted around the quay
  for (const [x, y] of [[420, 1180], [2050, 1050], [1900, 420], [700, 1080], [1150, 300], [330, 560]]) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(8, 10, 30, 16, 0.5, 0, 7); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.4;
      ctx.strokeStyle = i % 2 ? '#2e8b57' : '#3f9e6e'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(a) * 26, Math.sin(a) * 26, Math.cos(a) * 46, Math.sin(a) * 46 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a6f4d'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
    ctx.restore();
  }
  // bobbing channel buoys in the harbour
  for (const [x, y] of [[140, 420], [2380, 900], [900, 1480], [2100, 160], [120, 1250]]) {
    const bob = Math.sin(time * 2.2 + x) * 5;
    ctx.save(); ctx.translate(x, y + bob);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 6, 26 + Math.sin(time * 2.2 + x) * 4, 10, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d64541'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-15, -4, 30, 8);
    ctx.fillStyle = '#f7d154'; ctx.beginPath(); ctx.arc(0, -14, 5, 0, 7); ctx.fill();
    ctx.restore();
  }
  // lighthouse on the north point
  ctx.save(); ctx.translate(820, 130);
  ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.fill();
  ctx.fillStyle = '#d64541'; ctx.beginPath(); ctx.arc(0, 0, 32, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7d154'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
  // rotating light beam sweeping the harbour
  const beamA = time * 0.55;
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffe9a8';
  poly(ctx, [[0, 0], [Math.cos(beamA - 0.10) * 560, Math.sin(beamA - 0.10) * 560],
             [Math.cos(beamA + 0.10) * 560, Math.sin(beamA + 0.10) * 560]], '#ffe9a8');
  ctx.globalAlpha = 1;
  ctx.restore();
  // gulls wheeling over the water
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const gx = 300 + ((time * 34 + i * 420) % 2000), gy = 130 + Math.sin(time * 0.9 + i * 2.1) * 46 + i * 26;
    const flap = Math.sin(time * 7 + i * 1.8) * 7;
    ctx.beginPath();
    ctx.moveTo(gx - 15, gy + flap); ctx.quadraticCurveTo(gx - 5, gy - 6, gx, gy);
    ctx.quadraticCurveTo(gx + 5, gy - 6, gx + 15, gy + flap);
    ctx.stroke();
  }
  // v10 living harbour: cargo ship under way + swinging crane load + ember drift
  {
    const sx = 180 + ((time * 26) % 2150), sy = 90 + Math.sin(time * 0.4) * 14;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.03);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-190, 26); ctx.quadraticCurveTo(-90, 44, 40, 30); ctx.stroke();
    poly(ctx, [[-170, 0], [-120, -34], [150, -30], [195, 0], [150, 30], [-120, 34]], '#22384c');
    ctx.fillStyle = '#e8e3d8'; ctx.fillRect(96, -52, 52, 40);
    ctx.fillStyle = '#57c7ff'; for (let i=0;i<3;i++) ctx.fillRect(104+i*15, -44, 9, 9);
    for (const [cx, col] of [[-130,'#c94f42'],[-52,'#2e7fb8'],[26,'#e0a32e']]) { ctx.fillStyle = col; ctx.fillRect(cx, -30, 70, 34); ctx.strokeStyle='rgba(0,0,0,0.35)'; ctx.lineWidth=3; ctx.strokeRect(cx,-30,70,34); }
    ctx.fillStyle = '#f7d154'; ctx.font = 'bold 17px Arial'; ctx.textAlign='center'; ctx.fillText('SS DRIFT', -10, 22);
    ctx.restore();
    const swing = Math.sin(time * 0.7) * 46;
    ctx.strokeStyle = '#274b63'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(1250, 660); ctx.lineTo(1250 + swing, 745); ctx.stroke();
    box(1250 + swing, 772, 120, 50, swing * 0.0012, '#3f9e6e', 'CARGO');
    if (HD.PALETTE.volcano) {
      for (let i = 0; i < 42; i++) {
        const ex = (i * 173 + time * 60) % 2450, ey = (i * 211 + time * 130) % 1500;
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 3 + i);
        ctx.fillStyle = i % 3 ? '#ff7a2e' : '#f7d154';
        ctx.beginPath(); ctx.arc(ex, ey, 3.4, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,90,30,0.20)'; ctx.beginPath(); ctx.ellipse(1250, 760, 420, 190, 0, 0, 7); ctx.fill();
    }
  }
  // moored boats in the water
  for (const [x, y, a, col] of [[180, 760, 0.4, '#e8e3d8'], [2280, 420, -0.5, '#f7d154'], [1200, 1440, 0.1, '#e8e3d8'], [240, 180, 0.9, '#d64541']]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    poly(ctx, [[-70, 0], [-40, -22], [55, -18], [78, 0], [55, 18], [-40, 22]], col);
    ctx.fillStyle = '#274b63'; ctx.fillRect(-18, -13, 36, 26);
    ctx.restore();
  }
  // tyres stacks at corner exits
  for (const [x, y] of [[2180, 760], [420, 300], [1960, 1240], [260, 1080]]) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e8' : '#d64541';
      ctx.beginPath(); ctx.arc(x + i * 30 - 30, y, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#22262e'; ctx.beginPath(); ctx.arc(x + i * 30 - 30, y, 8, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
};

HD.onRamp = function (x, y) {
  for (const r of HD.RAMPS || []) {
    const dx = x - r.x, dy = y - r.y;
    const along = dx * Math.cos(r.angle) + dy * Math.sin(r.angle);
    const across = -dx * Math.sin(r.angle) + dy * Math.cos(r.angle);
    if (Math.abs(along) < 46 && Math.abs(across) < 84) return r;
  }
  return null;
};
