// Cars, vans, taxis, buses and trams. Bodies are filleted boxes pulled into shape by profile curves;
// windows, lamps, seams and grilles are worked out per pixel, so they stay sharp however close the rider gets.
import * as THREE from 'three';
const PI = Math.PI, { lerp, smoothstep: ss, clamp } = THREE.MathUtils;
const K = { body: 0, cabin: 1, dark: 2, metal: 3, chrome: 4, lamp: 5, tail: 6, print: 7, coach: 8 };

/** Smoothed reading of a table [[x, y], …]. */
const table = t => { const f = x => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t.at(-1)[1]; }; return x => { let s = 0; for (let i = -3; i <= 3; i++) s += f(x + i * .035); return s / 7; }; };

class Mesh3 { // gathers indexed pieces, each with a kind, a colour and up to two numbers for the shader
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.q = []; this.w = []; this.i = []; }
  add(g, kind, color = '#fff', m = null, spin = 0, q = null) {
    if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, o = this.k.length, c = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r, c.g, c.b); this.k.push(kind); this.w.push(spin); if (q) this.q.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); else this.q.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0, 0); }
    if (g.index) for (const i of g.index.array) this.i.push(o + i); else for (let i = 0; i < P.count; i++) this.i.push(o + i); return this;
  }
  box(w, h, d, kind, color, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), kind, color, at(x, y, z, rx, ry, rz)); }
  build() { const g = new THREE.BufferGeometry(), a = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); a('position', this.p, 3); a('normal', this.n, 3); a('color', this.c, 3); a('aKind', this.k, 1); a('aQ', this.q, 3); a('aWheel', this.w, 1); g.setIndex(this.i); return g; }
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

/** A box with rounded edges, nx·ny·nz cells, whose corners are shared so that light runs smoothly over it. f moves each point; r is the rounding on each axis (of 1). */
function filleted(nx, ny, nz, r, f, skip = []) {
  const id = new Map(), p = [], q = [], ix = [], put = (a, b, c) => {
    const k = a.toFixed(4) + b.toFixed(4) + c.toFixed(4); let i = id.get(k); if (i !== undefined) return i; const v = [a, b, c], d = v.map((x, j) => Math.max(0, Math.abs(x) - (1 - r[j])) / r[j]), l = Math.hypot(...d) || 1, m = Math.max(...d) || 1;
    const e = v.map((x, j) => d[j] ? Math.sign(x) * (1 - r[j] + r[j] * d[j] * m / l) : x); id.set(k, i = p.length / 3); p.push(...f(...e)); q.push(...e); return i; };
  const line = (n, rr) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, e = Math.min(.45, 3 / n) * 2; o.push(Math.abs(t) > 1 - e ? Math.sign(t) * (1 - rr * (1 - Math.abs(t)) / e) : t / (1 - e) * (1 - rr)); } return o; }, X = line(nx, r[0]), Y = line(ny, r[1]), Z = line(nz, r[2]);
  const face = (A, B, fn, flip) => { for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) { const a = put(...fn(A[i], B[j])), b = put(...fn(A[i + 1], B[j])), c = put(...fn(A[i + 1], B[j + 1])), d = put(...fn(A[i], B[j + 1])); flip ? ix.push(a, c, b, a, d, c) : ix.push(a, b, c, a, c, d); } };
  face(X, Y, (a, b) => [a, b, 1]); face(X, Y, (a, b) => [a, b, -1], 1); face(Z, Y, (c, b) => [1, b, c], 1); face(Z, Y, (c, b) => [-1, b, c]); face(X, Z, (a, c) => [a, 1, c], 1); if (!skip.includes('bottom')) face(X, Z, (a, c) => [a, -1, c]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return [g, q];
}

function wheel(m, x, y, z, R, W, idx, lod, style) {
  const s = Math.sign(x), n = [30, 16, 10][lod], turn = new THREE.Matrix4().makeRotationZ(-PI / 2 * s).setPosition(x, y, z), T = (g, k, c) => m.add(g, k, c, turn, idx), h = W / 2, r = R * .66, L = (pts, k, c) => T(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), k, c);
  L([[r, -h * .8], [R - .03, -h], [R - .008, -h * .82], [R, -h * .5], [R, h * .5], [R - .008, h * .82], [R - .03, h], [r + .02, h * .86], [r, h * .7]], K.dark, '#141414');
  L([[r, h * .74], [r - .012, h * .8], [r - .02, h * .6], [r - .03, -h * .2]], K.metal, '#b8bcbf'); L([[r - .02, -h * .1], [.001, -h * .1]].reverse(), K.dark, '#232425'); if (lod > 1) { L([[.001, h * .6], [r, h * .55]], K.metal, '#9a9ea1'); return; }
  if (style === 'steel') { L([[.001, h * .5], [r * .28, h * .5], [r * .36, h * .3], [r * .62, h * .34], [r * .9, h * .1], [r * .98, h * .62]], K.dark, '#2b2c2d'); if (!lod) for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; T(new THREE.CylinderGeometry(.021, .021, .01, 8).applyMatrix4(at(Math.cos(a) * r * .74, h * .27, Math.sin(a) * r * .74)), K.dark, '#060606'); } return; }
  if (style === 'cap') { L([[.001, h * .86], [r * .3, h * .84], [r * .7, h * .66], [r * .97, h * .7]], K.metal, '#aeb2b5'); if (!lod) for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; T(new THREE.BoxGeometry(.018, .012, .05).applyMatrix4(at(Math.cos(a) * r * .72, h * .7, Math.sin(a) * r * .72, 0, -a + PI / 2, 0)), K.dark, '#1c1c1c'); } return; }
  L([[.001, h * .62], [r * .2, h * .6], [r * .24, h * .35]], K.metal, '#a4a8ab'); const N = style === 'five' ? 5 : 7; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI; for (const d of N === 5 ? [-.16, .16] : [0]) { const g = new THREE.BoxGeometry(r * .84, h * .36, N === 5 ? .026 : .045, 3, 1, 1), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const t = P.getX(j) / (r * .84) + .5; P.setY(j, P.getY(j) + h * (.42 + .16 * t * t)); P.setZ(j, P.getZ(j) * (1.25 - .3 * t)); } g.computeVertexNormals(); T(g.applyMatrix4(at(r * .5, 0, 0)).applyMatrix4(at(0, 0, 0, 0, a + d, 0)), K.metal, '#bfc3c6'); } }
  if (!lod) L([[.001, 0], [r * .62, 0], [r * .62, -.012]].reverse(), K.metal, '#77706a');
}

