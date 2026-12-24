// Palms, trees, lamps, signals, bus stops and parked cars.
import * as THREE from 'three';
import { Shape, Scatter, paint } from './kit.js';
import { seeded } from './city.js';
import { carShape, carMat, underShade } from './cars.js';

function palm(n, leafs) {
  const s = new Shape(), g = [], H = 8;
  s.cyl(.17, .3, H, n, { at: [0, H / 2, 0], color: '#8d7557' }).ball(.5, { at: [0, H, 0], color: '#7d6238', scale: [1, 1.3, 1] }, 6);
  for (let i = 0; i < leafs; i++) {
    const a = i * 2.399, up = .95 - (i / leafs) * 1.5, L = 3.3, k = 5, p = [], c = Math.cos(a), q = Math.sin(a);
    const at = t => { const r = L * t * Math.cos(up * .55), y = H + .4 + Math.sin(up) * L * t - 1.9 * t * t; return [r, y]; };
    for (let j = 0; j < k; j++) { const [r0, y0] = at(j / k), [r1, y1] = at((j + 1) / k), w0 = .42 * Math.sin(Math.PI * (.12 + .85 * j / k)), w1 = .42 * Math.sin(Math.PI * (.12 + .85 * (j + 1) / k)); for (const d of [-1, 1]) { const A = [r0, y0, 0], B = [r1, y1, 0], C = [r1, y1 - w1 * .55, w1 * d], E = [r0, y0 - w0 * .55, w0 * d]; for (const v of d > 0 ? [A, E, B, B, E, C] : [A, B, E, B, C, E]) p.push(v[0] * c - v[2] * q, v[1], v[0] * q + v[2] * c); } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.computeVertexNormals(); s.add(b, { color: i % 3 ? '#5f8038' : '#7b9445', move: 1 });
  }
  return s.build();
}
function ficus(d) {
  const s = new Shape().cyl(.16, .24, 2.6, 7, { at: [0, 1.3, 0], color: '#8b8175' }).cyl(.2, .5, .35, 7, { at: [0, .1, 0], color: '#efece4' }), r = seeded(5);
  for (let i = 0; i < (d ? 9 : 3); i++) { const g = new THREE.IcosahedronGeometry(d ? 1.05 : 1.6, d ? 2 : 1), p = g.attributes.position, a = i * 2.4, R = i ? 1 : 0; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), k = 1 + .17 * Math.sin(x * 7 + i) * Math.sin(y * 8) + .1 * Math.sin(z * 13 + x * 9); p.setXYZ(j, x * k, y * k, z * k); } g.computeVertexNormals(); s.add(g, { at: [Math.cos(a) * R, 3.7 + (i % 3) * .55, Math.sin(a) * R], scale: [1, .86, 1], color: ['#48692f', '#55783a', '#3e5d2b'][i % 3], move: 1 }); }
  return s.build();
}
/** Half car, half memory of every car parked in Casablanca. */
export const CARS = ['#dcdcd8', '#e6e5e1', '#a4a8aa', '#565c60', '#141618', '#1b1d20', '#6d1713', '#16294a', '#8d8068', '#2c4438', '#7f8c94', '#0f2230'].map(c => new THREE.Color(c));
export const TAXI = new THREE.Color('#a80f10');

