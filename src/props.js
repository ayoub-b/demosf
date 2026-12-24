// Palms, trees, lamps, signals, bus stops and parked cars.
import * as THREE from 'three';
import { Shape, Scatter, paint } from './kit.js';
import { seeded, Grid, closest } from './city.js';
import { leafMat, barkMat, fronds, palmTrunk, ficus, ficusTrunk } from './plants.js';
import { buildTramway } from './tramway.js';
import { carShape, carMat, underShade } from './cars.js';

/** Half car, half memory of every car parked in Casablanca. */
export const CARS = ['#dcdcd8', '#e6e5e1', '#a4a8aa', '#565c60', '#141618', '#1b1d20', '#6d1713', '#16294a', '#8d8068', '#2c4438', '#7f8c94', '#0f2230'].map(c => new THREE.Color(c));
export const TAXI = new THREE.Color('#c8120f');

export function buildProps(scene, city, time, night, marks) {
  const tramway = buildTramway(scene, city), r = seeded(11), trees = [], palms = [], lamps = [], cars = [];
  const leaf = leafMat(time), bark = barkMat('bark'), scars = barkMat('palmbark'), plain = paint();
  const clear = (x, z, d) => city.clearance(x, z, d) >= d, park = city.ground.green.map(p => p[0]);
  const treeAt = (x, z, p) => (p ? palms : trees).push({ x, z, yaw: r() * 6.28, s: p ? .85 + r() * .55 : .8 + r() * .5 });
  for (const [x, z] of city.trees) if (marks.every(m => Math.hypot(m[0] - x, m[1] - z) > m[2])) treeAt(x, z, r() < .62);
  const lines = new Grid(20); for (const t of city.trams) if (t.length > 200) for (let i = 2; i < t.pts.length; i += 2) lines.addSegment(t.pts[i - 2], t.pts[i - 1], t.pts[i], t.pts[i + 1], [t.pts[i - 2], t.pts[i - 1], t.pts[i], t.pts[i + 1]], 0); const track = (x, z) => { let hit = false; lines.near(x, z, 2.4, q => { hit ||= closest(x, z, q[0], q[1], q[2], q[3]).d < 2.4; }); return hit; };
  const near = (x, z, e) => { if (e.path.project(x, z).d < e.w / 2 - 1.1) return true; const s = city.nearestStreet(x, z, q => q !== e && q.kind <= 4, 30); return s && s.d < s.edge.w / 2 + .6; };
  for (const e of city.edges) {
    if (!city.main[e.a]) continue; const wide = e.kind <= 1 && e.side >= 2, mid = e.kind === 2 && e.side >= 1.8;
    if ((wide || mid) && e.len > 26) { const isPalm = ((e.name * 2654435761) >>> 0) % 5 < (wide ? 3 : 1); for (let s = 13; s < e.len - 10; s += 13) for (const k of [-1, 1]) { const p = e.path.at(s), o = (e.w / 2 + .9) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (r() < .82 && clear(x, z, 1.1) && !near(x, z, e) && (isPalm || clear(x, z, 2)) && !track(x, z)) treeAt(x, z, isPalm); } }
    if (e.kind <= 3 && e.w > 4.6) for (let s = 7 + r() * 8, i = 0; s < e.len - 5; s += 30, i++) { const p = e.path.at(s), k = i % 2 ? 1 : -1, o = (e.w / 2 + .45) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (clear(x, z, .4) && !near(x, z, e) && !track(x, z)) lamps.push({ x, z, yaw: Math.atan2(-k * -p.dz, k * p.dx) }); }
    if ((e.kind === 2 || e.kind === 3) && e.w >= 6.6) for (let s = 12; s < e.len - 12; s += 6) { if (r() > .4) continue; const p = e.path.at(s), k = r() < .6 ? 1 : -1, o = (e.w / 2 - .95) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (near(x, z, e)) continue; const o2 = city.nearestStreet(x, z, q => q !== e && q.kind <= 5, 30); if (o2 && o2.d < Math.max(2.6, o2.edge.w / 2 + 1.4) || e.path.project(x, z).d < e.w / 2 - 1.1) continue; const taxi = r() < .1, fy = k > 0 ? 1 : -1; cars.push({ x, z, yaw: Math.atan2(p.dx * fy, -p.dz * fy), s: .94 + r() * .1, ...pick(r, taxi) }); city.addSolid(x - p.dx * 1.3, z - p.dz * 1.3, x + p.dx * 1.3, z + p.dz * 1.3, .8); }
  }
  for (const p of city.ground.green) { // the parks and gardens the map leaves bare
    let a = 0; const q = p[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { a += q[j] * q[i + 1] - q[i] * q[j + 1]; x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
    const inside = (x, z) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > z) !== (q[j + 1] > z) && x < (q[j] - q[i]) * (z - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; };
    for (let i = Math.min(130, Math.abs(a / 2) / 260); i > 0; i--) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!inside(x, z) || !clear(x, z, 2)) continue; const s = city.nearestStreet(x, z, () => true, 30); if (s && s.d < s.edge.w / 2 + 1.5) continue; if (marks.every(m => Math.hypot(m[0] - x, m[1] - z) > m[2])) treeAt(x, z, r() < .4); }
  }
  for (const t of [...trees, ...palms]) city.addSolid(t.x, t.z, t.x + .01, t.z, .28);
  const lamp = new Shape().cyl(.045, .08, 6.2, 12, { at: [0, 3.9, 0], color: '#6fa9c9' }).cyl(.11, .15, .75, 12, { at: [0, .5, 0], color: '#6fa9c9' }).cyl(.17, .20, .14, 12, { at: [0, .07, 0], color: '#6fa9c9' }).cyl(.14, .14, .05, 12, { at: [0, .9, 0], color: '#6fa9c9' }).cyl(.08, .08, .05, 12, { at: [0, 6.8, 0], color: '#6fa9c9' }).box(.12, .3, .01, { at: [0, .5, -.145], color: '#1c2624' }).tube([[0, 6.8, 0], [0, 7.3, -.35], [0, 7.4, -1.5]], .035, { color: '#6fa9c9' }).box(.26, .07, .72, { at: [0, 7.42, -1.72], color: '#86929a' }).build(), head = new Shape().box(.2, .04, .5, { at: [0, 7.37, -1.75] }).build();
  const headM = new THREE.MeshStandardMaterial({ color: '#dcd8cc', emissive: '#ffbf73', emissiveIntensity: 0 });
  const pool = new THREE.CircleGeometry(9, 28).rotateX(-Math.PI / 2).translate(0, .05, -1.7), poolM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: night }, vertexShader: 'varying vec2 v;void main(){v=vec2(position.x,position.z+1.7)/9.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uNight;void main(){float d=max(0.,1.-length(v));gl_FragColor=vec4(vec3(1.,.62,.27)*d*d*.42*uNight,1.);}' });
  const sig = new Shape().cyl(.05, .06, 3, 6, { at: [0, 1.5, 0], color: '#23282a' }).box(.26, .78, .2, { at: [0, 3, -.05], color: '#1a1d1f' }).ball(.09, { at: [0, 3.26, -.15], color: '#5a1512' }, 8).ball(.09, { at: [0, 3, -.15], color: '#5b4312' }, 8).ball(.1, { at: [0, 2.74, -.16], color: '#27e08a' }, 8).build();
  const stop = new Shape().box(3.6, .1, 1.5, { at: [0, 2.5, 0], color: '#23486f' }).box(3.4, 1.9, .05, { at: [0, 1.4, .65], color: '#a9c0c6' }).box(2.6, .08, .45, { at: [0, .5, .35], color: '#8a6a45' }).cyl(.05, .05, 2.5, 6, { at: [-1.7, 1.25, .6], color: '#333' }).cyl(.05, .05, 2.5, 6, { at: [1.7, 1.25, .6], color: '#333' }).build();
  const beside = (l, out) => l.map(([x, z]) => { const s = city.nearestStreet(x, z, e => e.kind <= 3, 40); if (!s) return null; const p = s.edge.path.at(s.s), k = (x - p.x) * -p.dz + (z - p.z) * p.dx >= 0 ? 1 : -1, o = (s.edge.w / 2 + out) * k; return { x: p.x - p.dz * o, z: p.z + p.dx * o, yaw: Math.atan2(p.dz * k, p.dx * k) }; }).filter(t => t && clear(t.x, t.z, .3));
  const S = (i, g, m, o) => new Scatter(scene, i, g, m, o), list = [
    S(palms, fronds(52, 7, 8), leaf, { max: 60, cap: 120, shadow: true, step: 8 }), S(palms, fronds(34, 4, 8, 1.15), leaf, { min: 60, max: 240, cap: 900, shadow: true }), S(palms, fronds(17, 3, 8, 1.7), leaf, { min: 240, max: 1500, cap: 3500 }), S(palms, palmTrunk(8, 14), scars, { max: 150, cap: 600, shadow: true }), S(palms, palmTrunk(8, 5), scars, { min: 150, max: 1100, cap: 3000 }),
    S(trees, ficus(300, .74), leaf, { max: 45, cap: 120, shadow: true, step: 8 }), S(trees, ficus(90, 1.15), leaf, { min: 45, max: 170, cap: 700, shadow: true }), S(trees, ficus(34, 1.75), leaf, { min: 170, max: 1200, cap: 3200 }), S(trees, ficusTrunk(9), bark, { max: 120, cap: 400, shadow: true }), S(trees, new THREE.CylinderGeometry(.13, .2, 3, 5).translate(0, 1.5, 0), bark, { min: 120, max: 700, cap: 2000 }),
    S(lamps, lamp, plain, { max: 320, cap: 900 }), S(lamps, head, headM, { max: 700, cap: 2500 }), S(lamps, pool, poolM, { max: 420, cap: 1200 }),
    S(beside(city.signals, .5), sig, plain, { max: 260 }), S(beside(city.stops, 1.3), stop, plain, { max: 300, shadow: true }),
...FLEET.flatMap(([k, shape, tx]) => { const l = cars.filter(c => c.model === k).map(c => ({ ...c, s: 1 })), g = [0, 1, 2].map(i => carShape(shape, i, tx)); return [S(l, g[0], carMat(g[0], night), { max: 34, cap: 40, shadow: true, step: 6 }), S(l, g[1], carMat(g[1], night, false), { min: 34, max: 130, cap: 300, shadow: true, step: 6 }), S(l, g[2], carMat(g[2], night, false), { min: 130, max: 480, cap: 1200 })]; }), S(cars, ...underShade(1.75, 4.2), { max: 220, cap: 500 })];
  const hedge = [], wallS = []; for (const w of city.walls) for (let i = 2; i < w.pts.length; i += 2) { const x = w.pts[i - 2], z = w.pts[i - 1], X = w.pts[i], Z = w.pts[i + 1], l = Math.hypot(X - x, Z - z); (w.hedge ? hedge : wallS).push({ x: (x + X) / 2, z: (z + Z) / 2, yaw: Math.atan2(X - x, -(Z - z)), s: 1, sy: 1, sz: l }); }
  list.push(S(wallS, new Shape().box(.3, 2.2, 1, { at: [0, 1.1, 0], color: '#e9dfcc' }).box(.44, .14, 1, { at: [0, 2.26, 0], color: '#cdbb9b' }).build(), plain, { max: 900, shadow: true }), S(hedge, new Shape().box(.8, 1, 1, { at: [0, .5, 0], color: '#4c6e33' }).build(), plain, { max: 500, shadow: true }));
  list.push(...tramway.scatters); return { wires: tramway.wires, shiny: list.map(l => l.mesh.material).filter(m => m.userData.u), scatters: list, light: () => { headM.emissiveIntensity = night.value * 5; } };
}
/** Which cars one meets: name, body, taxi livery. */
export const FLEET = [['taxi', 'hatch', 'petit'], ['grand', 'lodgy', 'grand'], ['sedan', 'sedan', ''], ['hatch', 'hatch', ''], ['van', 'van', ''], ['suv', 'suv', '']];
const GRAND = new THREE.Color('#efeee9');
export function pick(r, taxi) { if (taxi) return r() < .85 ? { model: 'taxi', color: TAXI } : { model: 'grand', color: GRAND }; const q = r(), c = CARS[Math.floor(r() * CARS.length)]; return { model: q < .38 ? 'sedan' : q < .68 ? 'hatch' : q < .84 ? 'suv' : 'van', color: q > .84 && r() < .6 ? CARS[0] : c }; }