/** Everything that makes one model of car. z runs from the nose (-) to the tail (+). */
export const MODELS = {
  sedan: { L: 4.34, W: 1.74, H: 1.52, R: .315, ax: [-1.36, 1.27], top: [[-2.17, .72], [-1.95, .82], [-1.5, .9], [-.95, .965], [.2, .985], [1.3, 1.0], [1.9, 1.02], [2.17, .98]], cab: [-1.12, 1.66, -.36, 1.0], wb: .775, wt: .585, nose: .1, win: [-.80, .02, .60, .80], rim: 'cap', lampY: [.60, .78] },
  hatch: { L: 3.92, W: 1.70, H: 1.50, R: .30, ax: [-1.22, 1.24], top: [[-1.96, .70], [-1.75, .81], [-1.35, .90], [-.9, .965], [.3, .985], [1.2, 1.01], [1.96, 1.02]], cab: [-1.08, 1.93, -.33, 1.60], wb: .765, wt: .585, nose: .1, win: [-.80, -.04, .50, .74], rim: 'five', lampY: [.58, .77] },
  box: { L: 3.70, W: 1.57, H: 1.40, R: .28, ax: [-1.18, 1.24], top: [[-1.85, .70], [-1.74, .76], [-1.3, .84], [-.86, .895], [.3, .92], [1.3, .94], [1.85, .93]], cab: [-.98, 1.76, -.40, 1.36], wb: .715, wt: .575, nose: .04, win: [-.80, -.04, .50, .72], rim: 'steel', bump: 1, lampY: [.56, .70] },
  van: { L: 4.24, W: 1.80, H: 1.82, R: .32, ax: [-1.38, 1.30], top: [[-2.12, .78], [-1.95, .90], [-1.6, 1.0], [-1.15, 1.08], [.5, 1.09], [2.12, 1.10]], cab: [-1.36, 2.10, -.72, 1.98], wb: .81, wt: .70, nose: .12, win: [-.84, -.22, .38, .80], rim: 'cap', lampY: [.66, .88] },
  suv: { L: 4.34, W: 1.82, H: 1.68, R: .355, ax: [-1.36, 1.30], top: [[-2.17, .86], [-1.98, .97], [-1.5, 1.04], [-1.0, 1.09], [.3, 1.11], [1.3, 1.13], [2.17, 1.12]], cab: [-1.12, 2.10, -.42, 1.62], wb: .81, wt: .635, nose: .08, win: [-.80, -.04, .50, .74], rim: 'five', clad: 1, lift: .06, lampY: [.72, .90] },
  lodgy: { L: 4.50, W: 1.76, H: 1.68, R: .32, ax: [-1.42, 1.39], top: [[-2.25, .76], [-2.12, .88], [-1.75, .97], [-1.2, 1.03], [.5, 1.05], [2.25, 1.06]], cab: [-1.42, 2.20, -.62, 1.92], wb: .79, wt: .64, nose: .08, win: [-.76, .06, .92, .80], rim: 'cap', lampY: [.66, .86] },
  classic: { L: 4.70, W: 1.76, H: 1.43, R: .325, ax: [-1.50, 1.32], top: [[-2.35, .76], [-2.2, .84], [-1.6, .885], [-1.05, .92], [.2, .93], [1.3, .935], [2.1, .92], [2.35, .84]], cab: [-1.14, 1.50, -.52, .98], wb: .775, wt: .60, nose: .02, win: [-.82, .0, .62, .82], rim: 'cap', old: 1, lampY: [.58, .76] } };

