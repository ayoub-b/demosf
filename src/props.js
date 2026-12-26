import { HALF, GREEN, AMBER } from './traffic.js';
// Palms, trees, lamps, signals, bus stops and parked cars.
import * as THREE from 'three';
import { grab, Shape, Scatter, paint, due, rest } from './kit.js';
import { seeded, Grid, closest, insideRings } from './city.js';
import { Kerbs } from './kerbs.js';
import { leafMat, barkMat, fronds, palmTrunk, ficus, ficusTrunk, hedge } from './plants.js';
import { buildTramway } from './tramway.js';
import { Clutter } from './clutter.js';
import { buildStreet } from './street.js';
import { VILLA, HOMES, SHOPS } from './mood.js';
import { buildGardens } from './gardens.js';
import { carsReady, carShape, carMat, underShade } from './cars.js';

/** Half car, half memory of every car parked in Casablanca. */
export const CARS = ['#dcdcd8', '#e6e5e1', '#a4a8aa', '#565c60', '#141618', '#1b1d20', '#6d1713', '#16294a', '#8d8068', '#2c4438', '#7f8c94', '#0f2230'].map(c => new THREE.Color(c));
export const TAXI = new THREE.Color('#c8120f');

export async function buildProps(scene, city, time, night, marks, cafes = []) {
  const clutter = new Clutter(city);
  const tramway = buildTramway(scene, city), r = seeded(11), trees = [], flat = [], palms = [], talls = [], benches = [], GREENS = ['#ffffff', '#e6f0d2', '#f4e9c8', '#d5e4d8', '#fff4da'].map(c => new THREE.Color(c)), lamps = [], cars = [];
  const leaf = leafMat(time), bloom = leafMat(time, true), bark = barkMat('bark'), scars = barkMat('palmbark'), plain = paint();
  const clear = (x, z, d) => city.clearance(x, z, d) >= d, park = city.ground.green.map(p => p[0]);
  const treeAt = (x, z, p, big = 0) => { const s = p === 2 ? .8 + r() * .45 : p ? .85 + r() * .55 : .75 + r() * .55 + big * (.3 + r() * .5); (p === 2 ? talls : p ? palms : trees).push({ x, z, yaw: r() * 6.28, s, sy: s * (.9 + r() * .3), sz: s, color: GREENS[Math.floor(r() * 5)] }); };
  for (const [x, z] of city.trees) if (marks.every(m => Math.hypot(m[0] - x, m[1] - z) > m[2])) treeAt(x, z, r() < .62 ? r() < .45 ? 2 : 1 : 0);
  const lines = new Grid(20); for (const t of city.trams) if (t.length > 200) for (let i = 2; i < t.pts.length; i += 2) lines.addSegment(t.pts[i - 2], t.pts[i - 1], t.pts[i], t.pts[i + 1], [t.pts[i - 2], t.pts[i - 1], t.pts[i], t.pts[i + 1]], 0); const track = (x, z) => { let hit = false; lines.near(x, z, 2.4, q => { hit ||= closest(x, z, q[0], q[1], q[2], q[3]).d < 2.4; }); return hit; };
  const near = (x, z, e) => { if (e.path.project(x, z).d < e.w / 2 - 1.1) return true; const s = city.nearestStreet(x, z, q => q !== e && q.kind <= 4, 30); return s && s.d < s.edge.w / 2 + .6; };
  for (const e of city.edges) {
    if (due()) await rest(); if (!city.main[e.a]) continue; const wide = e.kind <= 1 && e.side >= 2, mid = e.kind === 2 && e.side >= 1.8;
    if ((wide || mid) && e.len > 26) { const isPalm = ((e.name * 2654435761) >>> 0) % 5 < (wide ? 3 : 1); for (let s = 13; s < e.len - 10; s += 13) for (const k of [-1, 1]) { const p = e.path.at(s), o = (e.w / 2 + .9) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (r() < .82 && clear(x, z, 1.1) && !near(x, z, e) && (isPalm || clear(x, z, 2)) && !track(x, z)) treeAt(x, z, isPalm ? e.name % 2 ? 2 : 1 : 0); } }
    if (e.mood === VILLA && e.kind > 1 && e.kind < 5 && e.len > 14 && e.side >= 1.5) { const kind = ((e.name * 2654435761) >>> 0) % 10, gap = kind < 5 ? 8 : 12; if (kind < 9) for (let s = 6 + r() * 3; s < e.len - 6; s += gap) for (const k of [-1, 1]) { const p = e.path.at(s), o = (e.w / 2 + .75) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (r() < .84 && clear(x, z, .7) && !near(x, z, e) && marks.every(m => Math.hypot(m[0] - x, m[1] - z) > 4)) { if (kind < 5) { const s = .82 + r() * .3; flat.push({ x, z, yaw: r() * 6.28, s, sy: .82 + r() * .16, sz: s, color: GREENS[Math.floor(r() * 5)] }); } else treeAt(x, z, kind < 7 ? 2 : kind < 8 ? 1 : 0); } } } // the villa quarters have their trees clipped flat, or tall thin palms
    if (e.kind <= 3 && e.w > 4.6) for (let s = 7 + r() * 8, i = 0; s < e.len - 5; s += 30, i++) { const p = e.path.at(s), k = i % 2 ? 1 : -1, o = (e.w / 2 + .45) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (clear(x, z, .4) && !near(x, z, e) && !track(x, z)) lamps.push({ x, z, yaw: Math.atan2(-k * -p.dz, k * p.dx), wide: wide && e.name % 3 < 2 }); }
    if ((e.kind === 2 || e.kind === 3) && e.w >= 6.6 && !e.rail) for (let s = 12; s < e.len - 12; s += 6) { if (r() > (e.mood === VILLA ? .15 : e.mood === HOMES || e.mood === SHOPS ? .5 : .36)) continue; const p = e.path.at(s), k = r() < .6 ? 1 : -1, o = (e.w / 2 - .95) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (near(x, z, e) || city.railed(x, z, 3)) continue; const o2 = city.nearestStreet(x, z, q => q !== e && q.kind <= 5, 30); if (o2 && o2.d < Math.max(2.6, o2.edge.w / 2 + 1.4) || e.path.project(x, z).d < e.w / 2 - 1.1) continue; const taxi = r() < (e.mood === VILLA ? 0 : .1), fy = k > 0 ? 1 : -1; cars.push({ x, z, yaw: Math.atan2(p.dx * fy, -p.dz * fy), s: .94 + r() * .1, ...pick(r, taxi) }); city.addSolid(x - p.dx * 1.3, z - p.dz * 1.3, x + p.dx * 1.3, z + p.dz * 1.3, .8); }
  }
  const mopeds = []; for (const e of city.edges) { // in rows between the trees and the shop fronts
    if (due()) await rest();     if (e.kind < 1 || e.kind > 4 || !city.main[e.a] || e.len < 24 || r() > (e.mood === VILLA ? .03 : .42)) continue; const k = r() < .5 ? 1 : -1, n = 1 + Math.floor(r() * 5), s0 = 9 + r() * (e.len - 18 - n * .7); for (let i = 0; i < n; i++) { const p = e.path.at(Math.max(2, s0 + i * .72)), o = (e.w / 2 + 1.15) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (!clear(x, z, .95) || near(x, z, e) || track(x, z) || !city.open(x, z, x, z, .75)) continue; mopeds.push({ x, z, yaw: Math.atan2(-p.dz * -k, p.dx * -k) + (r() - .5) * .16, s: .96 + r() * .08, color: MOPEDS[Math.floor(r() * MOPEDS.length)] }); city.addSolid(x + p.dz * .4, z - p.dx * .4, x - p.dz * .4, z + p.dx * .4, .3); } }
  for (const p of [...city.ground.green, ...city.ground.dirt]) { // the parks and gardens the map leaves bare, and a few trees gone wild on waste ground
    let a = 0; const q = p[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { a += q[j] * q[i + 1] - q[i] * q[j + 1]; x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
    const inside = (x, z) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > z) !== (q[j + 1] > z) && x < (q[j] - q[i]) * (z - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; };
    for (let i = Math.min(130, Math.abs(a / 2) / (city.ground.dirt.includes(p) ? 1100 : 260)); i > 0; i--) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!inside(x, z) || !clear(x, z, 2)) continue; const s = city.nearestStreet(x, z, () => true, 30); if (s && s.d < s.edge.w / 2 + 1.5) continue; if (marks.every(m => Math.hypot(m[0] - x, m[1] - z) > m[2])) treeAt(x, z, r() < .4 ? 1 : 0, r()); }
  }
  // the long palm walks of the big park, with benches between the trunks
  const big = city.ground.green.map(p => p[0]).filter(q => { let a = 0; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) a += q[j] * q[i + 1] - q[i] * q[j + 1]; return Math.abs(a) > 60000; });
  for (const e of city.edges) { if (due()) await rest(); if (e.kind < 4 || e.len < 24) continue; const m = e.path.at(e.len / 2); if (!big.some(q => insideRings(m.x, m.z, [q]))) continue; const walk = ((e.name + e.kind) * 7 + Math.round(e.len)) % 3 > 0; for (let s = 5; s < e.len - 4; s += 8) for (const k of [-1, 1]) { const p = e.path.at(s), o = (e.w / 2 + 1.5) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (!clear(x, z, 1.2) || near(x, z, e) || track(x, z) || !city.open(x, z, x, z, .5)) continue; treeAt(x, z, walk ? 2 : 0, .6); if (s % 16 < 8) { const q = e.path.at(s + 4), o2 = (e.w / 2 + .9) * k, X = q.x - q.dz * o2, Z = q.z + q.dx * o2; if (clear(X, Z, .8) && !near(X, Z, e) && city.open(X, Z, X, Z, .4)) { benches.push({ x: X, z: Z, yaw: Math.atan2(q.dz * k, -q.dx * k), s: 1 }); city.addSolid(X - q.dx * .7, Z - q.dz * .7, X + q.dx * .7, Z + q.dz * .7, .25); } } } }
  // The two palms framing the café's balcony on the Sour Jdid side.
  for (const s of [-1,1]) talls.push({ x:-33.18+3.86*s, z:-1123.88-1.56*s,
    yaw:1.6+s, s:.83, sy:.92+.04*s, sz:.83, color:GREENS[1] });
  for (const t of [...trees, ...flat, ...palms, ...talls]) city.addSolid(t.x, t.z, t.x + .01, t.z, .28);
  city.garden.slice(0, 3).forEach((l, k) => { for (let i = 0; i < l.length; i += 2) { const x = l[i], z = l[i + 1], q = Math.abs(Math.sin(x * 12.9 + z * 78.2)) % 1; [trees, palms, talls][k].push({ x, z, yaw: q * 40, s: .72 + q * .4, sy: .72 + q * .45, sz: .72 + q * .4, color: GREENS[Math.floor(q * 97) % 5] }); } }); // the tall trees of the gardens, behind their walls
  const lamp = new Shape().cyl(.045, .08, 6.2, 12, { at: [0, 3.9, 0], color: '#6fa9c9' }).cyl(.11, .15, .75, 12, { at: [0, .5, 0], color: '#6fa9c9' }).cyl(.17, .20, .14, 12, { at: [0, .07, 0], color: '#6fa9c9' }).cyl(.14, .14, .05, 12, { at: [0, .9, 0], color: '#6fa9c9' }).cyl(.08, .08, .05, 12, { at: [0, 6.8, 0], color: '#6fa9c9' }).box(.12, .3, .01, { at: [0, .5, -.145], color: '#1c2624' }).tube([[0, 6.8, 0], [0, 7.3, -.35], [0, 7.4, -1.5]], .035, { color: '#6fa9c9' }).box(.26, .07, .72, { at: [0, 7.42, -1.72], color: '#86929a' }).build(), head = new Shape().box(.2, .04, .5, { at: [0, 7.37, -1.75] }).build();
  const headM = new THREE.MeshStandardMaterial({ color: '#dcd8cc', emissive: '#ffbf73', emissiveIntensity: 0 });
  const pool = new THREE.CircleGeometry(9, 28).rotateX(-Math.PI / 2).translate(0, .05, -1.7), poolM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: night }, vertexShader: 'varying vec2 v;void main(){v=vec2(position.x,position.z+1.7)/9.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uNight;void main(){float d=max(0.,1.-length(v));gl_FragColor=vec4(vec3(1.,.62,.27)*d*d*.42*uNight,1.);}' });
  const sig = new Shape().cyl(.05, .06, 3, 6, { at: [0, 1.5, 0], color: '#23282a' }).box(.26, .78, .2, { at: [0, 3, -.05], color: '#1a1d1f' }).ball(.09, { at: [0, 3.26, -.15], color: '#ff2719', move: 3 }, 8).ball(.09, { at: [0, 3, -.15], color: '#ffad16', move: 2 }, 8).ball(.1, { at: [0, 2.74, -.16], color: '#25e279', move: 1 }, 8).build();
  const stop = new Shape().box(3.6, .1, 1.5, { at: [0, 2.5, 0], color: '#23486f' }).box(3.4, 1.9, .05, { at: [0, 1.4, .65], color: '#a9c0c6' }).box(2.6, .08, .45, { at: [0, .5, .35], color: '#8a6a45' }).cyl(.05, .05, 2.5, 6, { at: [-1.7, 1.25, .6], color: '#333' }).cyl(.05, .05, 2.5, 6, { at: [1.7, 1.25, .6], color: '#333' }).build();
  /** On the pavement next to a point of the map: along the street and on either side, wherever no other road or track runs. */
  const lampsMaterial = paint({
    uniforms: { uClock: time }, vary: 'varying vec3 vLamp;',
    move: `float t=mod(uClock+(abs(instanceMatrix[2].x)>abs(instanceMatrix[2].z)?${HALF}.:0.),${2*HALF}.);
      float state=t<${GREEN}.?1.:t<${GREEN+AMBER}.?2.:3.;
      vLamp=vec3(0.);
      if(aMove>.5){if(abs(aMove-state)<.25)vLamp=color.rgb*3.5;else vColor.rgb*=.045;}`,
    lit: 'totalEmissiveRadiance+=vLamp;'
  });
  const beside = (l, out) => l.map(([x, z]) => { const s = city.nearestStreet(x, z, e => e.kind <= 3, 40); if (!s) return null; const e = s.edge, c = e.path.at(s.s), k0 = (x - c.x) * -c.dz + (z - c.z) * c.dx >= 0 ? 1 : -1; for (const d of [0, 3, -3, 6, -6, 10, -10, 14, -14]) for (const k of [k0, -k0]) { const u = s.s + d; if (u < 0 || u > e.len) continue; const p = e.path.at(u), o = (e.w / 2 + out) * k, X = p.x - p.dz * o, Z = p.z + p.dx * o; if (clear(X, Z, .3) && city.open(X, Z, X, Z, .1) && !city.railed(X, Z, 2)) {
        if (l === city.signals) {
          const dir = e.one ? 1 : k;
          (e.signals ||= []).push({ dir, s: dir > 0 ? u : e.len - u, cross: Math.abs(p.dx) > Math.abs(p.dz) });
          return { x: X, z: Z, yaw: Math.atan2(-p.dx * dir, p.dz * dir) };
        }
        return { x: X, z: Z, yaw: Math.atan2(p.dz * k, p.dx * k) };
      } } return null; }).filter(Boolean);
  const covered = cars.filter((_, i) => i % 19 === 7); for (const c of covered) cars.splice(cars.indexOf(c), 1);
  await rest(); await Promise.all([carsReady, mopedsReady]); const models = []; for (const [k, shape, tx] of FLEET) { const g = []; for (const i of [0, 1, 2]) { g.push(carShape(shape, i, tx, true)); if (due()) await rest(); } models.push([k, g]); }
  const S = (i, g, m, o) => new Scatter(scene, i, g, m, o), list = [
    S(palms, fronds(52, 7, 8), leaf, { max: 60, cap: 120, shadow: true, step: 8 }), S(palms, fronds(34, 4, 8, 1.15), leaf, { min: 60, max: 240, cap: 900, shadow: true }), S(palms, fronds(17, 3, 8, 1.7), leaf, { min: 240, max: 1500, cap: 3500 }), S(palms, palmTrunk(8, 14), scars, { max: 150, cap: 600, shadow: true }), S(palms, palmTrunk(8, 5), scars, { min: 150, max: 1100, cap: 3000 }),
    S(talls, fronds(44, 5, 13, 1, .62), leaf, { max: 60, cap: 120, shadow: true, step: 8 }), S(talls, fronds(30, 3, 13, 1.2, .62), leaf, { min: 60, max: 240, cap: 900, shadow: true }), S(talls, fronds(14, 2, 13, 1.8, .62), leaf, { min: 240, max: 1500, cap: 3000 }), S(talls, palmTrunk(13, 10, .62), bark, { max: 150, cap: 500, shadow: true }), S(talls, palmTrunk(13, 5, .62), bark, { min: 150, max: 1100, cap: 2500 }),
    S(benches, new Shape().box(1.7, .05, .13, { at: [0, .45, -.16], color: '#7a5230' }).box(1.7, .05, .13, { at: [0, .45, 0], color: '#7a5230' }).box(1.7, .05, .13, { at: [0, .45, .16], color: '#7a5230' }).box(1.7, .13, .04, { at: [0, .66, .26], rot: [.2, 0, 0], color: '#7a5230' }).box(1.7, .13, .04, { at: [0, .84, .30], rot: [.2, 0, 0], color: '#7a5230' }).box(.06, .45, .42, { at: [-.7, .22, .03], color: '#23282a' }).box(.06, .45, .42, { at: [.7, .22, .03], color: '#23282a' }).build(), plain, { max: 140, cap: 200, shadow: true }),
    ...[0, 1].flatMap(k => { const l = trees.filter((_, i) => i % 2 === k); return [S(l, ficus(330, .62, k), leaf, { max: 45, cap: 90, shadow: true, step: 8 }), S(l, ficus(110, 1.0, k), leaf, { min: 45, max: 170, cap: 450, shadow: true }), S(l, ficus(40, 1.5, k), leaf, { min: 170, max: 1200, cap: 2000 }), S(l, ficusTrunk(9, k), bark, { max: 42, cap: 90, shadow: true, step: 8 }), S(l, ficusTrunk(5, k, 3), bark, { min: 42, max: 140, cap: 300, shadow: true })]; }), S(flat, ficus(380, .56, 2), leaf, { max: 42, cap: 50, shadow: true, step: 8 }), S(flat, ficus(120, .95, 2), leaf, { min: 42, max: 160, cap: 200, shadow: true }), S(flat, ficus(44, 1.45, 2), leaf, { min: 160, max: 1100, cap: 900 }), S(flat, ficusTrunk(8, 2, 5), bark, { max: 34, cap: 40, shadow: true, step: 8 }), S(flat, ficusTrunk(4, 2, 2), bark, { min: 34, max: 260, cap: 300, shadow: true }), S(trees, new THREE.CylinderGeometry(.13, .2, 3, 5).translate(0, 1.5, 0), bark, { min: 120, max: 700, cap: 2000 }),
    S(lamps, lamp, plain, { max: 320, cap: 900 }), S(lamps, head, headM, { max: 700, cap: 2500 }), S(lamps, pool, poolM, { max: 420, cap: 1200 }),
    S(beside(city.signals, .5), sig, lampsMaterial, { max: 260 }), S(beside(city.stops, 1.3), stop, plain, { max: 300, shadow: true }),
...models.flatMap(([k, g]) => { const l = cars.filter(c => c.model === k).map(c => ({ ...c, s: 1 })); return [S(l, g[0], carMat(g[0], night), { max: 34, cap: 40, shadow: true, step: 6 }), S(l, g[1], carMat(g[1], night, false), { min: 34, max: 75, cap: 200, shadow: true, step: 6 }), S(l, g[2], carMat(g[2], night, false), { min: 75, max: 480, cap: 1200 })]; }), S(cars, ...underShade(1.75, 4.2), { max: 220, cap: 500 })];
  const hedges = [], wallS = []; for (const w of city.walls) { if (w.seed !== undefined) continue; for (let i = 2; i < w.pts.length; i += 2) { const x = w.pts[i - 2], z = w.pts[i - 1], X = w.pts[i], Z = w.pts[i + 1], l = Math.hypot(X - x, Z - z); if (w.hedge) { const n = Math.max(1, Math.round(l)); for (let k = 0; k < n; k++) hedges.push({ x: x + (X - x) * (k + .5) / n, z: z + (Z - z) * (k + .5) / n, yaw: Math.atan2(X - x, -(Z - z)) + (k % 2) * Math.PI, s: 1, sy: .92 + r() * .16, sz: l / n }); } else wallS.push({ x: (x + X) / 2, z: (z + Z) / 2, yaw: Math.atan2(X - x, -(Z - z)), s: 1, sy: 1, sz: l }); } }
  list.push(S(wallS, new Shape().box(.3, 2.2, 1, { at: [0, 1.1, 0], color: '#e9dfcc' }).box(.44, .14, 1, { at: [0, 2.26, 0], color: '#cdbb9b' }).build(), plain, { max: 900, shadow: true }), S(hedges, hedge(30), leaf, { max: 45, cap: 500, shadow: true, step: 8 }), S(hedges, hedge(9), leaf, { min: 45, max: 420, cap: 3500, shadow: true }));
  await rest(); const G = buildGardens(scene, city, { leaf, bloom, lit: headM, clutter }); list.push(...G.scatters);
  list.push(new Kerbs(scene, city));
  for (const e of city.edges) { if (due()) await rest(); if (e.kind < 1 || e.kind > 5 || !city.main[e.a] || e.len < 24) continue; const q = clutter.r;
    for (let s = 10 + q() * 40; s < e.len - 9; s += 45 + q() * 70) { const p = e.path.at(s), k = q() < .5 ? 1 : -1, o = (e.w / 2 + .75) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (e.mood !== VILLA && q() < .6 && clear(x, z, 1) && !near(x, z, e) && !track(x, z) && city.open(x, z, x, z, .35)) clutter.byKerb(x, z, Math.atan2(p.dz * k, -p.dx * k)); }
    for (let s = q() * 40; s < e.len - 6; s += 50 + q() * 40) { const p = e.path.at(s), o = (q() - .5) * e.w * .5; if (!track(p.x - p.dz * o, p.z + p.dx * o)) clutter.put('lid', p.x - p.dz * o, p.z + p.dx * o, q() * 6, { y: .035 }); } }
  for (const t of cafes) clutter.cafe(t); for (const c of covered) clutter.put('car', c.x, c.z, c.yaw, { color: ['#ffffff', '#cfd3d8', '#b9a88c'][Math.floor(clutter.r() * 3)] });
  const mm = mopedMat(), street = buildStreet(scene, city, time, lamps, clutter); list.push(await clutter.build(scene)); list.push(...street.scatters, ...tramway.scatters, S(mopeds, mopedShape(0), mm, { max: 13, cap: 24, shadow: true, step: 3 }), S(mopeds, mopedShape(1), mm, { min: 13, max: 95, cap: 160, shadow: true, step: 3 })); return { guards: G.guards, clutter: clutter.list, parked: cars, wires: tramway.wires, carts: street.carts, benches, shiny: list.flatMap(l => l.mesh.material).filter(m => m.userData.u), scatters: list, light: () => { headM.emissiveIntensity = night.value * 5; } };
}
/** A step-through moped, as they lean along every pavement. The panels take the instance colour. */
/** The moped, modelled by scripts/blender/moped.py: whole, and simpler for further away. */
const MOPED = {};
export const mopedsReady = (async () => {
  const b = await (await grab(new URL('../assets/moped.bin', import.meta.url).href)).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  for (const [k, [o, N, I, s]] of Object.entries(h)) {
    const a = 4 + n + o, q = new Int16Array(b, a, N * 4), nr = new Int8Array(b, a + N * 8, N * 4), c = new Uint8Array(b, a + N * 12, N * 4), P = new Float32Array(N * 3), D = new Int8Array(N * 4), C = new Uint8Array(N * 3), T = new Uint8Array(N); for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) { P[i * 3 + j] = q[i * 4 + j] * s; D[i * 4 + j] = nr[i * 4 + j]; C[i * 3 + j] = c[i * 4 + j]; } T[i] = c[i * 4 + 3]; }
    const g = MOPED[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(D, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('aTint', new THREE.BufferAttribute(T, 1, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, a + N * 16, I), 1));
  }
})(); mopedsReady.catch(() => {});
export function mopedShape(lod) { const a = MOPED['moped' + lod], g = new THREE.BufferGeometry(); for (const k in a.attributes) g.setAttribute(k, a.attributes[k]); return g.setIndex(a.index); }
/** Enamel, bright steel and rubber told apart by their own colour; road dust low down. */
export function mopedMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float aTint;varying vec4 vPart;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb=mix(color.rgb,instanceColor.rgb*color.rgb,aTint);
      #endif
      vPart=vec4(position,aTint);`);
    s.fragmentShader = 'varying vec4 vPart;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pale=max(vColor.r,max(vColor.g,vColor.b)),grey=1.-smoothstep(.02,.12,(pale-min(vColor.r,min(vColor.g,vColor.b)))/max(pale,.01)),steel=grey*(1.-vPart.w)*smoothstep(.12,.28,pale);
      float dust=smoothstep(.55,.02,vPart.y)*(.35+.65*fract(sin(dot(floor(vPart.xyz*90.),vec3(12.9,78.2,37.7)))*43758.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.17,.125),dust*.38);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.62,.26,vPart.w),.24,steel)+dust*.3;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=steel*.9*(1.-dust*.5);');
  };
  return m;
}
/** An open helmet with its peak; the middle is the middle of the head. */
export function helmet() { return new Shape().add(new THREE.SphereGeometry(.142, 18, 10, 0, 6.2832, 0, 1.5), { at: [0, .03, 0], scale: [.92, 1.04, 1.1], tint: 1 }).add(new THREE.CylinderGeometry(.142, .132, .11, 16, 1, true, .95 - Math.PI / 2 - .35, 4.0 + .5), { at: [0, -.015, 0], rot: [0, Math.PI / 2 - .05, 0], scale: [.92, 1, 1.1], tint: 1 }).torus(.142, .008, { at: [0, .038, 0], rot: [Math.PI / 2, 0, 0], scale: [.92, 1.1, 1], color: '#17181a' }, 5, 20).box(.17, .012, .07, { at: [0, .055, -.165], rot: [.18, 0, 0], color: '#17181a' }).build(); }
export const MOPEDS = ['#a3221c', '#1f4e86', '#1c1d20', '#c9c7c0', '#2c6a4a', '#d08a1e', '#5a6066'].map(c => new THREE.Color(c));
/** Which cars one meets: name, body, taxi livery. */
export const FLEET = [['taxi', 'sedan', 'petit'], ['uno', 'box', 'petit'], ['box', 'box', ''], ['grand', 'lodgy', 'grand'], ['sedan', 'sedan', ''], ['hatch', 'hatch', ''], ['van', 'van', ''], ['suv', 'suv', '']];
const GRAND = new THREE.Color('#efeee9');
export function pick(r, taxi) { if (taxi) return r() < .82 ? { model: r() < .62 ? 'taxi' : 'uno', color: TAXI, taxi } : { model: 'grand', color: GRAND, taxi }; const q = r(), c = CARS[Math.floor(r() * CARS.length)]; return { model: q < .34 ? 'sedan' : q < .58 ? 'hatch' : q < .68 ? 'box' : q < .84 ? 'suv' : 'van', color: q > .84 && r() < .6 ? CARS[0] : c }; }
