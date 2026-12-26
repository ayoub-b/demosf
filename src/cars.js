// Cars, vans, taxis, buses and trams. Car bodies come from Blender; panel gaps, plates and lettering are worked out per pixel,
// so they stay sharp however close the rider gets. Coaches are filleted boxes with everything drawn per pixel.
import * as THREE from 'three';
import { grab } from './kit.js';
import { seatDriver } from './driver.js';
const PI = Math.PI, { lerp, smoothstep: ss, clamp } = THREE.MathUtils;
const K = { paint: 9, dark: 2, metal: 3, chrome: 4, lamp: 5, tail: 6, print: 7, coach: 8 };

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
  const s = Math.sign(x), n = [30, 14, 7][lod], turn = new THREE.Matrix4().makeRotationZ(-PI / 2 * s).setPosition(x, y, z), T = (g, k, c) => m.add(g, k, c, turn, idx), h = W / 2, r = R * .66, L = (pts, k, c) => T(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), k, c);
  if (lod > 1) L([[r, -h * .8], [R, -h * .7], [R, h * .7], [r, h * .7]], K.dark, '#141414'); else L([[r, -h * .8], [R - .03, -h], [R - .008, -h * .82], [R, -h * .5], [R, h * .5], [R - .008, h * .82], [R - .03, h], [r + .02, h * .86], [r, h * .7]], K.dark, '#141414');
  if (lod > 1) { L([[.001, h * .6], [r, h * .55]], K.metal, '#9a9ea1'); return; } L([[r, h * .74], [r - .012, h * .8], [r - .02, h * .6], [r - .03, -h * .2]], K.metal, '#b8bcbf'); L([[r - .02, -h * .1], [.001, -h * .1]].reverse(), K.dark, '#232425');
  if (style === 'steel') { L([[.001, h * .5], [r * .28, h * .5], [r * .36, h * .3], [r * .62, h * .34], [r * .9, h * .1], [r * .98, h * .62]], K.dark, '#2b2c2d'); if (!lod) for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; T(new THREE.CylinderGeometry(.021, .021, .01, 8).applyMatrix4(at(Math.cos(a) * r * .74, h * .27, Math.sin(a) * r * .74)), K.dark, '#060606'); } return; }
  if (style === 'cap') { L([[.001, h * .86], [r * .3, h * .84], [r * .7, h * .66], [r * .97, h * .7]], K.metal, '#aeb2b5'); if (!lod) for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; T(new THREE.BoxGeometry(.018, .012, .05).applyMatrix4(at(Math.cos(a) * r * .72, h * .7, Math.sin(a) * r * .72, 0, -a + PI / 2, 0)), K.dark, '#1c1c1c'); } return; }
  L([[.001, h * .62], [r * .2, h * .6], [r * .24, h * .35]], K.metal, '#a4a8ab'); const N = style === 'five' ? 5 : 7; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI; for (const d of N === 5 ? [-.16, .16] : [0]) { const g = new THREE.BoxGeometry(r * .84, h * .36, N === 5 ? .026 : .045, 3, 1, 1), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const t = P.getX(j) / (r * .84) + .5; P.setY(j, P.getY(j) + h * (.42 + .16 * t * t)); P.setZ(j, P.getZ(j) * (1.25 - .3 * t)); } g.computeVertexNormals(); T(g.applyMatrix4(at(r * .5, 0, 0)).applyMatrix4(at(0, 0, 0, 0, a + d, 0)), K.metal, '#bfc3c6'); } }
  if (!lod) L([[.001, 0], [r * .62, 0], [r * .62, -.012]].reverse(), K.metal, '#77706a');
}