const made = new Map();
/** Moving and parked cars share one set of shapes; each user gets its own shell around the same buffers. */
export function carShape(name, lod = 0, taxi = '') { const k = name + lod + taxi, a = made.get(k) || makeCar(name, lod, taxi), g = new THREE.BufferGeometry(); made.set(k, a); for (const q in a.attributes) g.setAttribute(q, a.attributes[q]); g.setIndex(a.index); Object.assign(g.userData, a.userData); return g; }
function makeCar(name, lod, taxi) {
  const c = MODELS[name], m = new Mesh3(), hz = c.L / 2, hw = c.W / 2, T = table(c.top), lift = c.lift || 0, B = table([[-hz, .27 + lift], [-hz + .35, .20 + lift], [hz - .5, .20 + lift], [hz, .30 + lift]]), plan = table(c.old ? [[-hz, .90], [-hz + .15, .97], [-hz + .8, 1], [hz - .8, 1], [hz - .15, .97], [hz, .91]] : [[-hz, .74], [-hz + .16, .88], [-hz + .45, .965], [-hz + .95, 1], [hz - .9, 1], [hz - .35, .965], [hz, .85]]), Ra = c.R + .055;
  const [g, q] = filleted(...[[12, 14, 72], [6, 8, 26], [4, 4, 12]][lod], [.17, .24, .085], (a, b, d) => {
    let z = d * hz, t = (b + 1) / 2; const lo = B(z), hi = T(z); let y = lo + (hi - lo) * t, w = hw * plan(z); w *= 1 - .055 * ss(t, .55, 1) ** 1.5 - .045 * (1 - ss(t, 0, .35)); let x = a * w;
    y += .03 * (1 - a * a) * ss(t, .8, 1) * (c.old ? .4 : 1); if (d < -.8) z += c.nose * ss(-d, .8, 1) * (t * t * 1.2 - .1) + .02 * ss(-d, .9, 1) * a * a; if (d > .8) z -= .07 * ss(d, .8, 1) * ss(t, .55, 1) - .02 * a * a * 0;
    if (Math.abs(a) > .9) for (const ax of c.ax) { const r = Math.hypot(z - ax, y - c.R); x += Math.sign(a) * .028 * Math.exp(-(((r - Ra - .02) / .075) ** 2)); } if (Math.abs(a) > .9 && !c.old) x -= Math.sign(a) * .012 * Math.exp(-(((t - .74) / .05) ** 2)) * ss(z, -hz + .5, -hz + 1);
    return [x, y, z]; }, lod ? ['bottom'] : []); m.add(g, K.body, '#fff', null, 0, q);
  const [z0, z1, r0, r1] = c.cab, [h, u] = filleted(...[[14, 12, 40], [6, 5, 16], [4, 3, 8]][lod], [.17, .2, .07], (a, b, d) => { const v = (b + 1) / 2, k = (d + 1) / 2, vz = Math.pow(v, 1.06); const z = lerp(lerp(z0, r0, vz), lerp(z1, r1, vz), k), base = T(z) - .055, roof = c.H - .035 * (d * d) - .03 * Math.max(0, d) ** 3; return [a * lerp(c.wb, c.wt, v * (.86 + .14 * v)) * (1 - .05 * Math.max(0, -d) ** 4 - .05 * Math.max(0, d) ** 4), lerp(base, roof, v) + .03 * (1 - a * a) * v * v, z - .03 * (1 - a * a) * (d < 0 ? ss(-d, .8, 1) : -ss(d, .8, 1) * .6)]; }, ['bottom']); m.add(h, K.cabin, '#fff', null, 0, u.map((x, i) => i % 3 === 1 ? (x + 1) / 2 : x));
  for (const z of c.ax) { const i = z < 0 ? 1 : 2; for (const s of [-1, 1]) wheel(m, (hw - .115) * s, c.R, z, c.R, .2, i, lod, taxi === 'petit' ? 'steel' : c.rim); if (lod < 2) for (const s of [-1, 1]) { m.add(new THREE.CylinderGeometry(Ra + .012, Ra + .012, .32, lod ? 12 : 26, 1, true, -PI / 2 - .06, PI + .12), K.dark, '#0c0c0d', at(s * (hw - .19), c.R, z, 0, 0, PI / 2)); if (!lod) m.add(new THREE.TorusGeometry(Ra + .004, .0105, 6, 30, PI + .12), c.clad ? K.dark : K.body + .4, c.clad ? '#1d1e1f' : '#fff', at(s * (hw * plan(z) - .012), c.R, z, 0, PI / 2, 0).multiply(new THREE.Matrix4().makeRotationZ(-.06))); } }
  m.box(c.W - .5, .1, c.L - .5, K.dark, '#0b0b0c', 0, .2 + lift, 0);
  const col = c.old ? K.chrome : K.body + .4;
  if (lod < 2) { // door mirrors, handles, wipers, plates
    for (const s of [-1, 1]) { const mz = z0 + .36, my = T(mz) + .07; const [mg] = filleted(4, 4, 4, [.5, .5, .5], (a, b, d) => [s * (c.wb + .115) + a * .09, my + b * .062, mz + d * .05]); m.add(mg, c.clad || taxi || c.bump || name === 'van' ? K.dark : K.body + .4, c.clad || taxi || c.bump || name === 'van' ? '#1b1c1d' : '#fff'); m.box(.13, .1, .004, K.chrome, '#dfe6ea', s * (c.wb + .115), my, mz + .053); m.box(.08, .025, .05, K.dark, '#141414', s * (c.wb + .02), my - .045, mz);
      if (!lod) { const win = c.win, zc = k => lerp(z0, z1, (k + 1) / 2); for (const k of [win[1], win[2] + .06]) { const hzz = zc(k) - .14, y = T(hzz) - .13, e = hw * plan(hzz) * .995; m.add(new THREE.CapsuleGeometry(.0125, .15, 3, 8), col, '#fff', at(s * (e + .006), y, hzz, PI / 2, 0, 0)); } m.box(.5, .012, .016, K.dark, '#111', s * .3, T(z0) + .045, z0 + .06, 0, s * .1, 0); m.add(new THREE.CylinderGeometry(.022, .022, .1, 8), K.chrome, '#8a8c8e', at(-.45, .26 + lift, hz - .03, PI / 2, 0, 0)); } }
    const pl = (z, y, f) => { const p = new THREE.PlaneGeometry(.5, .11); m.add(p, K.print, '#fff', at(0, y, z, 0, f ? PI : 0, 0)); }; pl(-hz - .022 - (c.old ? .05 : 0), .43 + lift, 1); pl(hz + .016 + (c.old ? .05 : 0), (name === 'van' || c.old ? .5 : .74) + lift, 0);
  }
  if (c.old) for (const e of [-1, 1]) { const [bg] = filleted(8, 4, 3, [.12, .5, .5], (a, b, d) => [a * hw * .97, .5 + b * .06, e * (hz + .03) + d * .05 - e * .07 * a * a * a * a]); m.add(bg, K.chrome, '#e4e8ea'); }
  if (taxi === 'petit') { // roof rack and sign
    const y = c.H + .07; for (const s of [-1, 1]) { m.box(.02, .02, 1.25, K.dark, '#17181a', s * .47, y, .55); m.box(.02, .02, 1.25, K.dark, '#17181a', s * .47, y + .08, .55); for (let i = 0; i < 4; i++) m.box(.016, .15, .016, K.dark, '#17181a', s * .47, y, -.05 + i * .4); } for (let i = 0; i < 6; i++) m.box(.94, .014, .025, K.dark, '#17181a', 0, y, -.05 + i * .24); for (const z of [-.06, 1.16]) m.box(.94, .02, .02, K.dark, '#17181a', 0, y + .08, z);
    m.box(.98, .2, .035, K.dark, '#121110', 0, y + .05, -.1); for (const f of [0, 1]) { const p = new THREE.PlaneGeometry(.96, .19), U = p.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, U.getX(i) * .5, 2 + U.getY(i)); m.add(p, K.print, '#fff', at(0, y + .05, -.1 + (f ? -.02 : .02), 0, f ? PI : 0, 0)); }
    for (const s of [-1, 1]) { const p = new THREE.PlaneGeometry(.26, .26), U = p.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, .5 + U.getX(i) * .125, 2 + U.getY(i)); m.add(p, K.print, '#fff', at(s * (hw + .013), .70, -.27, 0, s * PI / 2, 0)); }
  }
  if (taxi === 'grand') m.box(.5, .13, .13, K.lamp + .4, '#f4efe0', 0, c.H + .08, -.2);
  const o = m.build(); o.userData.car = c; return o;
}

