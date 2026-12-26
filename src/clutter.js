// What lies about on the pavements: crates of fruit, gas bottles, chairs, bags of rubbish, fuse boxes. Scanned models (Poly Haven, CC0), packed by scripts/blender/clutter.py.
import * as THREE from 'three';
import { grab, Scatter } from './kit.js';
import { bitmap } from './surface.js';
import { seeded } from './city.js';

const at = f => new URL('../assets/' + f, import.meta.url).href;
async function shapes() {
  const b = await (await grab(at('clutter.bin'))).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {};
  for (const [k, [o, N, I, s]] of Object.entries(head)) {
    const a = 4 + n + o, p = new Int16Array(b, a, N * 4), P = new Float32Array(N * 3), q = new Uint8Array(b, a + N * 16, N * 4), C = new Uint8Array(N * 3); for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = p[i * 4 + c] * s; C[i * 3 + c] = q[i * 4 + c]; }
    const g = out[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, a + N * 8, N * 4).slice(), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, a + N * 12, N * 2).slice(), 2, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, a + N * 20, I).slice(), 1));
  }
  return out;
}
const sheet = (file, srgb) => { const t = new THREE.Texture(); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; bitmap(file, false).then(b => { t.image = b; if (b.close) t.onUpdate = () => { b.close(); t.onUpdate = null; }; t.needsUpdate = true; }).catch(() => {}); return t; };
function material() {
  const m = new THREE.MeshStandardMaterial({ map: sheet('clutter.webp', true), normalMap: sheet('clutter-n.webp'), normalScale: new THREE.Vector2(.9, -.9), vertexColors: true, alphaTest: .45, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=1.1;\n#include <color_fragment>').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=texture2D(normalMap,vNormalMapUv).b;').replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('#if defined( USE_PACKED_NORMALMAP )', '#if 1')); }; return m;
}
const loaded = shapes(); loaded.catch(() => {});
const PLASTIC = ['#ffffff', '#ffffff', '#c8452e', '#3f74b5', '#4d8f55', '#e3b23a'], CRATE = ['#5d8fd0', '#d2553d', '#5aa05f', '#e0b445', '#8a8f94'], one = new THREE.Vector3(), two = new THREE.Vector3(), M = new THREE.Matrix4(), white = new THREE.Color(1, 1, 1), tint = new THREE.Color(), Q = new THREE.Quaternion(), E = new THREE.Euler();

/** Collects things as they are placed; build() turns them into two batches, a fine one close by and a plain one farther off. */
export class Clutter {
  constructor(city) { this.city = city; this.list = []; this.r = seeded(77); }
  put(name, x, z, yaw = 0, { y = 0, s = 1, tilt = 0, color = null, out = 0, side = 0 } = {}) { // out: metres to its front, side: to its right
    const fx = Math.sin(yaw), fz = -Math.cos(yaw); this.list.push([name, x + fx * out - fz * side, y, z + fz * out + fx * side, yaw, s, tilt, color]); return this;
  }
  solid(x, z, yaw, w, r) { const dx = Math.cos(yaw) * w, dz = Math.sin(yaw) * w; this.city.addSolid(x - dx, z - dz, x + dx, z + dz, r); }
  pick(l) { return l[Math.floor(this.r() * l.length)]; }
  /** Something a shopkeeper leaves by the wall at x, z; the wall is behind it. */
  byShop(x, z, yaw) {
    const r = this.r, p = (n, side, out, o = {}) => this.put(n, x, z, yaw + (o.turn || 0), { side, out, ...o }), k = r(), c = () => this.pick(CRATE), j = () => (r() - .5) * .3; let w = .55, d = .32;
    if (k < .13) p('gas', 0, .30, { turn: j() * .3 }), w = .85; else if (k < .25) { p('stack', -.3, .30, { color: c(), turn: j() }); p('box', .32, .34, { s: 1.4, turn: j() * 3 }); if (r() < .5) p('broom', .72, .18, { turn: Math.PI }); }
    else if (k < .35) p('boxes', 0, .36, { turn: j() }), w = .8; else if (k < .45) p('stackb', 0, .30, { color: c(), turn: j() * .4 }); else if (k < .57) { p('chair', 0, .42, { turn: j(), color: this.pick(PLASTIC) }); if (r() < .4) p('crateb', .62, .3, { color: c() }); w = .35; }
    else if (k < .66) { p('plant', -.25, .34, { s: 1.15, turn: r() * 6 }); if (r() < .6) p('sprig', .42, .26, { s: 1.9 }); else p('pot', .45, .3); } else if (k < .73) p('jugs', 0, .26), p('jerry', .6, .28, { turn: j() * 4 }), w = .7; else if (k < .79) p('board', 0, .55, { turn: j() * 2 }), w = .4, d = .45;
    else if (k < .85) { p('stool', -.2, .34, { turn: j() * 3 }); p('basket', -.2, .34, { y: .57 }); p('stool', .4, .5, { turn: j() * 3, s: .8 }); } else if (k < .9) p('truck', 0, .25, { turn: Math.PI + j() }), w = .35; else if (k < .95) p('planter', 0, .30), w = .7; else { p('barrel', 0, .36); p('jerry', .5, .3, { turn: 1 + j() }); }
    this.solid(x + Math.sin(yaw) * .32, z - Math.cos(yaw) * .32, yaw, w - .2, d);
  }
  /** Something at the kerb. */
  byKerb(x, z, yaw) {
    const r = this.r, p = (n, side, out, o = {}) => this.put(n, x, z, yaw + (o.turn || 0), { side, out, ...o }), k = r(); let w = .55;
    if (k < .24) p('bags', 0, 0, { turn: r() * 6 }); else if (k < .42) p('bagsb', 0, 0, { turn: r() * 6 }); else if (k < .56) { p('bin', -.2, 0, { turn: r() }); p('box', .45, .05, { s: 1.3, turn: r() * 6 }); w = .5; } else if (k < .7) p('util', 0, 0), w = .3; else if (k < .82) p('utilb', 0, 0), w = .45; else if (k < .88) { p('cement', 0, 0, { turn: r() * .4 }); p('barrier', 1.6, 0, { turn: .2 }); p('ladder', -1.3, 0, { turn: r() * 6 }); w = 1.4; } else if (k < .94) { p('barrier', -.85, 0); p('barrier', .85, 0, { turn: .12 }); w = 1.4; } else { p('tyre', 0, 0, { tilt: Math.PI / 2, y: .09 }); p('tyre', .03, .04, { tilt: Math.PI / 2, y: .26 }); p('wood', .8, 0, { turn: r() * 6 }); }
    this.solid(x, z, yaw, w - .2, .35);
  }
  /** Fills the crates of a fruit stall whose frame stands at x, z. */
  stall(x, z, yaw) { const F = ['oranges', 'lemons', 'apples', 'onions', 'limes', 'pomes', 'bananas']; let i = Math.floor(this.r() * 7); for (let k = 0; k < 3; k++) { this.put(F[(i + k * 2) % 7], x, z, yaw, { side: (k - 1) * .56, out: .50, y: .62, tilt: -.30, color: null }); this.put(F[(i + k * 2 + 1) % 7], x, z, yaw, { side: (k - 1) * .56, out: .92, y: .36, tilt: -.30 }); } if (this.r() < .6) this.put('stack', x, z, yaw, { side: 1.15, out: .4, color: this.pick(CRATE) }); if (this.r() < .5) this.put('box', x, z, yaw + .4, { side: -1.15, out: .4, s: 1.5 }); }
  cafe(t) { const c = this.pick(PLASTIC); this.put('table', t.x, t.z, t.yaw); this.put('tea', t.x, t.z, t.yaw); for (const s of [-1, 1]) this.put('chair', t.x, t.z, t.yaw - s * Math.PI / 2 + (this.r() - .5) * .16, { out: -.72, color: c }); }
  /** Only what stands around the rider is handed to the graphics card: two pools, a fine one close by and a plain one farther off. */
  async build(scene) {
    const G = await loaded, m = material(); this.cells = new Map(); this.kinds = Object.keys(G).filter(k => !k.endsWith('0'));
    this.list.forEach(q => { const k = Math.floor(q[1] / 40) * 4096 + Math.floor(q[3] / 40); this.cells.has(k) ? this.cells.get(k).push(q) : this.cells.set(k, [q]); });
    this.pools = [[420, '', 0, 27], [1500, '0', 27, 85]].map(([n, end, from, reach], i) => {
      const g = this.kinds.map(k => G[k + end]).filter(Boolean), b = new THREE.BatchedMesh(n, g.reduce((a, g) => a + g.attributes.position.count, 0), g.reduce((a, g) => a + g.index.count, 0), m), id = {}; b.sortObjects = false; for (const k of this.kinds) if (G[k + end]) { id[k] = b.addGeometry(G[k + end]); b.getBoundingBoxAt(id[k], new THREE.Box3()); b.getBoundingSphereAt(id[k], new THREE.Sphere()); } b.boundingSphere = new THREE.Sphere(one.clone(), 1e5);
      const first = Object.values(id)[0]; for (let j = 0; j < n; j++) { b.addInstance(first); b.setVisibleAt(j, false); b.setColorAt(j, white); } b.frustumCulled = false; b.castShadow = !i; b.receiveShadow = true; b.renderOrder = 10; b.name = 'clutter'; scene.add(b); return { b, id, n, from, reach, used: 0 }; });
    for (const k in G) G[k].dispose(); this.mesh = this.pools[0].b; this.at = [1e9, 1e9, 0]; return this;
  }
  update(x, z, force) {
    const K = THREE.MathUtils.clamp(Scatter.reach, .4, 1.25); if (!force && Math.hypot(x - this.at[0], z - this.at[1]) < 7 && this.at[2] === K) return false; this.reach = K; this.at = [x, z, K];
    const all = [], R = 85 * K; for (let i = Math.floor((x - R) / 40); i <= Math.floor((x + R) / 40); i++) for (let j = Math.floor((z - R) / 40); j <= Math.floor((z + R) / 40); j++) for (const q of this.cells.get(i * 4096 + j) || []) { const d = Math.hypot(q[1] - x, q[3] - z); if (d < R) all.push([d, q]); } all.sort((a, b) => a[0] - b[0]);
    for (const p of this.pools) { let n = 0; for (const [d, q] of all) { if (d < p.from * K || d >= p.reach * K || p.id[q[0]] === undefined) continue; if (n >= p.n) break; p.b.setGeometryIdAt(n, p.id[q[0]]); p.b.setMatrixAt(n, M.compose(one.set(q[1], q[2], q[3]), Q.setFromEuler(E.set(q[6], -q[4], 0, 'YXZ')), two.setScalar(q[5]))); p.b.setColorAt(n, q[7] ? tint.set(q[7]) : white); if (n >= p.used) p.b.setVisibleAt(n, true); n++; } for (let i = n; i < p.used; i++) p.b.setVisibleAt(i, false); p.used = n; }
    return true;
  }
}
