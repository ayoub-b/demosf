// Trees with leaves: cards cut out of drawn sprays and fronds, trunks with bark, light that comes through from behind.
import * as THREE from 'three';
import { picture } from './surface.js';
import { seeded } from './city.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.m = []; this.c = []; }
  tri(a, b, c) { for (const q of [a, b, c]) { this.p.push(q[0].x, q[0].y, q[0].z); this.n.push(q[1].x, q[1].y, q[1].z); this.u.push(q[2], q[3]); this.m.push(q[4]); this.c.push(q[5], q[5], q[5]); } }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  build() { const g = new THREE.BufferGeometry(), a = (k, v, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); a('position', this.p, 3); a('normal', this.n, 3); a('uv', this.u, 2); a('aMove', this.m, 1); a('color', this.c, 3); return g; }
}
const SWAY = 'float mv=mod(aMove,5.);if(mv>0.){float q=uT*1.15+instanceMatrix[3].x*.2+instanceMatrix[3].z*.13;transformed.x+=(sin(q)*.05+sin(q*3.1+position.y*2.+position.z)*.018)*mv;transformed.z+=(cos(q*.8)*.04+cos(q*2.7+position.x*2.)*.018)*mv;transformed.y+=sin(q*2.3+position.x*3.)*.014*mv;}';
export function leafMat(time, bloom = false) {
  const m = new THREE.MeshStandardMaterial({ map: picture('leaves.webp', true), vertexColors: true, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62, envMapIntensity: .5, color: '#eef2da' });
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'attribute float aMove;uniform float uT;varying float vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=step(5.,aMove);' + SWAY); s.fragmentShader = 'varying float vG;\n' + s.fragmentShader;
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tq=texture2D(map,vMapUv);{vec2 d=fwidth(vMapUv*vec2(2048.,1024.));tq.a*=1.+.28*max(0.,log2(max(max(d.x,d.y),1.)));}diffuseColor*=tq;' + (bloom ? 'if(vG<.5)diffuseColor.rgb=vColor.rgb*(.55+1.9*tq.g);else diffuseColor.rgb=tq.rgb*.80;' : ''))
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
          {vec3 l=directionalLights[0].direction;float b=pow(max(0.,dot(normalize(vViewPosition),-l)),3.)*.20+max(0.,-dot(normal,l))*.07;reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.25,.45)*directionalLights[0].color*b;}
        #endif
        {float k=.24*smoothstep(.15,.6,dot(normal,normalize(vViewPosition)));reflectedLight.directSpecular*=k;reflectedLight.indirectSpecular*=k;} // the crown is lit as a ball; its rim must not shine like one`); };
  m.customProgramCacheKey = () => bloom ? 'bloom' : 'leaf'; return m;
}
export function barkMat(name, sx, sy) { const o = { map: picture(name + '_c.webp', true), normalMap: picture(name + '_n.webp') }; return new THREE.MeshStandardMaterial({ ...o, roughness: .9 }); }

