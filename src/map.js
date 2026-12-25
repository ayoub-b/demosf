// The paper map: the small one that turns with you, and the big one you can drag.
import { PHONE } from './device.js';
import { PLACES } from './words.js';
const COL = { sea: '#a9cfe0', green: '#c3d9a4', plaza: '#e6d8bd', pitch: '#b0d192', dirt: '#e2d8c4', parking: '#dcd8ce', pool: '#8fc8dc' };
export class Maps {
  constructor(city) { this.city = city; this.work = this.build(); }
  /** Draws the map in slices of a few milliseconds, so that nothing stutters; finish(1e9) does it all at once. */
  finish(ms) { const t = performance.now(); while (this.work) { if (this.work.next().done) this.work = null; if (performance.now() - t > ms) break; } return !this.work; }
  *build() {
    const city = this.city, add = (p, r) => { for (let i = 0; i < r.length; i += 2) i ? p.lineTo(r[i], r[i + 1]) : p.moveTo(r[0], r[1]); p.closePath(); };
    this.areas = []; for (const k of Object.keys(COL)) if (city.ground[k]) { const p = new Path2D(); for (const q of city.ground[k]) for (const r of q) add(p, r); this.areas.push([COL[k], p]); yield; }
    this.houses = []; for (let i = 0; i < city.buildings.length; i += 250) { const p = new Path2D(); for (const b of city.buildings.slice(i, i + 250)) for (const r of b.rings) add(p, r); this.houses.push(p); yield; }
    this.roads = []; for (const k of [6, 5, 4, 3, 2, 1, 0]) { const p = new Path2D(); let w = 0, n = 0; for (const e of city.edges) if (e.kind === k) { for (let i = 0; i < e.pts.length; i += 2) i ? p.lineTo(e.pts[i], e.pts[i + 1]) : p.moveTo(e.pts[0], e.pts[1]); w += e.w; n++; } this.roads.push([p, w / n]); yield; }
    this.tram = new Path2D(); for (const t of city.trams) for (let i = 0; i < t.pts.length; i += 2) i ? this.tram.lineTo(t.pts[i], t.pts[i + 1]) : this.tram.moveTo(t.pts[0], t.pts[1]);
    const [x0, z0, x1, z1] = city.bounds; this.x0 = x0; this.z0 = z0; const s = this.s = PHONE ? .45 : .8, c = document.createElement('canvas'); c.width = (x1 - x0) * s; c.height = (z1 - z0) * s; const g = c.getContext('2d'); g.scale(s, s); g.translate(-x0, -z0); for (const _ of this.steps(g, s)) yield; this.sheet = c;
  }
  paint(g, s) { for (const _ of this.steps(g, s)); }
  *steps(g, s) { const [x0, z0, x1, z1] = this.city.bounds; g.fillStyle = '#f0ebdf'; g.fillRect(x0, z0, x1 - x0, z1 - z0); for (const [c, p] of this.areas) { g.fillStyle = c; g.fill(p, 'evenodd'); yield; } if (s > .2) for (const p of this.houses) { g.fillStyle = '#d9cfbb'; g.fill(p, 'evenodd'); yield; } g.lineCap = g.lineJoin = 'round'; for (let i = 0; i < 7; i++) { const [p, w] = this.roads[i]; if (s < .3 && i < 3) continue; g.strokeStyle = i < 2 ? '#e8dfcb' : '#fff'; g.lineWidth = Math.max(w, (i > 4 ? 2.4 : i > 3 ? 1.6 : .9) / s); g.stroke(p); yield; } g.strokeStyle = '#c4211d'; g.lineWidth = Math.max(2.4, 1.6 / s); g.stroke(this.tram); }
  route(g, r, s) { if (!r) return; g.beginPath(); for (let i = 0; i < r.pts.length; i += 2) i ? g.lineTo(r.pts[i], r.pts[i + 1]) : g.moveTo(r.pts[0], r.pts[1]); g.strokeStyle = '#1b62b8'; g.lineWidth = 5 / s; g.stroke(); }
  arrow(g, x, z, yaw, s) { g.save(); g.translate(x, z); g.rotate(yaw); g.scale(1 / s, 1 / s); g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fillStyle = '#c4211d'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore(); }
  size(c) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth * d | 0, h = c.clientHeight * d | 0; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return d; }
  mini(c, b, route, target, reached, cat) {
    if (!this.sheet) return;
    const d = this.size(c), g = c.getContext('2d'), s = .52 * d * c.clientWidth / 148; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height * .62); g.rotate(-b.yaw); g.scale(s, s); g.translate(-b.x, -b.z); g.drawImage(this.sheet, this.x0, this.z0, this.sheet.width / this.s, this.sheet.height / this.s); this.route(g, route, s / d); const R = c.width / s;
    for (const p of PLACES) if (Math.hypot(p.x - b.x, p.z - b.z) < R) { g.beginPath(); g.arc(p.x, p.z, 6 * d / s, 0, 7); g.fillStyle = reached.has(p.id) ? '#0f4c97' : '#fff'; g.fill(); g.strokeStyle = '#0f4c97'; g.lineWidth = 2.5 * d / s; g.stroke(); } if (target) { g.beginPath(); g.arc(target.x, target.z, 7 * d / s, 0, 7); g.fillStyle = '#c4211d'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * d / s; g.stroke(); } if (cat) { const u = d / s; g.save(); g.translate(cat.x, cat.z); g.rotate(b.yaw); g.scale(u, u); g.fillStyle = '#d97a1e'; g.beginPath(); g.arc(0, 1, 5.5, 0, 7); g.moveTo(-5.4, 0); g.lineTo(-4.6, -8); g.lineTo(-.6, -4); g.moveTo(5.4, 0); g.lineTo(4.6, -8); g.lineTo(.6, -4); g.fill(); g.restore(); } this.arrow(g, b.x, b.z, b.yaw, s / d);
  }
  open(c, b, st, pick) { // st: {route, target, reached, lang}
    this.c = c; this.b = b; this.st = st; this.pick = pick; this.v = { x: -215, z: -220, s: Math.min(c.clientWidth / 2350, c.clientHeight / 2600) }; const P = new Map(), V = this.v; let moved = 0, gap = 0;
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; gap = 0; };
    c.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY], k = P.size; V.x -= (n[0] - o[0]) / V.s / k; V.z -= (n[1] - o[1]) / V.s / k; moved += Math.hypot(n[0] - o[0], n[1] - o[1]); P.set(e.pointerId, n); if (k === 2) { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) this.zoom(d / gap); gap = d; } this.draw(); };
    c.onpointerup = c.onpointercancel = e => { P.delete(e.pointerId); if (moved < 6 && e.type === 'pointerup') { let best = null, D = 30; for (const p of PLACES) { const [x, y] = this.at(p.x, p.z), d = Math.hypot(x - e.offsetX, y - e.offsetY); if (d < D) { D = d; best = p; } } if (best) this.pick(best.id); } };
    c.onwheel = e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0015), e.offsetX, e.offsetY); }; this.draw();
  }
  at(x, z) { const V = this.v; return [(x - V.x) * V.s + this.c.clientWidth / 2, (z - V.z) * V.s + this.c.clientHeight / 2]; }
  zoom(k, x = this.c.clientWidth / 2, y = this.c.clientHeight / 2) { const V = this.v, n = Math.max(.12, Math.min(4, V.s * k)), X = x - this.c.clientWidth / 2, Y = y - this.c.clientHeight / 2; V.x += X / V.s - X / n; V.z += Y / V.s - Y / n; V.s = n; this.draw(); }
  draw() {
    if (this.q) return; this.q = requestAnimationFrame(() => { this.q = 0; const c = this.c; if (!c?.isConnected) return; const d = this.size(c), g = c.getContext('2d'), V = this.v, { route, target, reached, lang } = this.st, s = V.s * d; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e4dfd3'; g.fillRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, c.width / 2 - V.x * s, c.height / 2 - V.z * s); this.paint(g, V.s); this.route(g, route, V.s); this.arrow(g, this.b.x, this.b.z, this.b.yaw, V.s);
      g.setTransform(d, 0, 0, d, 0, 0); g.font = '600 14px Alexandria,sans-serif'; g.textBaseline = 'middle'; const used = []; if (target) { const [x, y] = this.at(target.x, target.z); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#c4211d'; g.fill(); }
      for (const p of PLACES) { const [x, y] = this.at(p.x, p.z), w = g.measureText(p[lang]).width; g.beginPath(); g.roundRect(x - 8, y - 8, 16, 16, 4); g.fillStyle = reached.has(p.id) ? '#0f4c97' : '#fff'; g.strokeStyle = '#0f4c97'; g.lineWidth = 3; g.fill(); g.stroke(); const opt = [[x + 14, y], [x - 14 - w, y], [x - w / 2, y + 20], [x - w / 2, y - 20]].find(([a, b]) => a > 4 && a + w < c.clientWidth - 4 && !used.some(u => a < u[0] + u[2] + 6 && a + w > u[0] - 6 && Math.abs(b - u[1]) < 18)); if (!opt) continue; used.push([opt[0], opt[1], w]); g.lineWidth = 4; g.strokeStyle = 'rgba(251,250,246,.95)'; g.lineJoin = 'round'; g.textAlign = 'left'; g.strokeText(p[lang], ...opt); g.fillStyle = '#14253b'; g.fillText(p[lang], ...opt); } });
  }
}
