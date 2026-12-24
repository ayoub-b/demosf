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
const SWAY = 'if(aMove>0.){float q=uT*1.15+instanceMatrix[3].x*.2+instanceMatrix[3].z*.13;transformed.x+=(sin(q)*.05+sin(q*3.1+position.y*2.+position.z)*.018)*aMove;transformed.z+=(cos(q*.8)*.04+cos(q*2.7+position.x*2.)*.018)*aMove;transformed.y+=sin(q*2.3+position.x*3.)*.014*aMove;}';
export function leafMat(time) {
  const m = new THREE.MeshStandardMaterial({ map: picture('leaves.webp', true), vertexColors: true, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62, envMapIntensity: .5, color: '#c9cdb4' });
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'attribute float aMove;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tq=texture2D(map,vMapUv);{vec2 d=fwidth(vMapUv*vec2(2048.,1024.));tq.a*=1.+.28*max(0.,log2(max(max(d.x,d.y),1.)));}diffuseColor*=tq;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
          {vec3 l=directionalLights[0].direction;float b=pow(max(0.,dot(normalize(vViewPosition),-l)),3.)*.20+max(0.,-dot(normal,l))*.07;reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.25,.45)*directionalLights[0].color*b;}
        #endif
        {float k=.24*smoothstep(.15,.6,dot(normal,normalize(vViewPosition)));reflectedLight.directSpecular*=k;reflectedLight.indirectSpecular*=k;} // the crown is lit as a ball; its rim must not shine like one`); };
  m.customProgramCacheKey = () => 'leaf'; return m;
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
/** A street ficus: round head of overlapping sprays. */
export function ficus(count, size) {
  const g = new Cards(), r = seeded(17), C = V(0, 4.15, 0);
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + .5) / count * 1.72, a = i * 2.39996, s = Math.sqrt(Math.max(0, 1 - y * y)), k = i % 4 === 3 ? .55 : .86 + r() * .2, lump = 1 + .13 * Math.sin(a * 3 + y * 5) + .09 * Math.sin(a * 5 - y * 9), o = V(Math.cos(a) * s, y, Math.sin(a) * s), pos = o.clone().multiply(V(1.95, 1.45, 1.95)).multiplyScalar(k * lump).add(C), n = o.clone().add(V((r() - .5) * 1.3, (r() - .5) * 1.1 + .25, (r() - .5) * 1.3)).normalize(), x = V(r() - .5, r() - .5, r() - .5).cross(n).normalize(), z = n.clone().cross(x), S = size * (.75 + r() * .5), shade = (k < .6 ? .45 : .68 + .34 * Math.max(0, y + .35)) * (.85 + r() * .3), N = o.clone().lerp(n, .25).normalize();
    const c = (p, q) => [pos.clone().addScaledVector(x, p * S).addScaledVector(z, q * S).addScaledVector(n, -(p * p + q * q) * S * .28), N, .25 + p * .245, .5 + q * .49, 1, shade]; if (count > 100) { const m = c(0, 0); m[2] = .25; for (const [A, B] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) g.tri(m, c(...A), c(...B)); } else g.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
  }
  return g.build();
}
export function ficusTrunk(n) {
  const list = [], add = (pts, r0, r1) => { const c = new THREE.CatmullRomCurve3(pts), S = 6, g = new THREE.TubeGeometry(c, S, 1, n), p = g.attributes.position, u = g.attributes.uv, q = V(0, 0, 0); for (let i = 0; i <= S; i++) { const o = c.getPointAt(i / S), k = r0 + (r1 - r0) * i / S; for (let j = 0; j <= n; j++) { const m = i * (n + 1) + j; q.fromBufferAttribute(p, m).sub(o).multiplyScalar(k * (1 + (i === 0 ? .25 * Math.sin(j / n * 12.57) ** 2 : 0))).add(o); p.setXYZ(m, q.x, q.y, q.z); u.setXY(m, j / n, i / S * 1.6); } } list.push(g.toNonIndexed()); };
  add([V(0, -.05, 0), V(.03, 1, .02), V(-.02, 2.3, 0), V(.02, 3, 0)], .21, .15); for (let i = 0; i < 5; i++) { const a = i * 1.257 + .4, c = Math.cos(a), s = Math.sin(a); add([V(0, 2.35 + i * .06, 0), V(c * .35, 2.9, s * .35), V(c * .95, 3.6 + i % 2 * .3, s * .95), V(c * 1.35, 4.4 + i % 2 * .4, s * 1.35)], .10, .03); }
  const g = new THREE.BufferGeometry(); for (const [k, n2] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap(q => [...q.attributes[k].array]), n2)); return g;
}

/** One metre of clipped hedge, .9 high: leaf sprays over a dark core. */
export function hedge(n) {
  const g = new Cards(), r = seeded(5); for (let i = 0; i < n; i++) { const f = i % 5, u = r() - .5, v = r(), o = f < 2 ? V(.36, .1 + v * .8, u) : f < 4 ? V(-.36, .1 + v * .8, u) : V((v - .5) * .7, .92, u), N = f < 2 ? V(1, .3, 0) : f < 4 ? V(-1, .3, 0) : V(0, 1, 0), k = N.clone().add(V(r() - .5, r() - .5, r() - .5)).normalize(), x = V(r() - .5, r() - .5, r() - .5).cross(k).normalize(), z = k.clone().cross(x), S = .3 + r() * .12, t = .5 + .5 * o.y; const c = (p, q) => [o.clone().addScaledVector(x, p * S).addScaledVector(z, q * S), N, .25 + p * .245, .5 + q * .49, .15, t]; g.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)); }
  const d = [V(-.34, 0, -.5), V(.34, 0, -.5), V(.34, .88, -.5), V(-.34, .88, -.5), V(-.34, 0, .5), V(.34, 0, .5), V(.34, .88, .5), V(-.34, .88, .5)], q = (a, b, c, e, n) => g.quad(...[a, b, c, e].map(k => [d[k], n, .25, .5, 0, .3])); q(1, 5, 6, 2, V(1, 0, 0)); q(4, 0, 3, 7, V(-1, 0, 0)); q(3, 2, 6, 7, V(0, 1, 0)); return g.build();
}