/** A long coach: tram cars and city buses. */
export function coachShape({ L, W = 2.6, H = 3.3, floor = .32, nose = 0, tail = 0, bogies = [], R = .3, kind = 0, roof = [], cover = '#8d9091', pan = 0 }, lod = 0) {
  const m = new Mesh3(), hz = L / 2, hw = W / 2;
  const [g, q] = filleted(...[[10, 12, 34], [6, 6, 12]][lod], [.16, .13, nose || tail ? .06 : .02], (a, b, d) => { const t = (b + 1) / 2; let z = d * hz; const y = floor + (H - floor) * t, n = d < 0 ? nose : tail, e = ss(Math.abs(d) * hz, hz - (n > 1 ? 2.7 : n ? 1.4 : .1), hz); z -= Math.sign(d) * n * e * (.15 + .95 * ss(t, .25, 1) ** 1.4 + (n > 1 ? .62 : .12 * (1 - t)) * a * a); return [a * hw * (1 - .05 * ss(t, .6, 1) - (n > 1 ? .24 * e ** 3 : n ? .16 * e * e : 0)), y + .03 * (1 - a * a) * ss(t, .9, 1), z]; });
  m.add(g, K.coach + kind * .2, '#fff', null, 0, q); for (const z of bogies) { m.box(W * .8, .3, 1.7, K.dark, '#141516', 0, .3, z); for (const s of [-1, 1]) for (const d of kind ? [0] : [-.6, .6]) wheel(m, s * (hw - (kind ? .16 : .42)), R, z + d, R, kind ? .28 : .1, 2, lod ? 2 : 1, 'cap'); } m.box(W * .86, .14, L * .96 - (nose + tail) * 1.1, K.dark, '#101112', 0, floor, (nose - tail) * .55);
  for (const [z, l, h] of roof) { const [r] = filleted(4, 3, 6, [.12, .4, .08], (a, b, d) => [a * W * .34, H + h * (b + 1) / 2, z + d * l / 2]); m.add(r, K.dark, cover); } if (pan && !lod) { const bar = (l, a, x, y, z, w = .05, h = .05) => m.add(new THREE.BoxGeometry(w, h, l).rotateX(a).translate(x, y, z), K.dark, '#3a3d3f'); for (const s of [-1, 1]) { bar(1.5, .75, s * .38, H + .82, pan + .1); bar(1.5, -.75, s * .3, H + 1.72, pan - .02, .04, .04); } bar(.06, 0, 0, H + .32, pan + .65, 1); bar(.08, 0, 0, H + 1.28, pan - .4, .9); for (const d of [-.16, .16]) bar(.05, 0, 0, H + 2.25, pan + .5 + d, 1.7); } if (kind) for (const s of [-1, 1]) { const [a] = filleted(3, 4, 3, [.4, .3, .4], (x, y, z) => [s * (hw + .17) + x * .1, 2.28 + y * .24, -hz - .16 + z * .07]); m.add(a, K.dark, '#141516'); m.box(.3, .04, .05, K.dark, '#141516', s * (hw + .02), 2.55, -hz - .1); } const o = m.build(); Object.assign(o.userData, { L, W, H }); return o;
}

/** Number plates (white, with the Arabic letter between two bars) and the taxi's lettering, on one small picture. */
function prints() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; const L = 'أبدهـوط'; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 12; i++) { const x = (i % 2) * 256, y = 128 + (i >> 1) * 64; g.fillStyle = '#f4f4ef'; g.fillRect(x, y, 256, 64); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(x + 3, y + 3, 250, 58); g.fillStyle = '#111'; g.font = 'bold 44px "Arial Narrow",Arial,sans-serif'; g.fillText(String(10000 + r() * 89999 | 0), x + 78, y + 35); g.fillText('أبدهوط'[r() * 6 | 0], x + 176, y + 30); g.fillText(['1', '6', '7', '8', '33'][r() * 5 | 0], x + 224, y + 35); g.fillRect(x + 150, y + 6, 3, 52); g.fillRect(x + 200, y + 6, 3, 52); }
  g.fillStyle = '#121110'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#e8b51c'; g.fillRect(132, 6, 118, 52); g.font = 'bold 21px Arial,sans-serif'; g.fillText('PETIT TAXI', 66, 22); g.font = '20px Arial,sans-serif'; g.fillText('طاكسي صغير', 66, 45); g.fillStyle = '#121110'; g.font = 'bold 42px Arial,sans-serif'; g.fillText('TAXI', 191, 35);
  g.fillStyle = '#d9a21e'; g.beginPath(); g.arc(288, 32, 30, 0, 7); g.fill(); g.strokeStyle = '#5a1510'; g.lineWidth = 2.5; g.beginPath(); g.arc(288, 32, 25, 0, 7); g.stroke(); g.fillStyle = '#5a1510'; g.font = 'bold 13px Arial,sans-serif'; g.fillText('PETIT', 288, 22); g.fillText('TAXI', 288, 36); g.font = '11px Arial,sans-serif'; g.fillText('الدار البيضاء', 288, 48);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 13; g.lineJoin = 'miter'; g.beginPath(); g.arc(36, 96, 23, .75, 5.53); g.stroke(); for (const x of [70, 196]) { g.beginPath(); g.moveTo(x, 126); g.lineTo(x + 26, 72); g.lineTo(x + 52, 126); g.stroke(); } g.font = 'bold 72px Arial,sans-serif'; g.fillText('S', 160, 99);
  g.fillStyle = '#0a0a0a'; g.fillRect(256, 64, 256, 64); g.fillStyle = '#fff'; g.font = 'bold 27px "Arial Narrow",Arial,sans-serif'; g.fillText('143', 300, 81); g.font = 'bold 21px Arial,sans-serif'; g.fillText('تشاروك Tacharouk', 420, 81); g.font = 'bold 22px Arial,sans-serif'; g.fillText('T1  SIDI MOUMEN  سيدي مومن', 384, 113); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const HEAD = `varying vec3 vP;varying vec3 vQ;varying float vK;varying vec3 vN;varying vec2 vId;flat varying vec4 vCar;`;
