// Recording Canvas2D stub shared by screenshot.mjs and record.mjs: captures
// the game's real draw commands as JSON for the Python rasterisers.
export function makeCtx(commands) {
  let m = [1, 0, 0, 1, 0, 0]; // a c e / b d f
  const stack = [];
  const pt = (x, y) => [Math.round((m[0] * x + m[2] * y + m[4]) * 10) / 10,
                        Math.round((m[1] * x + m[3] * y + m[5]) * 10) / 10];
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px Arial',
    textAlign: 'left', globalAlpha: 1, _path: [],
    save() { stack.push({ m: m.slice(), f: this.fillStyle, s: this.strokeStyle, lw: this.lineWidth, font: this.font, ta: this.textAlign, ga: this.globalAlpha }); },
    restore() { const s = stack.pop(); if (!s) return; m = s.m; this.fillStyle = s.f; this.strokeStyle = s.s; this.lineWidth = s.lw; this.font = s.font; this.textAlign = s.ta; this.globalAlpha = s.ga; },
    translate(x, y) { m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]; },
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, -m[0] * s + m[2] * c, -m[1] * s + m[3] * c, m[4], m[5]]; },
    scale(x, y) { m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; },
    setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; },
    beginPath() { this._path = []; },
    moveTo(x, y) { this._path.push(['M', pt(x, y)]); this._local = [x, y]; },
    lineTo(x, y) { this._path.push(['L', pt(x, y)]); this._local = [x, y]; },
    closePath() { this._path.push(['Z']); },
    arc(x, y, r, a0, a1) {
      // append arc points to the current path (rounded panels, gauges)
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * i / steps;
        this._path.push([i === 0 && this._path.length === 0 ? 'M' : 'L',
          pt(x + Math.cos(a) * r, y + Math.sin(a) * r)]);
      }
    },
    quadraticCurveTo(cx, cy, x, y) {
      const last = this._path.length ? this._path[this._path.length - 1][1] : pt(cx, cy);
      // invert current transform roughly by sampling in local space from stored start
      const start = this._local || [cx, cy];
      for (let i = 1; i <= 14; i++) {
        const t = i / 14, u = 1 - t;
        const px = u * u * start[0] + 2 * u * t * cx + t * t * x;
        const py = u * u * start[1] + 2 * u * t * cy + t * t * y;
        this._path.push(['L', pt(px, py)]);
      }
      this._local = [x, y];
    },
    ellipse(x, y, rx, ry, rot, a0, a1) {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * i / steps;
        const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry;
        const px = x + lx * Math.cos(rot) - ly * Math.sin(rot);
        const py = y + lx * Math.sin(rot) + ly * Math.cos(rot);
        this._path.push([i === 0 ? 'M' : 'L', pt(px, py)]);
      }
      this._path.push(['Z']);
    },
    roundRect(x,y,w,h,r){const pts=[[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]];
      pts.forEach(([px,py],i)=>this._path.push([i?'L':'M',pt(px,py)]));this._path.push(['Z']);},
    fill() { commands.push({ t: 'fill', path: this._path, style: this.fillStyle, alpha: this.globalAlpha }); },
    stroke() {
      const scale = Math.hypot(m[0], m[1]);
      commands.push({ t: 'stroke', path: this._path, style: this.strokeStyle, width: this.lineWidth * scale, alpha: this.globalAlpha });
    },
    fillRect(x, y, w, h) {
      const pts = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)];
      commands.push({ t: 'poly', pts, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      const pts = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h), pt(x, y)];
      const scale = Math.hypot(m[0], m[1]);
      commands.push({ t: 'line', pts, style: this.strokeStyle, width: this.lineWidth * scale, alpha: this.globalAlpha });
    },
    fillText(text, x, y) {
      const size = parseFloat((this.font.match(/(\d+(?:\.\d+)?)px/) || [0, 10])[1]);
      const scale = Math.hypot(m[0], m[1]);
      const angle = Math.atan2(m[1], m[0]);
      commands.push({ t: 'text', text: String(text), at: pt(x, y), size: size * scale, bold: /bold/.test(this.font), style: this.fillStyle, align: this.textAlign, angle, alpha: this.globalAlpha });
    },
    measureText(text) {
      const size = parseFloat((this.font.match(/(\d+(?:\.\d+)?)px/) || [0, 10])[1]);
      return { width: String(text).length * size * 0.60 };
    }
  };
  return ctx;
}