/** Fronds of a date palm, crown at height H. */
export function fronds(count, seg, H, wide = 1, long = 1) {
  const g = new Cards(), r = seeded(9);
  for (let i = 0; i < count; i++) {
    const t = i / count, yaw = i * 2.39996 + r() * .3, up = 1.42 - t * 2.25 + (r() - .5) * .16, L = (3.5 + r() * .7 - (t < .15 ? .9 : 0)) * long, sag = (1.9 + t * .7) * long, W = 1.02 * wide, out = V(Math.cos(yaw), 0, Math.sin(yaw)), side = V(-out.z, 0, out.x), P = [], tone = .72 + .42 * (1 - Math.abs(t - .35)) + (t > .9 ? .1 : 0);
    for (let k = 0; k <= seg; k++) { const q = k / seg, h = Math.cos(up) * L * q * (1 - .12 * q), y = H + .15 + Math.sin(up) * L * q - sag * q * q * (.55 + .45 * Math.cos(up)); P.push(out.clone().multiplyScalar(.12 + h).setY(y)); }
    for (let k = 0; k < seg; k++) for (const s of [-1, 1]) {
      const at = (j, e) => { const q = j / seg, d = P[Math.min(seg, j + 1)].clone().sub(P[Math.max(0, j - 1)]).normalize(), nrm = side.clone().cross(d).normalize(); if (nrm.y < 0 && up < 1) nrm.negate(); const pos = P[j].clone().addScaledVector(side, s * e * W).addScaledVector(nrm, -e * .34 - e * q * .18); const nn = nrm.clone().addScaledVector(side, s * .5).add(pos.clone().sub(V(0, H - .6, 0)).normalize().multiplyScalar(.6)).normalize(); return [pos, nn, .505 + q * .487, .5 + s * e * .47, .35 + q * 1.6, tone * (.62 + .38 * q)]; };
      g.quad(at(k, 0), at(k + 1, 0), at(k + 1, 1), at(k, 1));
    }
  }
  return g.build();
}
export function palmTrunk(H, n, slim = 1) {
  const pts = [[.46, 0], [.36, .5], [.30, 1.6], [.27, H * .55], [.27, H - 1.1], [.36, H - .6], [.44, H - .15], [.34, H + .15], [.05, H + .4]].map(p => new THREE.Vector2(p[0] * slim, p[1])), g = new THREE.LatheGeometry(pts, n), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1, p.getY(i) / 1.9); return g;
}
/** Where the limbs of a street ficus end and carry leaves: [x, y, z, size]. Two shapes of tree. */
const LOBES = [
  [[.05, 5.25, -.1, .95], [1.15, 4.55, .35, .92], [-.95, 4.75, .65, .98], [.35, 4.35, -1.25, .90], [-.85, 4.2, -.95, .82], [.45, 4.0, 1.3, .85], [-1.65, 3.95, -.1, .66], [1.65, 3.85, -.75, .62]],
  [[-.35, 5.6, .15, .90], [.75, 5.15, -.45, .84], [-1.2, 4.75, -.45, .86], [.95, 4.35, .85, .92], [-.45, 4.35, 1.2, .80], [.05, 4.05, -1.25, .78], [1.75, 4.1, -.15, .60], [-1.55, 3.85, .75, .58]],
  // clipped flat like a parasol, as along the avenues of Anfa
  [[0, 4.75, 0, .95], [1.55, 4.55, .3, .92], [-1.5, 4.6, -.4, .95], [.35, 4.5, -1.6, .90], [-.4, 4.55, 1.6, .92], [2.35, 4.3, -.95, .70], [-2.3, 4.35, .95, .72], [1.1, 4.3, 2.15, .70], [-1.1, 4.3, -2.2, .72], [2.1, 4.35, 1.45, .62], [-2.1, 4.35, -1.5, .60]]];
/** A street ficus: sprays of leaves around the ends of its limbs, open where the lobes part. */
export function ficus(count, size, shape = 0) {
  const g = new Cards(), r = seeded(17 + (shape.L ? shape.L.length : shape)), L = shape.L || LOBES[shape], C = V(0, shape.y || 4.35, 0), sum = L.reduce((a, l) => a + l[3] ** 2, 0);
  for (const [lx, ly, lz, R] of L) { const n = Math.max(2, Math.round(count * R * R / sum)), O = V(lx, ly, lz); for (let i = 0; i < n; i++) {
    const y = 1 - (i + .5) / n * 1.8, a = i * 2.39996 + lx * 5, s = Math.sqrt(Math.max(0, 1 - y * y)), o = V(Math.cos(a) * s, y, Math.sin(a) * s), deep = i % 5 === 4 ? .45 : .78 + r() * .34, pos = o.clone().multiply(V(1.05, .82, 1.05)).multiplyScalar(R * deep).add(O), f = pos.clone().sub(C).normalize();
    const n3 = o.clone().addScaledVector(f, .6).add(V((r() - .5) * 1.1, (r() - .5) * .9 + .35, (r() - .5) * 1.1)).normalize(), x = V(r() - .5, r() - .5, r() - .5).cross(n3).normalize(), z = n3.clone().cross(x), S = size * (.75 + r() * .5), out = pos.clone().sub(C).multiply(V(.55, .75, .55)).length(), shade = (.52 + .54 * Math.min(1, out) ** 1.5) * (.82 + .22 * o.y) * (.88 + r() * .24), N = o.clone().multiplyScalar(.7).add(f).lerp(n3, .35).normalize(), qu = Math.floor(r() * 2) * .25 + .125, qv = Math.floor(r() * 2) * .5 + .25;
    const c = (p, q) => [pos.clone().addScaledVector(x, p * S).addScaledVector(z, q * S).addScaledVector(n3, -(p * p + q * q) * S * .24), N, qu + p * .122, qv + q * .244, 1, shade]; if (count > 100) { const m = c(0, 0); for (const [A, B] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) g.tri(m, c(...A), c(...B)); } else g.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
  } }
  if (shape.stem) { const [h, a, b] = shape.stem, N = 5; for (let i = 0; i < N; i++) { const p = i / N * 6.283, q = (i + 1) / N * 6.283, P = (t, R, y) => [V(Math.cos(t) * R, y, Math.sin(t) * R), V(Math.cos(t), 0, Math.sin(t)), .125, .27, 0, .62]; g.quad(P(p, a, 0), P(p, b, h), P(q, b, h), P(q, a, 0)); } }
  return g.build();
}
export function ficusTrunk(n, shape = 0, S = 6) {
  const list = [], add = (pts, r0, r1) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, S, 1, n), p = g.attributes.position, u = g.attributes.uv, q = V(0, 0, 0); for (let i = 0; i <= S; i++) { const o = c.getPointAt(i / S), k = r0 + (r1 - r0) * i / S; for (let j = 0; j <= n; j++) { const m = i * (n + 1) + j; q.fromBufferAttribute(p, m).sub(o).multiplyScalar(k * (1 + (i === 0 ? .25 * Math.sin(j / n * 12.57) ** 2 : 0))).add(o); p.setXYZ(m, q.x, q.y, q.z); u.setXY(m, j / n, i / S * 1.6); } } list.push(g.toNonIndexed()); };
  const lean = shape ? -.12 : .1; add([V(0, -.05, 0), V(lean * .4, 1, .04), V(lean, 2.1, -.03), V(lean * .8, 3, 0)], .22, .14); LOBES[shape].forEach(([x, y, z, R], i) => { const k = 2.1 + i % 3 * .28; add([V(lean, k, 0), V(lean + x * .30, k + (y - k) * .34, z * .30), V(x * .72, k + (y - k) * .68, z * .72), V(x, y, z)], .06 + R * .055, .022); });
  const g = new THREE.BufferGeometry(); for (const [k, n2] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap(q => [...q.attributes[k].array]), n2)); return g;
}