const FRAG = `uniform float uNight;uniform sampler2D tPrint;uniform vec4 uSize,uAxle,uWin,uCab;uniform vec3 uStyle;
float R_,M_,C_;vec3 E_;
float bnd(float x,float a,float b){float w=max(fwidth(x),1e-4)*.75;return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}
float edge(float d){return 1.-smoothstep(-.5,.5,d/max(fwidth(d),1e-5));}
float seam(float d,float w){float f=max(fwidth(d),1e-5);return (1.-smoothstep(w,w+f,abs(d)))*clamp(w*2./f,.0,1.);}
float rbox(vec2 p,vec2 h,float r){vec2 d=abs(p)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void over(inout vec3 c,vec3 k,float r,float m,float coat,float a){c=mix(c,k,a);R_=mix(R_,r,a);M_=mix(M_,m,a);C_=mix(C_,coat,a);}
float hq(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void vehicle(inout vec3 c){
  R_=.42;M_=.12;C_=1.;E_=vec3(0.);float k=floor(vK+.05),sub=fract(vK+.05);vec3 paint=c,black=vec3(.012,.013,.014);bool boxy=uStyle.y>.2&&uStyle.y<.4;float hz=uSize.x*.5,hw=uSize.y*.5,ax=abs(vP.x);
  float dirt=.5*(1.-smoothstep(.2,.62,vP.y))*(.5+.5*hq(floor(vP.zy*90.)));
  if(k<.5){
    if(sub>.2)return;
    float fr=step(vP.z,0.),sd=step(.88,abs(vQ.x));
    for(int i=0;i<2;i++){float az=i==0?uAxle.x:uAxle.y;if(length(vec2(vP.z-az,vP.y-uAxle.z))<uAxle.z+.055&&ax>hw-.4)discard;}
    // seams: doors, bonnet, boot, bumpers
    float zA=mix(uCab.x,uCab.y,.16),zB=mix(uCab.x,uCab.y,(uWin.y+1.)*.5+.005),zC=mix(uCab.x,uCab.y,(uWin.z+1.)*.5+.045),s=0.,up=step(.27,vP.y);
    float rr=length(vec2(vP.z-uAxle.y,vP.y-uAxle.z))-(uAxle.z+.13);float cz=vP.z-zC;float rear=max(cz,-rr);
    s=max(s,sd*up*max(seam(vP.z-zA-.06*(vP.y-.6),.0035),seam(vP.z-zB,.0035)));s=max(s,sd*up*seam(rear,.0035)*step(vP.z,uAxle.y+.5));s=max(s,sd*seam(vP.y-.285,.004)*step(zA,vP.z)*step(vP.z,zC));
    s=max(s,seam(vQ.x*sign(vQ.x)-.80,.006)*step(vP.z,uCab.x+.12)*step(.8,vQ.y)*step(-hz+.2,vP.z)*.9);s=max(s,(1.-sd)*seam(vP.z+hz-.17,.0035)*step(.55,vP.y)*step(ax,hw*.8));
    s=max(s,seam(vP.z-(hz-.30),.0035)*step(.55,vP.y)*sd*0.);s=max(s,step(.6,abs(vP.z)/hz)*seam(vP.y-.565,.0035)*max(step(hz-.42,abs(vP.z)),1.-sd));
    c=mix(c,black,s*.92);R_=mix(R_,.9,s);C_*=1.-s;
    // lower plastics, sill, rubbing strip
    float low=1.-smoothstep(-.004,.004,vP.y-(uStyle.y>.5?.46:.262));if(uStyle.y>.5){float a1=min(length(vec2(vP.z-uAxle.x,vP.y-uAxle.z)),length(vec2(vP.z-uAxle.y,vP.y-uAxle.z)))-(uAxle.z+.125);low=max(low,edge(a1)*sd);}if(boxy){low=max(low,max(step(hz-.24,abs(vP.z)),1.-sd)*bnd(vP.y,.2,.53));low=max(low,sd*bnd(vP.y,.50,.545));}over(c,vec3(.022),.72,0.,0.,low);
    if(uStyle.x>.5)over(c,vec3(.72),.12,1.,0.,sd*bnd(vP.y,.60,.615));
    // nose
    if(fr>.5){float y0=uCab.z,y1=uCab.w,ym=(y0+y1)*.5,yh=(y1-y0)*.5;float f=vP.z+hz;float lx=ax-hw*.70+ (uStyle.x>.5?0.:.35*(vP.y-ym));vec2 lp=vec2(lx-(f>.12?.0:0.),vP.y-ym-(uStyle.x>.5?0.:.12*(ax-.6)));
      float side=smoothstep(.02,.0,f-.40);float d=rbox(vec2(min(lx,.14),lp.y),vec2(.215,yh*.60),.04);float a=edge(d)*side*step(vP.z,-hz+.42);
      vec2 b1=vec2(ax-hw*.64,vP.y-ym),b2=vec2(ax-hw*.84,vP.y-ym);float bulb=min(length(b1)-yh*.46,length(b2)-yh*.34);vec3 lens=uStyle.x>.5?vec3(.42,.43,.42)*(.7+.5*step(.5,fract(ax*46.))):mix(vec3(.10,.105,.11),vec3(.50,.53,.55),smoothstep(-.005,-.045,d)*(boxy?.75+.25*step(.5,fract(ax*40.)):.8));float core=smoothstep(.0,-.035,bulb);lens=mix(lens,vec3(.60,.64,.68),core*.75);lens=mix(lens,vec3(.75),seam(bulb,.003)*.8);lens=mix(lens,vec3(.55,.20,.03),bnd(ax,hw*.94,2.)*.55);
      over(c,lens,.06,.35,1.,a);c=mix(c,black,seam(d,.004)*side*step(f,.42));E_+=vec3(1.,.93,.78)*a*(uNight*6.*smoothstep(.02,-.03,bulb));
      float gd=rbox(vec2(ax,vP.y-ym+.005),vec2(hw*.43,yh*(uStyle.x>.5?.95:.62)),.03);float g=edge(gd)*step(f,.3);if(boxy)gd=rbox(vec2(ax,vP.y-ym),vec2(hw*.44,yh*.5),.01),g=edge(gd)*step(f,.3);float bars=uStyle.x>.5?step(.55,fract(ax*26.)):step(.6,fract(vP.y*24.));over(c,mix(black,boxy?paint*.8:uStyle.x>.5?vec3(.6):vec3(.075),bars*(1.-smoothstep(.2,.8,fwidth(vP.y)*24.))),mix(.7,boxy?.4:.3,bars),uStyle.x>.5?bars:0.,0.,g);over(c,vec3(.7),.14,1.,0.,boxy?0.:max(seam(gd,.007),bnd(vP.y-ym,-.012,.006)*g*(1.-uStyle.x))*step(f,.3));
      float bd=edge(length(vec2(vP.x,vP.y-ym))-.045)*step(f,.3);over(c,vec3(.7),.16,1.,0.,bd);
      if(uStyle.x<.5&&!boxy){float in1=edge(rbox(vec2(ax,vP.y-.32-(uStyle.y*.06)),vec2(hw*.62,.078),.04))*step(f,.3);over(c,black*mix(1.,2.4,step(.5,fract(vP.y*42.+step(.5,fract(vP.x*21.))*.5))),.85,0.,0.,in1);float fog=edge(length(vec2(ax-hw*.76,vP.y-.35-(uStyle.y*.06)))-.045)*step(f,.36);over(c,vec3(.55,.58,.6),.1,.4,1.,fog);}
    }else{float f=hz-vP.z,yy=uStyle.z,lx=ax-hw*.80;float d=rbox(vec2(min(lx,.12),vP.y-yy),uStyle.x>.5?vec2(.26,.075):vec2(.17,.12),.03);float a=edge(d)*step(f,.34);vec3 l=mix(vec3(.26,.006,.006),vec3(.42,.38,.36),bnd(vP.y,yy-.045,yy-.005)*step(ax,hw*.86));l*=.7+.5*step(.5,fract(vP.y*55.));over(c,l,.09,0.,1.,a);c=mix(c,black,seam(d,.004)*step(f,.34));E_+=vec3(1.,.05,.02)*a*(uNight*1.6+.03);
      over(c,vec3(.02),.7,0.,0.,edge(rbox(vec2(ax,vP.y-.34),vec2(hw*.6,.045),.03))*step(f,.25)*(1.-uStyle.x));}
    c=mix(c,vec3(.30,.26,.21),dirt*.35);R_=mix(R_,.8,dirt*.5);C_*=1.-dirt*.6;
  }else if(k<1.5){
    float v=vQ.y,a=abs(vQ.x),z=vQ.z;vec3 gl=vec3(.010,.013,.015);float g=0.,rub=0.;
    float inS=step(.90,a),v0=.13,v1=.845;
    // side windows with black pillar between them
    float zu=(z-uWin.x)/(uWin.w-uWin.x);vec2 p=vec2(z-(uWin.x+uWin.w)*.5,(v-(v0+v1)*.5)*.42);float d=rbox(p,vec2((uWin.w-uWin.x)*.5,(v1-v0)*.21),.05);
    float w=edge(d)*inS;float pil=max(bnd(z,uWin.y-.022,uWin.y+.022),bnd(z,uWin.z-.012,uWin.z+.012));if(vCar.y>.5&&z>uWin.y)w*=0.;g=w*(1.-pil);rub=max(w*pil,edge(d-.018)*inS*(1.-w));if(vCar.y>.5&&z>uWin.y)rub=0.;
    // windscreen and rear window
    float en=smoothstep(.93,.965,abs(z))*(1.-smoothstep(.9,.93,a));float dw=rbox(vec2(vQ.x,(v-.50)*1.1),vec2(.86,z<0.?.43:.36),.09);if(vCar.y>.5&&z>0.)en=0.;float fw=edge(dw)*en;g=max(g,fw);rub=max(rub,edge(dw-.035)*en*(1.-fw));
    // what one can make out inside: seat backs and the far windows
    float seat=max(edge(rbox(vec2(fract(z*1.55+.35)-.5,v-.18),vec2(.13,.28),.08)),0.)*inS;gl=mix(gl,vec3(.035,.034,.033),seat);gl+=vec3(.05,.055,.06)*bnd(v,.45,.8)*(1.-seat)*.7;
    over(c,black,.6,0.,.2,rub);over(c,gl,.03,0.,1.,g);if(uStyle.x>.5)over(c,vec3(.75),.1,1.,0.,seam(d-.03,.012)*inS);
    c=mix(c,black,(1.-g)*(1.-rub)*seam(a-.80,.006)*step(.93,v)*.6);
  }else if(k<2.5){R_=.86;M_=0.;C_=0.;c=mix(c,vec3(.17,.15,.13),dirt*.35);}
  else if(k<3.5){R_=.3;M_=.9;C_=0.;c*=mix(1.,.7,dirt);}
  else if(k<4.5){R_=.08;M_=1.;C_=0.;}
  else if(k<5.5){R_=.35;M_=0.;C_=.5;E_=c*uNight*1.4;}
  else if(k<7.5){vec2 q=vQ.xy;if(q.y>1.5)q=vec2(q.x,1.-(q.y-2.<0.?0.:(1.-(q.y-2.))*.125));else{float id=floor(hq(vId*7.3+3.)*12.);q=vec2((q.x+mod(id,2.))*.5,1.-(.25+(floor(id/2.)+1.-q.y)*.125));}vec4 t=texture2D(tPrint,q);if(t.a<.5)discard;c=t.rgb;R_=.45;M_=0.;C_=.4;E_=c*uNight*.25;}
  else{ // coaches. The tram: graphite sides, red roof line, skirt and bow, silver chin. The bus: yellow below, dark glass above
    float L=uSize.x,z=vP.z,y=vP.y,H=uSize.z,s=step(.9,abs(vQ.x));bool bus=sub>.1,cab=uStyle.x>.5&&z*uStyle.y<=0.;float f=z+hz,rf=hz-z,nose=step(.90,abs(vQ.z))*(1.-step(.985,abs(vQ.x)));vec3 dark=vec3(.006,.008,.009),gl=vec3(.014,.018,.020)+vec3(.045,.05,.05)*bnd(y,1.55,2.3);
    gl=mix(gl,vec3(.05,.05,.055),edge(rbox(vec2(fract(z*1.2)-.5,y-1.35),vec2(.26,.28),.1)));vec3 tc=vec3(vCar.r,0.,0.);
    if(!bus){
      vec3 red=vec3(.40,.010,.008),grey=vec3(.105,.088,.074);c=grey;R_=.30;M_=.55;C_=.6;
      float sk=.66+(cab?.85*(1.-smoothstep(.35,2.1,f)):0.),rd=max(smoothstep(-.008,.008,y-(H-.50)),1.-smoothstep(-.008,.008,y-sk));if(cab)rd=max(rd,(1.-smoothstep(-.012,.012,f-(.95+.95*pow(clamp((y-1.1)/1.8,0.,1.),1.4)))));
      float top=edge(rbox(vec2(ax,0.),vec2(uSize.y*.31,1.),.02))*step(H-.14,y);over(c,red,.3,0.,.55,rd*(1.-top));over(c,vec3(.24),.55,.1,.2,top);
      float n=floor(L/1.42),cw=L/n,sh=mod(n,2.)<.5?0.:.5,co=floor(z/cw+sh),x=(fract(z/cw+sh)-.5)*cw;bool door=mod(co+31.,3.)<.5;float in0=cab?step(2.95,f):step(.42,f),in1=step(.42,rf),ok=in0*in1*s;
      float win=edge(rbox(vec2(x,y-1.96),vec2(cw*.5-(door?.10:.045),.80),.05))*ok,dr=door?edge(rbox(vec2(x,y-1.58),vec2(cw*.5-.04,1.20),.05))*ok:0.;
      over(c,dark,.3,0.,.7,dr);float dg=door?edge(rbox(vec2(abs(x)-cw*.235,y-1.62),vec2(cw*.235-.075,1.05),.04))*ok:0.;over(c,gl,.07,0.,.6,door?dg:win);c=mix(c,vec3(.55),dg*bnd(y,1.28,1.33)*step(.3,fract(x*9.)));
      c=mix(c,dark,ok*(1.-dr)*max(seam(y-1.06,.004),seam(y-.86,.004))*.8);float lit=door?dg:win;
      float bel=(cab?0.:1.-smoothstep(.20,.21,f))+(1.-smoothstep(.20,.21,rf));over(c,mix(vec3(.035),vec3(.17),smoothstep(-.4,.8,sin(z*150.))),.75,0.,0.,bel*step(.3,y));
      if(cab){float b0=1.06+.95*pow(clamp((y-1.1)/1.8,0.,1.),1.4),cs=s*step(b0,f)*step(f,2.85-.25*smoothstep(1.7,1.35,y))*bnd(y,1.36,2.74);over(c,dark,.3,0.,.8,cs);over(c,gl,.04,0.,1.,cs*step(b0+.05,f)*step(f,2.78)*bnd(y,1.42,2.68));lit=max(lit,cs*.35);
        float hw2=mix(.74,.94,smoothstep(1.2,2.0,y)),ws=edge(rbox(vec2(vP.x/hw2,(y-2.09)),vec2(1.,.86),.22))*nose;over(c,dark,.25,0.,.9,ws);over(c,gl*1.4,.03,0.,1.,edge(rbox(vec2(vP.x/hw2,(y-2.12)),vec2(.93,.77),.18))*nose);
        float ch=edge((length(vec2(vP.x/.80,(1.30-y)/.74))-1.)*.7)*step(y,1.22)*nose;over(c,vec3(.36,.365,.37),.30,.75,.5,ch);over(c,vec3(.05,.01,.01),.12,0.,1.,edge(rbox(vec2(ax-.63-(y-1.08)*.9,y-1.10),vec2(.11,.085),.03))*nose);
        float hl=edge(length(vec2(ax-.52,y-1.05))-.055)*nose;over(c,mix(vec3(.85),vec3(.5,.02,.01),tc.r),.06,0.,1.,hl);E_+=mix(vec3(1.,.95,.82),vec3(1.,.03,.01),tc.r)*hl*(.8+uNight*6.);c=mix(c,vec3(.7),edge(abs(length(vec2(vP.x,y-1.04))-.05)-.009)*nose);
        vec2 dp=vec2(-vP.x/1.36+.5,(y-2.60)/.17);float ds=nose*bnd(dp.x,0.,1.)*bnd(dp.y,0.,1.);over(c,dark,.4,0.,.3,ds);E_+=vec3(1.,.42,.06)*ds*texture2D(tPrint,vec2(.5+dp.x*.5,.75+dp.y*.0625)).r*1.3;}
      c=mix(c,vec3(.03),1.-smoothstep(.36,.37,y));float who=0.;{vec2 q=vec2(z*1.7,y);float i=floor(q.x),r=hq(vec2(i,floor(vP.x)+3.));vec2 w=vec2((fract(q.x)-.5)/1.7,q.y);who=max(edge(length((w-vec2(0.,1.72))*vec2(1.,.85))-.115),edge(rbox(w-vec2(0.,1.22),vec2(.21,.40),.14)))*step(.42,r);who=max(who,.55*edge(rbox(w-vec2(.0,1.18),vec2(.23,.34),.06)));who=max(who,.6*edge(abs(w.x-.27)-.015));}c=mix(c,vec3(.05,.045,.05),lit*who*.6);E_+=vec3(1.,.90,.72)*lit*uNight*(.16+.34*bnd(y,2.25,2.52)+.16*smoothstep(1.2,2.2,y))*(1.-.86*who);
    }else{
      vec3 yel=vec3(.86,.46,.008);float dip=1.20+(cab?.10*(vP.x*vP.x)*nose:0.);c=yel;R_=.32;M_=0.;float up=smoothstep(-.006,.006,y-dip);over(c,vec3(.022,.024,.026),.28,0.,1.,up);over(c,vec3(.075,.08,.085),.5,0.,.4,step(H-.40,y)*(1.-nose*step(y,H-.12)));
      float n=8.,cw=L/n,co=floor(z/cw),x=(fract(z/cw)-.5)*cw;bool door=vP.x>0.&&(co==-4.||co==0.);float ok=s*step(.35,f)*step(.5,rf),win=edge(rbox(vec2(x,y-1.93),vec2(cw*.5-.025,.68),.05))*ok,dr=door?edge(rbox(vec2(x,y-1.52),vec2(.60,1.14),.04))*ok:0.;over(c,dark,.35,0.,.6,dr);float dg=door?edge(rbox(vec2(abs(x)-.29,y-1.52),vec2(.25,1.05),.04))*ok:0.;over(c,gl,.04,0.,1.,door?dg:win);float lit=door?dg:win;
      if(s>.5&&!door){vec2 q=vec2((vP.x>0.?-1.:1.)*(z-(vP.x>0.?-1.62:-1.1))/3.2+.5,(y-.42)/.70);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)c=mix(c,vec3(.85),texture2D(tPrint,vec2(q.x*.5,.75+q.y*.125)).a*(1.-up)*.9);}
      c=mix(c,vec3(.55,.28,.004),s*(1.-up)*(1.-dr)*seam(y-.44,.004));
      if(cab){float ws=edge(rbox(vec2(vP.x,y-1.97),vec2(uSize.y*.455,.66),.14))*nose;over(c,gl*1.3,.03,0.,1.,ws);float wy=edge(abs(y-1.36-.16*abs(vP.x-.35))-.010)*step(ax,.95)*nose;c=mix(c,dark,wy);
        float hl=edge(rbox(vec2(ax-.90,y-.80-.18*(ax-.90)),vec2(.17,.085),.05))*nose;over(c,vec3(.55,.58,.6),.06,.5,1.,hl);float bulb=edge(length(vec2(ax-.88,y-.80))-.05)*nose;c=mix(c,vec3(.95),bulb);E_+=vec3(1.,.95,.84)*bulb*(.5+uNight*7.);c=mix(c,vec3(.32,.16,.002),nose*(1.-up)*max(seam(y-.62-.12*vP.x*vP.x,.006),seam(ax-.66+.2*(y-.6),.004))*.8);
        float pl=edge(rbox(vec2(vP.x+.35,y-.50),vec2(.26,.055),.01))*nose;over(c,vec3(.8),.4,0.,.4,pl);c=mix(c,vec3(.05),pl*step(.45,fract(vP.x*16.))*bnd(y,.475,.525));c=mix(c,vec3(.02,.09,.45),edge(length(vec2(abs(vP.x-.32)-.08,y-.50))-.06)*nose);
        vec2 dp=vec2(-vP.x/1.7+.5,(y-2.67)/.215);float ds=nose*bnd(dp.x,0.,1.)*bnd(dp.y,0.,1.);over(c,dark,.3,0.,.6,ds);E_+=vec3(.95,1.,.95)*ds*texture2D(tPrint,vec2(.5+dp.x*.5,.8125+dp.y*.0625)).r*1.1;}
      else{float r1=edge(rbox(vec2(ax-1.08,y-1.05),vec2(.06,.26),.03))*nose;over(c,vec3(.30,.008,.006),.1,0.,1.,r1);E_+=vec3(1.,.04,.02)*r1*(uNight*1.4+.03);c=mix(c,vec3(.03),nose*edge(rbox(vec2(vP.x,y-.85),vec2(.75,.22),.02))*step(.4,fract(y*17.)));}
      c=mix(c,vec3(.02),1.-smoothstep(.33,.34,y));E_+=vec3(1.,.93,.78)*lit*uNight*.40*(.6+.4*bnd(y,1.7,2.4));
    }
    c=mix(c,vec3(.3,.26,.21),dirt*.22);
  }
}`;
let printTex;
/** Paint, glass, rubber and lamps in one material. `fine` adds a second, lacquer reflection. */
export function carMat(geo, night, fine = true, extra = {}) {
  printTex ??= prints(); const c = geo.userData.car, m = fine ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }); m.envMapIntensity = 1.15;
  const V4 = (...a) => ({ value: new THREE.Vector4(...a) }), u = c ? { uSize: V4(c.L, c.W, c.H, 0), uAxle: V4(...c.ax, c.R, 0), uWin: V4(...c.win), uCab: V4(c.cab[0], c.cab[1], ...c.lampY), uStyle: { value: new THREE.Vector3(c.old || 0, c.clad || (c.bump ? .3 : 0), c.old ? .72 : c.L > 4 ? c.top.at(-1)[1] - .16 : .80) } } : { uSize: V4(geo.userData.L, geo.userData.W, geo.userData.H, 0), uAxle: V4(0, 0, .3, 0), uWin: V4(0, 0, 0, 0), uCab: V4(0, 0, 0, 0), uStyle: { value: new THREE.Vector3(extra.ends ? 1 : 0, extra.front || 0, 0) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uNight: night, tPrint: { value: printTex } });
    s.vertexShader = `attribute vec3 color,aQ,aSpin;attribute float aKind,aWheel;uniform vec4 uAxle;${HEAD}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal;vec3 pp=position;
      if(aWheel>.5){float a=aSpin.x;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 ax=vec2(uAxle.z,aWheel<1.5?uAxle.x:uAxle.y);${c ? 'pp.yz=ax+r*(pp.yz-ax);objectNormal.yz=r*objectNormal.yz;if(aWheel<1.5){float b=aSpin.y;mat2 t=mat2(cos(b),sin(b),-sin(b),cos(b));vec2 o=vec2(sign(pp.x)*.75,uAxle.x);pp.xz=o+t*(pp.xz-o);objectNormal.xz=t*objectNormal.xz;}' : ''}}`)
      .replace('#include <begin_vertex>', `vec3 transformed=pp;vP=position;vQ=aQ;vK=aKind;vCar=vec4(1.);
      #ifdef USE_INSTANCING_COLOR
        vCar.rgb=instanceColor.rgb;vId=instanceColor.rg+(aSpin.z>0.?vec2(aSpin.z):fract(instanceMatrix[3].xz*.137));
      #endif
      vN=color;vCar.w=0.;${extra.panel ? 'vCar.y=1.;' : c ? 'vCar.y=0.;' : ''}`);
    s.fragmentShader = HEAD + '\n' + s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', `{float kk=floor(vK+.05);diffuseColor.rgb=${c ? '(kk<1.5||(kk<.5))?vColor.rgb:vN' : 'vN'};vehicle(diffuseColor.rgb);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=R_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=M_;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=E_;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (fine ? 'material.clearcoat*=C_;' : ''));
    // instanceColor reaches the fragment as vColor
  };
  m.customProgramCacheKey = () => 'car' + fine + !!c + !!extra.panel; m.userData.u = u; return m;
}

/** The soft dark patch a vehicle leaves on the road. */
export function underShade(w, l) { const g = new THREE.PlaneGeometry(w + 1, l + 1).rotateX(-PI / 2).translate(0, .035, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: new THREE.Vector2(w / 2, l / 2) } }, vertexShader: 'varying vec2 v;void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec2 h;void main(){vec2 d=abs(v)-h+.45;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.45;gl_FragColor=vec4(0.,0.,0.,.72*(1.-smoothstep(-.55,.45,s)));}' }); return [g, m]; }