/** Bodies modelled by scripts/blender/cars.py: three versions of each, with the cabin and a driver in the finest. */
const BODY = {}, MODELS = {}, made = new Map();
export const carsReady = (async () => {
  const b = await (await grab(new URL('../assets/cars.bin', import.meta.url).href)).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); Object.assign(MODELS, h.models);
  for (const [k, [o, N, I, s, who, glass]] of Object.entries(h.shapes)) { const a = 4 + n + o; BODY[k] = { N, s, who, glass, p: new Int16Array(b, a, N * 4), n: new Int8Array(b, a + N * 8, N * 4), c: new Uint8Array(b, a + N * 12, N * 4), i: new Uint16Array(b, a + N * 16, I) }; }
})(); carsReady.catch(() => {});
/** Moving and parked cars share one set of shapes; each user gets its own shell around the same buffers. A parked car has nobody in it. */
export function carShape(name, lod = 0, taxi = '', parked = false) {
  const k = name + lod + taxi, a = made.get(k) || makeCar(name, lod, taxi), g = new THREE.BufferGeometry(); made.set(k, a); for (const q in a.attributes) g.setAttribute(q, a.attributes[q]); g.setIndex(a.index); Object.assign(g.userData, a.userData);
  const { who, glass } = a.userData, n = a.index.count, from = parked ? who : 0; if (glass && !lod) { g.addGroup(from, n - glass - from, 0); g.addGroup(n - glass, glass, 1); } else if (from) g.setDrawRange(from, n - from); return g;
}
function makeCar(name, lod, taxi) {
  const c = MODELS[name], B = BODY[name + lod], m = new Mesh3(), hw = c.W / 2, Ra = c.R + .055, black = c.clad || c.boxy || taxi, shell = black ? [K.dark, '#1b1c1d'] : [K.paint, '#fff'];
  const who=B.who ? seatDriver(m,c) : 0;
  for (const z of c.ax) { const i = z < 0 ? 1 : 2; for (const s of [-1, 1]) wheel(m, (hw - .118) * s, c.R, z, c.R, .2, i, lod, taxi === 'petit' || c.boxy ? 'steel' : { sedan: 'cap', van: 'cap', lodgy: 'seven' }[name] || 'five'); if (lod < 2) for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(Ra + .006, Ra + .006, .30, lod ? 12 : 26, 1, true, -PI / 2 - .02, PI + .04), K.dark, '#0c0c0d', at(s * (hw - .20), c.R, z, 0, 0, PI / 2)); }
  if (lod < 2) { // door mirrors, handles, wipers, exhaust, plates
    const [my0, mz] = c.mirror, my = my0 + .075; for (const s of [-1, 1]) {
      const [g] = filleted(...(lod ? [3, 3, 3] : [6, 6, 6]), [.6, .6, .6], (a, b, d) => [s * (c.wb + .125) + a * .092, my + b * .066 + a * s * .008, mz + d * .05 * (1 - .25 * a * s)]); m.add(g, ...shell); m.box(.142, .098, .004, K.chrome, '#cfd8dc', s * (c.wb + .125), my, mz + .049, 0, 0, s * .06); m.box(.09, .028, .055, K.dark, '#141414', s * (c.wb + .03), my - .05, mz);
      if (!lod) { for (const [x, y, z] of c.handles) { m.add(new THREE.CapsuleGeometry(.012, .13, 4, 8).scale(.8, 1, 1.25), ...shell, at(s * (x + .020), y, z, PI / 2, 0, 0)); for (const e of [-1, 1]) m.add(new THREE.SphereGeometry(.014, 6, 5), ...shell, at(s * (x + .006), y, z + e * .066)); m.add(new THREE.SphereGeometry(1, 10, 6).scale(.006, .026, .052), K.dark, '#101010', at(s * (x - .001), y, z)); }
        m.box(.56, .010, .014, K.dark, '#111', s * .30 - .08, my0 + .036, c.cab[0] + .10, 0, s * .05, 0); m.box(.05, .02, .16, K.dark, '#141414', s * .30, my0 + .028, c.cab[0] + .06); } }
    if (!lod) { m.add(new THREE.CylinderGeometry(.022, .022, .12, 10, 1, true), K.metal, '#6a6c6e', at(-.45, .29 + c.lift, c.L / 2 - .13, PI / 2, 0, 0)); m.add(new THREE.CylinderGeometry(.002, .003, .42, 5), K.dark, '#111', at(0, c.H + .16, c.cab[3] - .06, .7, 0, 0)); }
    for (const [f, [y, z, t]] of [[1, c.front], [0, c.back]]) { const d = f ? -1 : 1, M = new THREE.Matrix4().makeTranslation(0, y, z + d * .008).multiply(new THREE.Matrix4().makeRotationX(-d * t)); m.add(new THREE.BoxGeometry(.53, .125, .014), K.dark, '#111', M); m.add(new THREE.PlaneGeometry(.51, .11).applyMatrix4(at(0, 0, d * .010, 0, f ? PI : 0)), K.print, '#fff', M); }
  }
  if (taxi === 'petit') { // roof rack and sign
    const y = c.H + .07; for (const s of [-1, 1]) { m.box(.02, .02, 1.25, K.dark, '#17181a', s * .47, y, .55); m.box(.02, .02, 1.25, K.dark, '#17181a', s * .47, y + .08, .55); for (let i = 0; i < 4; i++) m.box(.016, .15, .016, K.dark, '#17181a', s * .47, y, -.05 + i * .4); } if (lod < 2) for (let i = 0; i < 6; i++) m.box(.94, .014, .025, K.dark, '#17181a', 0, y, -.05 + i * .24); for (const z of [-.06, 1.16]) m.box(.94, .02, .02, K.dark, '#17181a', 0, y + .08, z);
    m.box(.98, .2, .035, K.dark, '#121110', 0, y + .05, -.1); for (const f of [0, 1]) { const p = new THREE.PlaneGeometry(.96, .19), U = p.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, U.getX(i) * .5, 2 + U.getY(i)); m.add(p, K.print, '#fff', at(0, y + .05, -.1 + (f ? -.02 : .02), 0, f ? PI : 0, 0)); }
  }
  if (taxi === 'grand') m.box(.5, .13, .13, K.lamp + .4, '#f4efe0', 0, c.H + .08, -.2);
  // Share one attribute buffer for all pieces of a car.
  const N = B.N, X = m.k.length, T = N + X, f = (n, k = 3) => new n(T * k), p = f(Float32Array), n = f(Int8Array), l = f(Uint8Array), q = f(Float32Array), kind = f(Float32Array, 1), w = f(Float32Array, 1);
  for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) { p[i * 3 + j] = B.p[i * 4 + j] * B.s; n[i * 3 + j] = B.n[i * 4 + j] * 2; q[i * 3 + j] = B.n[i * 4 + j] / 63; l[i * 3 + j] = B.c[i * 4 + j]; } kind[i] = B.c[i * 4 + 3]; }
  for (let i = 0; i < X; i++) { const o = N + i, u = m.k[i] === K.paint ? m.n : m.q; for (let j = 0; j < 3; j++) { p[o * 3 + j] = m.p[i * 3 + j]; n[o * 3 + j] = m.n[i * 3 + j] * 126; q[o * 3 + j] = u[i * 3 + j]; l[o * 3 + j] = m.c[i * 3 + j] * 255; } kind[o] = m.k[i]; w[o] = m.w[i]; }
  // Replace only the old driver's index range. Keep the driver first
  // so parked vehicles still skip it, and draw the glass last.
  const ix=new (T<65536?Uint16Array:Uint32Array)(B.i.length-B.who+m.i.length);
  for(let i=0;i<m.i.length;i++)ix[i]=m.i[i]+N;
  ix.set(B.i.subarray(B.who),m.i.length);
  const g = new THREE.BufferGeometry(), a = (k, v, z, norm) => g.setAttribute(k, new THREE.BufferAttribute(v, z, norm)); a('position', p, 3); a('normal', n, 3, true); a('color', l, 3, true); a('aQ', q, 3); a('aKind', kind, 1); a('aWheel', w, 1); g.setIndex(new THREE.BufferAttribute(ix, 1)); Object.assign(g.userData, { car: c, taxi, who, glass: B.glass }); return g;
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
const DRIVER = `
// Head and shoulders turn together, with the head leading the movement.
// Weights fall to zero at the pelvis and at the two grips on the wheel.
if(aKind==15. || (aKind==17. && aSpin.w!=0.)) {
  float clock=abs(aSpin.w);
  float load=smoothstep(.82,.98,clock)*(1.-smoothstep(.98,1.1,clock));
  float look=smoothstep(.01,.32,clock)*(1.-smoothstep(.69,1.02,clock));
  float side=sign(aSpin.w);
  if(aQ.y>-.165 && abs(aQ.x)<.12 && abs(aQ.z)<.15) {
    float neck=smoothstep(-.165,-.095,aQ.y);
    float pitch=-.34*load*neck;
    float turn=(.74*look*side+aSpin.y*.58)*neck;
    mat2 nod=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
    mat2 pivot=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
    vec3 local=aQ+vec3(0.,.108,0.);
    pp-=local;
    local.yz=nod*local.yz; local.xz=pivot*local.xz;
    pp+=local;
    objectNormal.yz=nod*objectNormal.yz;
    objectNormal.xz=pivot*objectNormal.xz;
  }
  if(clock>0. && aQ.z>-.412) {
    float shoulder=smoothstep(-.63,-.25,aQ.y)*smoothstep(-.412,-.08,aQ.z);
    float rebound=smoothstep(.6,.81,clock)*(1.-smoothstep(.81,.95,clock));
    float lean=(.047*rebound-.147*load)*shoulder;
    float twist=.16*look*side*shoulder;
    mat2 flex=mat2(cos(lean),sin(lean),-sin(lean),cos(lean));
    mat2 turn=mat2(cos(twist),sin(twist),-sin(twist),cos(twist));
    vec3 origin=position-aQ-vec3(0.,.52,0.);
    vec3 body=pp-origin;
    body.yz=flex*body.yz;
    body.xz=turn*body.xz;
    body.xy+=vec2(.026*side*look,-.021*load+.006*rebound)*shoulder;
    objectNormal.yz=flex*objectNormal.yz;
    objectNormal.xz=turn*objectNormal.xz;
    float elbow=smoothstep(-.412,-.24,aQ.z)*(1.-smoothstep(-.24,-.084,aQ.z));
    elbow*=smoothstep(.08,.15,abs(aQ.x));
    body.xy+=vec2(sign(aQ.x)*.036,.016)*elbow*(load-.27*rebound);
    pp=origin+body;
  }
}`;
const FRAG = `uniform float uNight;uniform sampler2D tPrint;uniform vec4 uSize,uAxle,uWin,uCab,uStyle;
float R_,M_,C_,A_;vec3 E_;
float bnd(float x,float a,float b){float w=max(fwidth(x),1e-4)*.75;return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}
float edge(float d){return 1.-smoothstep(-.5,.5,d/max(fwidth(d),1e-5));}
float seam(float d,float w){float f=max(fwidth(d),1e-5);return (1.-smoothstep(w,w+f,abs(d)))*clamp(w*2./f,.0,1.);}
float rbox(vec2 p,vec2 h,float r){vec2 d=abs(p)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void over(inout vec3 c,vec3 k,float r,float m,float coat,float a){c=mix(c,k,a);R_=mix(R_,r,a);M_=mix(M_,m,a);C_=mix(C_,coat,a);}
float hq(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void vehicle(inout vec3 c){
  R_=.42;M_=.12;C_=1.;E_=vec3(0.);float k=floor(vK+.05),sub=fract(vK+.05);vec3 paint=c,black=vec3(.012,.013,.014);bool boxy=uStyle.y>.2&&uStyle.y<.4;float hz=uSize.x*.5,hw=uSize.y*.5,ax=abs(vP.x);
  float dirt=.5*(1.-smoothstep(.2,.62,vP.y))*(.5+.5*hq(floor(vP.zy*90.)));
  A_=1.;
  if(k>8.5){
    vec3 n=normalize(vQ);
    if(k<9.5){ // paint, with the gaps between the panels
      paint*=vN.r;c=paint;float sd=smoothstep(.45,.7,abs(n.x)),top=smoothstep(.5,.75,n.y),bk=smoothstep(.35,.6,n.z),y=vP.y,z=vP.z,belt=uWin.w,lo=uCab.z,s=0.,below=step(y,belt+.03)*step(lo+.05,y);
      float rr=length(vec2(z-uAxle.y,y-uAxle.z))-(uAxle.z+.13),ra=length(vec2(z-uAxle.x,y-uAxle.z))-(uAxle.z+.13);float zA=max(uWin.x-.05*(y-.6),0.*ra-9.),w=.0032;
      s=max(s,sd*below*max(seam(z-zA,w),seam(z-uWin.y+.02*(belt-y),w)));s=max(s,sd*below*seam(max(z-uWin.z,-rr),w)*step(z,uAxle.y+.5)*step(uWin.y,z));s=max(s,sd*seam(y-lo-.05,w)*step(zA,z)*step(z,uWin.z)*step(0.,rr));
      s=max(s,step(z,uCab.x+.10)*step(.55,y)*max(seam(ax-hw*.83,w)*step(-hz+.17,z)*(1.-sd),seam(z+hz-.17-.05*ax*ax,w)*step(.25,n.y)*step(ax,hw*.83)));
      float gate=step(uCab.y-.35,z);s=max(s,gate*step(.60,y)*step(y,belt+.05)*seam(ax-hw*.84,w)*(1.-sd));s=max(s,bk*seam(y-.60,w)*step(ax,hw*.84));
      s=max(s,sd*step(.0,vP.x)*seam(rbox(vec2(z-uAxle.y-.17,y-belt+.13),vec2(.075,.075),.03),.0025));
      c=mix(c,black,s*.94);R_=mix(R_,.9,s);C_*=1.-s;M_=mix(.0,.35,step(.1,abs(hq(vId)-.4))*step(max(vCar.r,max(vCar.g,vCar.b)),.62));
      // black plastics: sills, arches, rubbing strips, the bumpers of old or rugged cars
      float low=1.-smoothstep(-.004,.004,y-(uStyle.y>.5?.47:lo-.02));if(uStyle.y>.5)low=max(low,edge(min(rr,ra)+.055)*sd);if(boxy)low=max(low,max(step(hz-.30,abs(z)),1.-sd)*step(uCab.x+.0-.3,abs(z)+9.*step(abs(z),hz-.5))*bnd(y,.0,.515)*step(hz-.5,abs(z)));if(boxy||uStyle.z>.5)low=max(low,sd*bnd(y,.515,.565)*step(0.,min(rr,ra)-.01));
      over(c,vec3(.024)*vN.r,.70,0.,0.,low);
      if(uStyle.z>.5){vec2 q=vec2((z-(uWin.x+uWin.y)*.5)*sign(vP.x)*-1.,y-.70)/.26+.5;if(sd>.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec4 t=texture2D(tPrint,vec2(.5+q.x*.125,.875+q.y*.125));c=mix(c,t.rgb*vN.r,t.a*step(length(q-.5),.47));}}
      float mud=dirt+.5*(1.-smoothstep(.0,.26,min(rr,ra)))*sd*step(y,.75)*hq(floor(vP.zy*160.));c=mix(c,vec3(.30,.26,.21)*vN.r,mud*.32);R_=mix(R_,.8,mud*.5);C_*=1.-mud*.6;
    }else if(k<10.5){ // glass: seen through close by, dark farther off
      R_=.03;M_=0.;C_=0.;
      #ifdef SEE
        c=vec3(.004,.006,.006);A_=.46+.30*step(uWin.y,vP.z)*step(.5,abs(n.x));float dust=smoothstep(.12,.0,vP.y-uWin.w)*.10;c+=vec3(.3,.27,.22)*dust;A_+=dust*.5;
      #else
        c=vec3(.010,.013,.015)+vec3(.030,.033,.036)*bnd(vP.y,uWin.w+.16,uWin.w+.34);
      #endif
    }else if(k<11.5){R_=.04;M_=0.;C_=0.;c=vec3(.03);A_=.05;float rib=step(.86,fract(ax*30.));A_+=rib*.10*uCab.w;}
    else if(k<12.5){float w=fract(vP.y*34.);c=mix(vec3(.20,.002,.002),vec3(.09,.001,.001),step(.5,w));C_=.3;float rev=bnd(vP.y,uStyle.w-.02,uStyle.w+.04)*step(ax,hw*.86);c=mix(c,vec3(.42,.39,.37),rev);R_=.08;E_=vec3(1.,.04,.02)*(uNight*1.5+.02+vCar.w*4.5)*(1.-rev)*(.6+.4*w);}
    else if(k<13.5){float bulb=step(.6,vN.g);c=mix(vN*(.8+.35*sin(vP.x*260.)),vec3(.80,.83,.86),bulb);R_=mix(.34,.08,bulb);
      #ifdef SEE
        M_=mix(.25,.45,bulb);E_=vec3(1.,.94,.80)*uNight*mix(1.1,7.,bulb);
      #else
        M_=.2;c*=.6;E_=vec3(1.,.94,.80)*uNight*3.;
      #endif
    }else if(k<14.5){c=vN;R_=.92;C_=0.;M_=0.;}
    else if(k<15.5){
      c=vN;R_=.85;C_=0.;M_=0.;
      #ifdef CAB_PORTRAIT
        float h=hq(vId*2.7);
        if(vN.r<.048){
          c*=h>=.8?5.4:h>=.6?2.2:1.;
          c*=.96+.067*sin(730.*vQ.x+6.*sin(133.*vQ.y)+1.2*sin(971.*vQ.z));
        }else if(vQ.z<-.035 && abs(vQ.y)<.12 && abs(vQ.x)<.083) {
          vec2 eyes=h<.2?vec2(227.,175.):h<.4?vec2(1117.,184.):h<.6?vec2(1560.,175.):h<.8?vec2(672.,614.):vec2(1570.,608.);
          vec2 face=vec2(-vQ.x,.013-vQ.y)*vec2(1700.,1590.);
          float blend=smoothstep(.038,.088,-vQ.z)*(1.-smoothstep(127.,182.,abs(face.y)));
          vec3 albedo=texture2D(tDriver,(eyes+face)/vec2(1774.,887.),-.38).rgb;
          c=mix(c,albedo*clamp(vN.r/.37,.35,1.1),blend);
        }
      #endif
    }
    else if(k<16.5){c=vec3(.62,.24,.02);R_=.12;}
    else{float h=hq(vId*3.1);c=vN*(h<.25?vec3(.55,.54,.50):h<.45?vec3(.05,.08,.16):h<.6?vec3(.20,.03,.03):h<.8?vec3(.10,.13,.12):vec3(.30,.36,.42));
      #ifdef CAB_PORTRAIT
        float seam=abs(vQ.y+.162+.15*max(0.,-vQ.z));
        c*=.94-.22*(1.-smoothstep(.001,.004,seam));
        c*=1.+.045*sin(vQ.y*160.+7.*sin(vQ.x*24.));
      #endif
      R_=.9;C_=0.;M_=0.;}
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
      else{float r1=edge(rbox(vec2(ax-1.08,y-1.05),vec2(.06,.26),.03))*nose;over(c,vec3(.30,.008,.006),.1,0.,1.,r1);E_+=vec3(1.,.04,.02)*r1*(uNight*1.4+.03+vCar.w*4.);c=mix(c,vec3(.03),nose*edge(rbox(vec2(vP.x,y-.85),vec2(.75,.22),.02))*step(.4,fract(y*17.)));}
      c=mix(c,vec3(.02),1.-smoothstep(.33,.34,y));E_+=vec3(1.,.93,.78)*lit*uNight*.40*(.6+.4*bnd(y,1.7,2.4));
    }
    c=mix(c,vec3(.3,.26,.21),dirt*.22);
  }
}`;
let printTex;
/** Paint, glass, rubber and lamps in one material. `fine` adds a second, lacquer reflection. */
export function carMat(geo, night, fine = true, extra = {}) { return geo.groups.length ? [skin(geo, night, true, extra), skin(geo, night, true, extra, true)] : skin(geo, night, fine, extra); }
function skin(geo, night, fine, extra, see = false) {
  printTex ??= prints(); const c = geo.userData.car, m = fine ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }); m.envMapIntensity = 1.15;
  const V4 = (...a) => ({ value: new THREE.Vector4(...a) }), z = k => lerp(c.cab[0], c.cab[1], k), belt = c?.mirror[0], u = c ? { uSize: V4(c.L, c.W, c.H, 0), uAxle: V4(...c.ax, c.R, 0), uWin: V4(z(.055), z(c.pil[0]), z(c.pil[1]) + .03, belt), uCab: V4(c.cab[0], c.cab[1], .235 + c.lift, c.boxy), uStyle: V4(0, c.clad ? 1 : c.boxy ? .3 : 0, geo.userData.taxi === 'petit' ? 1 : 0, c.back[0] + .10) } : { uSize: V4(geo.userData.L, geo.userData.W, geo.userData.H, 0), uAxle: V4(0, 0, .3, 0), uWin: V4(0, 0, 0, 0), uCab: V4(0, 0, 0, 0), uStyle: V4(extra.ends ? 1 : 0, extra.front || 0, 0, 0) };
  if (see) { Object.assign(m, { transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.FrontSide }); m.defines.SEE = 1; } else if (fine && c) m.defines.SEE = 1;
  const driver=!!(fine && c && extra.drivers && !see);
  if(driver)m.defines.CAB_PORTRAIT=1;
  m.onBeforeCompile = s => {
    if(driver)s.uniforms.tDriver={value:extra.drivers};
    Object.assign(s.uniforms, u, { uNight: night, tPrint: { value: printTex } });
    s.vertexShader = `attribute vec3 color,aQ;attribute vec4 aSpin;attribute float aKind,aWheel;uniform vec4 uAxle;${HEAD}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal;vec3 pp=position;
      ${driver?DRIVER:''}
      if(aWheel>.5){float a=aSpin.x;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 ax=vec2(uAxle.z,aWheel<1.5?uAxle.x:uAxle.y);${c ? 'pp.yz=ax+r*(pp.yz-ax);objectNormal.yz=r*objectNormal.yz;if(aWheel<1.5){float b=aSpin.y;mat2 t=mat2(cos(b),sin(b),-sin(b),cos(b));vec2 o=vec2(sign(pp.x)*.75,uAxle.x);pp.xz=o+t*(pp.xz-o);objectNormal.xz=t*objectNormal.xz;}' : ''}}`)
      .replace('#include <begin_vertex>', `vec3 transformed=pp;vP=position;vQ=aQ;vK=aKind;vCar=vec4(1.);
      #ifdef USE_INSTANCING_COLOR
        vCar.rgb=instanceColor.rgb;vId=instanceColor.rg+(aSpin.z!=0.?vec2(abs(aSpin.z)):fract(instanceMatrix[3].xz*.137));
      #endif
      vN=color;vCar.w=aSpin.z<0.?1.:0.;`);
    s.fragmentShader = (driver?'uniform sampler2D tDriver;':'') + HEAD + '\n' + s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', `{float kk=floor(vK+.05);diffuseColor.rgb=${c ? 'kk==9.?vColor.rgb:vN' : 'vN'};vehicle(diffuseColor.rgb);${see ? 'diffuseColor=vec4(diffuseColor.rgb*A_,A_);' : ''}}`).replace('#include <premultiplied_alpha_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=R_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=M_;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=E_;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (fine ? 'material.clearcoat*=C_;' : ''));
    // instanceColor reaches the fragment as vColor
  };
  m.customProgramCacheKey = () => 'car' + fine + !!c + see; m.userData.u = u; return m;
}

/** The soft dark patch a vehicle leaves on the road. */
export function underShade(w, l) { const g = new THREE.PlaneGeometry(w + 1, l + 1).rotateX(-PI / 2).translate(0, .035, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: new THREE.Vector2(w / 2, l / 2) } }, vertexShader: 'varying vec2 v;void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec2 h;void main(){vec2 d=abs(v)-h+.45;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.45;gl_FragColor=vec4(0.,0.,0.,.72*(1.-smoothstep(-.55,.45,s)));}' }); return [g, m]; }