/** One metre of clipped hedge, .9 high: leaf sprays over a dark core. */
export function hedge(n) {
  const g = new Cards(), r = seeded(5); for (let i = 0; i < n; i++) { const f = i % 5, u = r() - .5, v = r(), o = f < 2 ? V(.36, .1 + v * .8, u) : f < 4 ? V(-.36, .1 + v * .8, u) : V((v - .5) * .7, .92, u), qu = i % 2 * .25 + .125, qv = (i >> 1) % 2 * .5 + .25, N = f < 2 ? V(1, .3, 0) : f < 4 ? V(-1, .3, 0) : V(0, 1, 0), k = N.clone().add(V(r() - .5, r() - .5, r() - .5)).normalize(), x = V(r() - .5, r() - .5, r() - .5).cross(k).normalize(), z = k.clone().cross(x), S = .3 + r() * .12, t = .5 + .5 * o.y; const c = (p, q) => [o.clone().addScaledVector(x, p * S).addScaledVector(z, q * S), N, qu + p * .122, qv + q * .244, .15, t]; g.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)); }
  const d = [V(-.34, 0, -.5), V(.34, 0, -.5), V(.34, .88, -.5), V(-.34, .88, -.5), V(-.34, 0, .5), V(.34, 0, .5), V(.34, .88, .5), V(-.34, .88, .5)], q = (a, b, c, e, n) => g.quad(...[a, b, c, e].map(k => [d[k], n, .125, .27, 0, .3])); q(1, 5, 6, 2, V(1, 0, 0)); q(4, 0, 3, 7, V(-1, 0, 0)); q(3, 2, 6, 7, V(0, 1, 0)); return g.build();
}