export function buildProps(scene, city, time, night, marks) {
  const r = seeded(11), trees = [], palms = [], lamps = [], cars = [], sway = { uT: time };
  const mat = paint({ side: THREE.DoubleSide, uniforms: sway, move: 'if(aMove>0.){float q=uT*1.3+instanceMatrix[3].x*.2+instanceMatrix[3].z*.13;transformed.x+=sin(q+position.y)*.06*aMove*length(position.xz);transformed.y+=cos(q*1.7+position.x*2.)*.04*aMove*length(position.xz);}' }), plain = paint();
  const clear = (x, z, d) => city.clearance(x, z, d) >= d, park = city.ground.green.map(p => p[0]);
  const treeAt = (x, z, p) => (p ? palms : trees).push({ x, z, yaw: r() * 6.28, s: p ? .85 + r() * .55 : .8 + r() * .5 });
  for (const [x, z] of city.trees) if (marks.every(m => Math.hypot(m[0] - x, m[1] - z) > m[2])) treeAt(x, z, r() < .62);
  const track = (x, z) => city.trams.some(t => t.length > 200 && t.project(x, z).d < 2.4);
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
  const lamp = new Shape().cyl(.05, .09, 7, 7, { at: [0, 3.5, 0], color: '#2e3a3c' }).cyl(.16, .2, .7, 8, { at: [0, .35, 0], color: '#2e3a3c' }).tube([[0, 6.8, 0], [0, 7.3, -.35], [0, 7.4, -1.5]], .045, { color: '#2e3a3c' }).build(), head = new Shape().box(.3, .1, .75, { at: [0, 7.36, -1.7] }).build();
  const headM = new THREE.MeshStandardMaterial({ color: '#dcd8cc', emissive: '#ffbf73', emissiveIntensity: 0 });
  const pool = new THREE.CircleGeometry(9, 28).rotateX(-Math.PI / 2).translate(0, .05, -1.7), poolM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: night }, vertexShader: 'varying vec2 v;void main(){v=vec2(position.x,position.z+1.7)/9.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uNight;void main(){float d=max(0.,1.-length(v));gl_FragColor=vec4(vec3(1.,.62,.27)*d*d*.42*uNight,1.);}' });
  const sig = new Shape().cyl(.05, .06, 3, 6, { at: [0, 1.5, 0], color: '#23282a' }).box(.26, .78, .2, { at: [0, 3, -.05], color: '#1a1d1f' }).ball(.09, { at: [0, 3.26, -.15], color: '#5a1512' }, 8).ball(.09, { at: [0, 3, -.15], color: '#5b4312' }, 8).ball(.1, { at: [0, 2.74, -.16], color: '#27e08a' }, 8).build();
  const stop = new Shape().box(3.6, .1, 1.5, { at: [0, 2.5, 0], color: '#23486f' }).box(3.4, 1.9, .05, { at: [0, 1.4, .65], color: '#a9c0c6' }).box(2.6, .08, .45, { at: [0, .5, .35], color: '#8a6a45' }).cyl(.05, .05, 2.5, 6, { at: [-1.7, 1.25, .6], color: '#333' }).cyl(.05, .05, 2.5, 6, { at: [1.7, 1.25, .6], color: '#333' }).build();
  const beside = (l, out) => l.map(([x, z]) => { const s = city.nearestStreet(x, z, e => e.kind <= 3, 40); if (!s) return null; const p = s.edge.path.at(s.s), k = (x - p.x) * -p.dz + (z - p.z) * p.dx >= 0 ? 1 : -1, o = (s.edge.w / 2 + out) * k; return { x: p.x - p.dz * o, z: p.z + p.dx * o, yaw: Math.atan2(p.dz * k, p.dx * k) }; }).filter(t => t && clear(t.x, t.z, .3));
  const S = (i, g, m, o) => new Scatter(scene, i, g, m, o), list = [
    S(palms, palm(8, 22), mat, { max: 150, cap: 700, shadow: true }), S(palms, palm(4, 9), mat, { min: 150, max: 1500, cap: 3500 }),
    S(trees, ficus(true), mat, { max: 85, cap: 400, shadow: true }), S(trees, ficus(false), mat, { min: 85, max: 1200, cap: 3000 }),
    S(lamps, lamp, plain, { max: 320, cap: 900 }), S(lamps, head, headM, { max: 700, cap: 2500 }), S(lamps, pool, poolM, { max: 420, cap: 1200 }),
    S(beside(city.signals, .5), sig, plain, { max: 260 }), S(beside(city.stops, 1.3), stop, plain, { max: 300, shadow: true }),
...FLEET.flatMap(([k, shape, tx]) => { const l = cars.filter(c => c.model === k).map(c => ({ ...c, s: 1 })), g = [0, 1, 2].map(i => carShape(shape, i, tx)); return [S(l, g[0], carMat(g[0], night), { max: 34, cap: 40, shadow: true, step: 6 }), S(l, g[1], carMat(g[1], night, false), { min: 34, max: 130, cap: 300, shadow: true, step: 6 }), S(l, g[2], carMat(g[2], night, false), { min: 130, max: 480, cap: 1200 })]; }), S(cars, ...underShade(1.75, 4.2), { max: 220, cap: 500 })];
  const hedge = [], wallS = []; for (const w of city.walls) for (let i = 2; i < w.pts.length; i += 2) { const x = w.pts[i - 2], z = w.pts[i - 1], X = w.pts[i], Z = w.pts[i + 1], l = Math.hypot(X - x, Z - z); (w.hedge ? hedge : wallS).push({ x: (x + X) / 2, z: (z + Z) / 2, yaw: Math.atan2(X - x, -(Z - z)), s: 1, sy: 1, sz: l }); }
  list.push(S(wallS, new Shape().box(.3, 2.2, 1, { at: [0, 1.1, 0], color: '#e9dfcc' }).box(.44, .14, 1, { at: [0, 2.26, 0], color: '#cdbb9b' }).build(), plain, { max: 900, shadow: true }), S(hedge, new Shape().box(.8, 1, 1, { at: [0, .5, 0], color: '#4c6e33' }).build(), plain, { max: 500, shadow: true }));
  return { scatters: list, light: () => { headM.emissiveIntensity = night.value * 5; } };
}
/** Which cars one meets: name, body, taxi livery. */
export const FLEET = [['taxi', 'hatch', 'petit'], ['grand', 'classic', 'grand'], ['sedan', 'sedan', ''], ['hatch', 'hatch', ''], ['van', 'van', ''], ['suv', 'suv', '']];
const GRAND = new THREE.Color('#e4dcc4');
export function pick(r, taxi) { if (taxi) return r() < .85 ? { model: 'taxi', color: TAXI } : { model: 'grand', color: GRAND }; const q = r(), c = CARS[Math.floor(r() * CARS.length)]; return { model: q < .38 ? 'sedan' : q < .68 ? 'hatch' : q < .84 ? 'suv' : 'van', color: q > .84 && r() < .6 ? CARS[0] : c }; }