/** Smaller things in the gardens, of the same leaves: lobes, height of the middle, stem. */
export const CITRUS = { L: [[0, 2.05, 0, .82], [.5, 1.65, .3, .62], [-.45, 1.7, -.35, .62], [-.2, 1.6, .5, .5]], y: 1.6, stem: [1.5, .09, .06] }, SHRUB = { L: [[0, .62, 0, .62], [.5, .42, .2, .46], [-.45, .4, -.25, .46], [.1, .36, -.5, .4]], y: .25 }, CYPRESS = { L: Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [Math.sin(i * 2.4) * .10, .7 + t * 6.1, Math.cos(i * 2.4) * .10, .60 * Math.sqrt(Math.max(.06, 1 - t ** 2.2)) * (t < .1 ? .85 : 1)]; }), y: 3.2, stem: [1.2, .11, .09] };
/** A Norfolk pine: storeys of flat branches round a straight trunk, fifteen metres high. */
export function norfolk(levels, arms) {
  const g = new Cards(), r = seeded(3), H = 15.5; for (let l = 0; l < levels; l++) { const t = l / (levels - 1), y = 2.6 + t * 12.4, R = 3.1 * (1 - t) ** .8 + .35, turn = l * 1.1; for (let a = 0; a < arms; a++) { const w = turn + a / arms * 6.283 + (r() - .5) * .2, o = V(Math.cos(w), 0, Math.sin(w)), s = V(-o.z, 0, o.x), W = .42 + .12 * R, up = .16 + r() * .1; let was = null; for (let k = 0; k <= 2; k++) { const q = k / 2, c = o.clone().multiplyScalar(R * q).setY(y + R * up * q * q + (k === 1 ? -.06 : 0)), row = [-1, 1].map(e => [c.clone().addScaledVector(s, e * W * (1 - q * .55)), V(o.x * .4, .9, o.z * .4).normalize(), .505 + q * .487, .5 + e * .47, q * .5, .42 + .3 * q]); if (was) g.quad(was[0], row[0], row[1], was[1]); was = row; } } }
  const N = 6; for (let i = 0; i < N; i++) { const p = i / N * 6.283, q = (i + 1) / N * 6.283, P = (t, R, y) => [V(Math.cos(t) * R, y, Math.sin(t) * R), V(Math.cos(t), 0, Math.sin(t)), .125, .27, 0, .75]; g.quad(P(p, .24, 0), P(p, .03, H), P(q, .03, H), P(q, .24, 0)); } return g.build();
}
const spray = (g, r, o, N, S, move, t) => { const k = N.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.1)).normalize(), x = V(r() - .5, r() - .5, r() - .5).cross(k).normalize(), z = k.clone().cross(x), qu = Math.floor(r() * 2) * .25 + .125, qv = Math.floor(r() * 2) * .5 + .25, c = (p, q) => [o.clone().addScaledVector(x, p * S).addScaledVector(z, q * S).addScaledVector(k, -(p * p + q * q) * S * .2), N, qu + p * .122, qv + q * .244, move, t]; g.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)); };
/** Two metres of hedge grown up behind a wall and over it. The top of the wall is at 0, the street towards +x. */
export function over(n, size = .30) {
  const g = new Cards(), r = seeded(8); for (let i = 0; i < n; i++) { const u = (r() - .5) * 2.1, a = -.9 + r() * 4.4, wave = .10 * Math.sin(u * 3.1) + .06 * Math.sin(u * 7), out = Math.cos(a), top = Math.sin(a), o = V(-.28 + out * (.52 + wave), .38 + top * (.66 + wave), u), N = V(out, Math.max(-.2, top) + .15, (r() - .5) * .4).normalize(); spray(g, r, o, N, size * (.8 + r() * .5), .2 + Math.max(0, top) * .3, .78 + .42 * Math.max(0, Math.min(1, .5 + top * .6))); }
  const d = (x, y, z) => V(x, y, z), Q = (a, b, c, e, N, t = .62) => g.quad(...[a, b, c, e].map(p => [p, N, .125, .27, 0, t])); Q(d(.04, -.05, -1), d(.04, .78, -1), d(.04, .78, 1), d(.04, -.05, 1), V(1, 0, 0), .3); Q(d(.04, .78, -1), d(-.62, .78, -1), d(-.62, .78, 1), d(.04, .78, 1), V(0, 1, 0)); Q(d(-.62, -.9, 1), d(-.62, .78, 1), d(-.62, .78, -1), d(-.62, -.9, -1), V(-1, 0, 0)); return g.build();
}
/** Bougainvillea falling over a wall: three metres of it, flowers with green between them. */
export function falls(n, size = .24) {
  const g = new Cards(), r = seeded(12); for (let i = 0; i < n; i++) { const u = (r() + r() - 1) * 1.5, k = Math.max(0, 1 - (u / 1.55) ** 2), a = -1.25 + r() * 3.6, out = Math.cos(a), top = Math.sin(a), hang = top < 0 ? 1.1 + .5 * Math.sin(u * 4.1) : .75, o = V(-.10 + out * (.30 + .28 * k), .10 + top * hang * (.3 + .7 * k), u), N = V(out, Math.max(0, top) + .2, (r() - .5) * .6).normalize(), green = r() < .34; spray(g, r, o, N, size * (.75 + r() * .6), (green ? 5 : 0) + .3, .8 + .4 * r()); } return g.build();
}
/** A bush in flower: the same bush, half of its leaves petals. */
export function flowering(n, size) { const g = ficus(n, size, SHRUB), m = g.attributes.aMove.array, quad = n > 100 ? 12 : 6; for (let i = 0; i < m.length; i++) if (Math.floor(i / quad) % 5 < 3) m[i] = 5.4; return g; }
