// Small tools for making things out of code: merged shapes with painted corners, ribbons, instances near the rider.
import * as THREE from 'three';

/** Collects primitive shapes into one geometry. `tint` = 1 lets the instance colour replace the paint. */
export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.m = []; this.stack = [new THREE.Matrix4()]; }
  add(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color = '#ffffff', tint = 0, move = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s));
    g.applyMatrix4(m); const P = g.attributes.position.array, N = g.attributes.normal.array, c = new THREE.Color(color);
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(c.r, c.g, c.b); this.t.push(tint); this.m.push(move); }
    return this;
  }
  box(w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), o); }
  cyl(r1, r2, h, n, o) { return this.add(new THREE.CylinderGeometry(r1, r2, h, n), o); }
  ball(r, o, n = 10) { return this.add(new THREE.SphereGeometry(r, n, Math.max(4, n * .7 | 0)), o); }
  cone(r, h, n, o) { return this.add(new THREE.ConeGeometry(r, h, n), o); }
  torus(r, t, o, a = 6, b = 24, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, t, a, b, arc), o); }
  /** A round bar through the given points. */
  tube(pts, r, o, seg = 0, n = 7) {
    const v = pts.map(p => new THREE.Vector3(...p)), curve = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v);
    return this.add(new THREE.TubeGeometry(curve, seg || (v.length === 2 ? 1 : v.length * 5), r, n), o);
  }
  build() {
    const g = new THREE.BufferGeometry(), a = (n, arr, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(arr, k));
    a('position', this.p, 3); a('normal', this.n, 3); a('color', this.c, 3); a('aTint', this.t, 1); a('aMove', this.m, 1); return g;
  }
}

/** Shapes that never move and share a material, sent to the card in one go. What is out of view, or further off than userData.reach, is skipped.
 * tiles: [shape, matrix?]. */
export function batch(tiles, mat) {
  let v = 0, n = 0; const ids = new Map(); for (const [g] of tiles) { if (ids.has(g)) continue; ids.set(g, -1); v += g.attributes.position.count; n += g.index ? g.index.count : 0; }
  const b = new THREE.BatchedMesh(tiles.length, v, n, mat), I = new THREE.Matrix4(); b.sortObjects = false; b.at = []; const c = new THREE.Vector3();
  const box = new THREE.Box3(), ball = new THREE.Sphere(); for (const [g, m] of tiles) { let G = ids.get(g); if (G < 0) { g.computeBoundingBox(); g.computeBoundingSphere(); ids.set(g, G = b.addGeometry(g)); b.getBoundingBoxAt(G, box); } const id = b.addInstance(G); b.setMatrixAt(id, m || I); b.getBoundingSphereAt(G, ball); b.boundingSphere ? b.boundingSphere.union(ball.clone().applyMatrix4(m || I)) : b.boundingSphere = ball.clone().applyMatrix4(m || I); const s = g.boundingSphere, k = m ? m.getMaxScaleOnAxis() : 1; c.copy(s.center); if (m) c.applyMatrix4(m); b.at.push([c.x, c.z, s.radius * k]); g.dispose(); }
  b.frustumCulled = false; Batches.push(b); batch.done?.(b); return b;
}
/** Hands a shape to the graphics card right away, so that the city is never in memory twice while it is being built. */
export function early(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), to = new THREE.WebGLRenderTarget(1, 1), flat = new THREE.MeshBasicMaterial(); cam.position.y = 9000; cam.lookAt(0, 1e5, 0); cam.updateMatrixWorld();
  return m => { const mat = m.material, was = renderer.getRenderTarget(); release(m.geometry); m.material = flat; scene.add(m); renderer.setRenderTarget(to); renderer.render(scene, cam); renderer.setRenderTarget(was); scene.remove(m); m.material = mat; };
}
const Batches = [];
/** Joins the parts of the monuments that share a material. Small ones (userData.fine) are left out from afar. */
export function gather(root, reach) {
  root.updateMatrixWorld(true); const sets = new Map(), gone = [], back = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), W = new THREE.Matrix4();
  root.traverse(o => { if (!o.isMesh || o.isBatchedMesh || o.instanceColor || Array.isArray(o.material) || !o.visible || !o.material.customProgramCacheKey().startsWith('surface')) return; const g = o.geometry, k = [o.material.uuid, !!g.index, !!o.userData.fine, o.castShadow, o.renderOrder, Object.keys(g.attributes).sort().join()].join('|'); let s = sets.get(k); if (!s) sets.set(k, s = { mat: o.material, o, list: [] }); W.multiplyMatrices(back, o.matrixWorld); if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); s.list.push([g, M.clone().premultiply(W)]); } else s.list.push([g, W.clone()]); gone.push(o); });
  for (const o of gone) o.removeFromParent(); for (const { mat, o, list } of sets.values()) { const b = batch(list, mat); b.castShadow = o.castShadow; b.receiveShadow = o.receiveShadow; b.renderOrder = o.renderOrder; if (o.userData.fine) b.userData.reach = reach; root.add(b); }
}
/** Leaves out the tiles of small things that are too far off to be seen. */
export function near(x, z, deadline = Infinity, cursor = { batch:0, item:0 }) {
  const tiny = .004/Scatter.reach;
  for (;cursor.batch<Batches.length;cursor.batch++) {
    const b = Batches[cursor.batch], R = (b.userData.reach || Infinity)*Scatter.reach;
    while (cursor.item < b.at.length) {
      const i = cursor.item++, [X,Z,q] = b.at[i], d2 = (X-x)**2+(Z-z)**2;
      const on = d2 < (R+q)**2 && d2*tiny*tiny < q*q;
      if (b.getVisibleAt(i) !== on) b.setVisibleAt(i,on);
      if (!(cursor.item%128) && performance.now()>=deadline) return cursor;
    }
    cursor.item = 0;
  }
  return null;
}

/** fetch() that does not give up at the first hiccup. */
export async function grab(url, tries = 3) { for (let i = 1; ; i++) { try { const r = await fetch(url); if (r.ok) return r; throw new Error(url + ': ' + r.status); } catch (e) { if (i >= tries) throw e; await new Promise(f => setTimeout(f, 350 * i * i)); } } }

/** Reads the shapes made in Blender (scripts/blender) from one packed file. */
export async function models(url) {
  const r = await grab(url), b = await r.arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {};
  for (const [name, [at, N, I, s]] of Object.entries(head)) {
    const o = 4 + n + at, p = new Int16Array(b, o, N * 4), q = new Int8Array(b, o + N * 8, N * 4), c = new Uint16Array(b, o + N * 12, N * 4), P = new Float32Array(N * 3), C = new Uint16Array(N * 3), T = new Uint8Array(N), M = new Int8Array(N * 4); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] * s; C[i * 3 + k] = c[i * 4 + k]; M[i * 4 + k] = q[i * 4 + k]; } T[i] = q[i * 4 + 3] * 2; }
    const g = out[name] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('aTint', new THREE.BufferAttribute(T, 1, true)); g.setIndex(new THREE.BufferAttribute(N < 65536 ? new Uint16Array(b, o + N * 20, I).slice() : new Uint32Array(b, o + N * 20, I).slice(), 1));
  }
  return out;
}

/** Painted material that understands aTint, and runs `move` (GLSL) on the vertex before it is placed. */
export function paint({ move = '', uniforms = {}, types = {}, vary = '', lit = '', ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: .75, vertexColors: true, ...o });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'attribute float aTint;attribute float aMove;' + Object.entries(uniforms).map(([k]) => `uniform ${types[k] || 'float'} ${k};`).join('') + vary + '\n' + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, instanceColor.rgb * color.rgb, aTint);
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move);
    if (lit) s.fragmentShader = vary + '\n' + s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + lit);
  };
  m.customProgramCacheKey = () => 'paint' + move + lit; return m;
}

/** Copies packed tight: seven numbers each, sorted by square of the city, with the [first, last] of every square. */
export class Pack {
  constructor(items, cell = 60) {
    const key = t => Math.floor(t.x / cell) * 4096 + Math.floor(t.z / cell), n = items.length, K = new Float64Array(n), O = new Uint32Array(n); for (let i = 0; i < n; i++) { K[i] = key(items[i]); O[i] = i; } O.sort((a, b) => K[a] - K[b]); this.n = n; this.cell = cell;
    const d = this.data = new Float32Array(n * 7), col = this.tint = items[0]?.color ? new Uint8Array(n * 3) : null, B = this.box = [1e9, 1e9, -1e9, -1e9]; this.cells = new Map();
    for (let i = 0; i < n; i++) { const o = O[i], t = items[o], s = t.s || 1, q = i * 7; d[q] = t.x; d[q + 1] = t.y || 0; d[q + 2] = t.z; d[q + 3] = t.yaw || 0; d[q + 4] = s; d[q + 5] = t.sy || s; d[q + 6] = t.sz || s; if (col) { col[i * 3] = Math.min(255, Math.sqrt(t.color.r) * 255 + .5); col[i * 3 + 1] = Math.min(255, Math.sqrt(t.color.g) * 255 + .5); col[i * 3 + 2] = Math.min(255, Math.sqrt(t.color.b) * 255 + .5); } if (t.x < B[0]) B[0] = t.x; if (t.z < B[1]) B[1] = t.z; if (t.x > B[2]) B[2] = t.x; if (t.z > B[3]) B[3] = t.z; const c = this.cells.get(K[o]); if (c) c[1] = i + 1; else this.cells.set(K[o], [i, i + 1]); }
  }
  static of(items, cell) { let m = packs.get(items); if (!m) packs.set(items, m = {}); return m[cell] ||= new Pack(items, cell); }
}
const packs = new WeakMap(), SQ = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2);
// A conservative horizon for small street details. Test a fan of rays
// against the existing city height map once per 3 m, not once per object.
// Leave gaps open around corners and never use this for the skyline.
const rays=128, tau=2*Math.PI;
const wall=new Uint8Array(rays), behind=new Uint8Array(rays);
const rayX=Float32Array.from(wall,(_,i)=>Math.cos(i*tau/rays));
const rayZ=Float32Array.from(wall,(_,i)=>Math.sin(i*tau/rays));
let prevX=Infinity, prevZ=Infinity, useWalls=false, rayCursor=rays;
export function streetHorizon(city,x,z,enabled) {
  useWalls=enabled;
  if(!enabled)return;
  // Keep the last complete horizon until all four sectors are ready.
  // Never reuse it across a teleport or scenery runs at another site.
  const travel=(x-prevX)**2+(z-prevZ)**2;
  const jumped=travel>16**2;
  if(jumped || rayCursor===rays) {
    if(travel<9)return;
    prevX=x; prevZ=z;
    rayCursor=0;
  }
  const end=jumped ? rays : rayCursor+32;
  for(;rayCursor<end;rayCursor++){
    const dx=rayX[rayCursor], dz=rayZ[rayCursor];
    wall[rayCursor]=255;
    for(let d=9;d<85;d+=4) if(city.roof(prevX+dx*d,prevZ+dz*d)>=12) {
      wall[rayCursor]=d;
      break;
    }
  }
  if(rayCursor!==rays)return;
  for(let i=0;i<rays;i++) {
    let edge=0;
    for(let j=-4;j<=4;j++) edge=Math.max(edge,wall[(i+j)&127]);
    behind[i]=edge;
  }
}
function hiddenByWall(x,z,d) {
  const edge=behind[Math.round(Math.atan2(z,x)*rays/tau)&127];
  return edge<255 && d>edge+18;
}

/** Many copies of one thing, of which only those near the camera are drawn. items: {x,z,y?,yaw?,s?,color?}, or 'live' when they come and go by the square (load, drop). */
export class Scatter {
  constructor(scene, items, geo, mat, { min = 0, max = 300, cap = 4000, shadow = false, cast = 64, cell = 60, step = 18 } = {}) {
    if(!geo.boundingSphere) geo.computeBoundingSphere();
    this.extent=geo.boundingSphere.radius+geo.boundingSphere.center.length();
    Object.assign(this, { min, max, step, cell, cast }); const live = items === 'live', P = live ? null : Pack.of(items, cell), col = live || !!P.tint; this.packs = new Map(live ? [] : [[0, P]]); this.live = live;
    this.cap = live ? cap : Math.min(cap, P.n); this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.cap)); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow; this.mesh.count = 0; this.mesh.renderOrder = 10;
    if (col) this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    // only the copies close enough to matter are drawn into the shadow map; update() puts those first
    const m = this.mesh; let all = 0; this.all = 0; m.onBeforeShadow = () => { all = m.count; m.count = this.short ? this.all : Math.min(all, this.close); }; m.onAfterShadow = () => { m.count = all; }; this.close = 0;
    scene.add(this.mesh); this.last = null;
  }
  load(k, pack) { this.packs.set(k, pack); this.last = null; }
  drop(k) { if (this.packs.delete(k)) this.last = null; }
  /** yaw: where the camera looks; half: half its width of view. Copies behind it are left out unless they are near enough to throw a shadow. */
  update(x, z, force, yaw = null, half = 1) {
    const L = this.last; if (!force && this.reach === Scatter.reach && L && Math.hypot(x - L[0], z - L[1]) < this.step && (yaw === null || L[2] !== null && Math.abs(Math.atan2(Math.sin(yaw - L[2]), Math.cos(yaw - L[2]))) < .2)) return false; if (L) { L[0] = x; L[1] = z; L[2] = yaw; } else this.last = [x, z, yaw];
    this.reach = Scatter.reach;
    const c = this.cell, K = Scatter.reach, r = Math.max(this.floorRange || 0, this.max * K), lo = this.min * K, e = this.mesh.instanceMatrix.array, col = this.mesh.instanceColor?.array, S = this.mesh.castShadow ? this.cast : 30, C = c * .71, short = this.short = r <= S && yaw !== null, fx = Math.sin(yaw), fz = -Math.cos(yaw), cone = Math.cos(half + .32), late = this.late ||= []; let n = 0; late.length = 0;
    const mobileTrim=this.facade && K<1;
    const set = (D7, tint, k) => { const q = k * 7; place(e, n, D7[q], D7[q + 1], D7[q + 2], D7[q + 3], D7[q + 4], D7[q + 5], D7[q + 6]); if (col && tint) { const c = k * 3; col[n * 3] = SQ[tint[c]]; col[n * 3 + 1] = SQ[tint[c + 1]]; col[n * 3 + 2] = SQ[tint[c + 2]]; } n++; };
    for (let far = 0; far < 2; far++) { if (far && r <= S) break; const R = far ? r : Math.min(r, S); for (const P of this.packs.values()) { const B = P.box; if (x + R < B[0] || x - R > B[2] || z + R < B[1] || z - R > B[3]) continue; const D7 = P.data, tint = P.tint, i1 = Math.floor(Math.min(x + R, B[2]) / c), j0 = Math.floor(Math.max(z - R, B[1]) / c), j1 = Math.floor(Math.min(z + R, B[3]) / c); for (let i = Math.floor(Math.max(x - R, B[0]) / c); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = P.cells.get(i * 4096 + j); if (!l) continue; if (far) { const X = (i + .5) * c - x, Z = (j + .5) * c - z, D = Math.hypot(X, Z); if (D - C > r || D + C < S || D + C < lo) continue; if (yaw !== null && D > C) { const a = Math.atan2(X, -Z) - yaw; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > half + .24 + Math.asin(Math.min(1, C / D))) continue; } }
      for (let k = l[0]; k < l[1]; k++) { const q = k * 7, X = D7[q] - x, Z = D7[q + 2] - z, d = Math.sqrt(X * X + Z * Z); if (d > r || n >= this.cap || (d > S) !== (far === 1)) continue;
        if (K<1 && useWalls && d>34 && d<170 && Math.abs(D7[q+1])<8 &&
            this.extent*Math.max(Math.abs(D7[q+4]),D7[q+5],Math.abs(D7[q+6]))<6 && hiddenByWall(X,Z,d)) continue;
        if (mobileTrim) {
          // A cornice 18 m overhead never needs its closest mesh. Allow
          // generous overlap at corners and retain two-sided railings.
          const h=D7[q+1]-1.6;
          const range=(d*d+h*h)*(K<=.6?1.44:1.12);
          if(range>r*r || range<lo*lo) continue;
          if (!this.twoSided && d>8 &&
              X*Math.sin(D7[q+3])-Z*Math.cos(D7[q+3])>6) continue;
        } else if (d<lo) continue; // A cell can straddle the view edge. Keep a travel margin between updates.
        if (yaw !== null && (far || short || !this.mesh.castShadow) && X * fx + Z * fz < d * cone - (short ? 5 : this.step + 5)) {
          if (short && this.mesh.castShadow) late.push(P, k);
          continue;
        } set(D7, tint, k); }
    } } if (!far) this.close = n; }
    const seen = n; if (this.mesh.castShadow) for (let i = 0; i < late.length && n < this.cap; i += 2) set(late[i].data, late[i].tint, late[i + 1]);
    const m = this.mesh; this.all = n; m.count = short ? seen : n; m.visible = n > 0 && !this.hidden; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (col) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; } return true;
  }
}
/** Hands a finished shape to the graphics card and lets go of the copy in memory. */
const small = new WeakMap(); // directions fit in a quarter of the space
export function release(g) { if (!g.boundingSphere) g.computeBoundingSphere(); const N = g.attributes.normal; if (N && N.itemSize === 3 && N.array instanceof Float32Array && !N.isInstancedBufferAttribute) { let q = small.get(N); if (!q) { const a = N.array, n = a.length / 3, o = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, a[i * 3 + k])) * 127); small.set(N, q = new THREE.BufferAttribute(o, 4, true)); } g.setAttribute('normal', q); }
  for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInstancedBufferAttribute && a.array) a.onUpload(a === g.index ? function () { this.array = new this.array.constructor(0); } : function () { this.array = null; }); }
/** How far detail reaches, set by the picture quality. */
Scatter.reach = 1;
/** Writes one instance matrix. yaw 0 faces north (-z) and grows clockwise, as on a compass. */
export function place(e, n, x, y, z, yaw, sx = 1, sy = sx, sz = sx) { const c = Math.cos(yaw), s = Math.sin(yaw), o = n * 16; e[o] = c * sx; e[o + 1] = 0; e[o + 2] = s * sx; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sy; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = -s * sz; e[o + 9] = 0; e[o + 10] = c * sz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; }

/** A compact list of numbers that grows as needed. */
class Grow {
  constructor(K, n = 384) { this.a = new K(n); this.length = 0; }
  need(k) { const n = this.length + k; if (n > this.a.length) { const b = new this.a.constructor(Math.max(n, Math.ceil(this.a.length * 1.6))); b.set(this.a); this.a = b; } }
  two(a, b) { this.need(2); const n = this.length; this.a[n] = a; this.a[n + 1] = b; this.length = n + 2; }
  three(a, b, c) { this.need(3); const n = this.length; this.a[n] = a; this.a[n + 1] = b; this.a[n + 2] = c; this.length = n + 3; }
  done() { const o = this.a.slice(0, this.length); this.a = null; return o; }
}
/** Flat strips and patches lying on the ground, gathered per square of the city so the camera can skip most of them. */
export class Flat {
  constructor(tile = 260) { this.tile = tile; this.t = new Map(); }
  bin(x, z) { const k = Math.floor(x / this.tile) + ',' + Math.floor(z / this.tile); let b = this.t.get(k); if (!b) this.t.set(k, b = { p: new Grow(Float32Array), a: new Grow(Float32Array), i: new Grow(Uint32Array) }); return b; }
  /** A strip along a line, from half-width l on the left to r on the right. Mitred at the bends. */
  ribbon(pts, l, r = l, s0 = 0) {
    const n = pts.length / 2, b = this.bin(pts[0], pts[1]), base = b.p.length / 3; let s = s0;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2], z = pts[i * 2 + 1]; let ax, az, bx, bz; if (i) { ax = x - pts[i * 2 - 2]; az = z - pts[i * 2 - 1]; const d = Math.hypot(ax, az) || 1; s += d; ax /= d; az /= d; } if (i < n - 1) { bx = pts[i * 2 + 2] - x; bz = pts[i * 2 + 3] - z; const d = Math.hypot(bx, bz) || 1; bx /= d; bz /= d; }
      if (!i) { ax = bx; az = bz; } if (i === n - 1) { bx = ax; bz = az; }
      let nx = -(az + bz), nz = ax + bx; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d; const k = Math.min(1.8, 1 / Math.max(.4, nx * -az + nz * ax));
      b.p.three(x - nx * l * k, 0, z - nz * l * k); b.p.three(x + nx * r * k, 0, z + nz * r * k); b.a.two(s, 0); b.a.two(s, 1);
      if (i) { const q = base + i * 2; b.i.three(q - 2, q - 1, q); b.i.three(q - 1, q + 1, q); }
    }
  }
  disc(x, z, r, n = 12) { const b = this.bin(x, z), c = b.p.length / 3; b.p.three(x, 0, z); b.a.two(0, 0); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; b.p.three(x + Math.cos(t) * r, 0, z + Math.sin(t) * r); b.a.two(0, 1); b.i.three(c, c + 1 + (i + 1) % n, c + 1 + i); } }
  poly(rings) {
    const b = this.bin(rings[0][0], rings[0][1]), v = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }), c = b.p.length / 3;
    const outer = v[0]; if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse(); for (const h of v.slice(1)) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    for (const r of v) for (const q of r) { b.p.three(q.x, 0, q.y); b.a.two(0, 0); }
    for (const f of THREE.ShapeUtils.triangulateShape(outer, v.slice(1))) b.i.three(c + f[0], c + f[2], c + f[1]);
  }
  /** One shape a tile. Places are kept as whole numbers where that is exact enough. s: true or 'along' keeps how far along and across every point lies, 'edge' only across (as the height), false neither. */
  geos(s = true) {
    const g = [], all = [...this.t.values()].filter(b => b.i.length); this.t.clear(); const mids = all.map(b => { const p = b.p.a; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); } return [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0, 1) / 2]; }), tight = s !== true && mids.every(m => m[2] < 900);
    for (let t = 0; t < all.length; t++) {
      const b = all[t], q = new THREE.BufferGeometry(), n = b.p.length / 3, up = new Int8Array(n * 4); for (let i = 1; i < up.length; i += 4) up[i] = 127; let M = null;
      if (tight) { const [cx, cz, r] = mids[t], k = r / 32700, o = new Int16Array(n * 4), p = b.p.a, a = b.a.a; for (let i = 0; i < n; i++) { o[i * 4] = Math.round((p[i * 3] - cx) / k); if (s === 'edge') o[i * 4 + 1] = a[i * 2 + 1]; o[i * 4 + 2] = Math.round((p[i * 3 + 2] - cz) / k); } q.setAttribute('position', new THREE.BufferAttribute(o, 4)); M = new THREE.Matrix4().makeScale(k, k, k).setPosition(cx, 0, cz); }
      else q.setAttribute('position', new THREE.BufferAttribute(b.p.done(), 3));
      if (s !== 'edge' || !tight) q.setAttribute('normal', new THREE.BufferAttribute(up, 4, true)); if (s === true || s === 'along' || !tight) q.setAttribute('aS', new THREE.BufferAttribute(b.a.done(), 2)); const I = b.i.done(); q.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(I) : I, 1)); g.push([q, M]); all[t] = null;
    }
    return g;
  }
  meshes(mat, order, y = 0, shadow = true, reach = 0) {
    const g = this.geos(mat.userData.lay || false); if (!g.length) return new THREE.Group(); const m = batch(g, mat); m.renderOrder = order; m.receiveShadow = shadow; m.position.y = y; m.userData.reach = reach; return m;
  }
}

/** Long work gives the page a moment every few milliseconds: `if (due()) await rest();` */
let since = 0; const mc = new MessageChannel(), waitingFor = []; mc.port1.onmessage = () => { since = performance.now(); waitingFor.shift()?.(); };
export const due = () => performance.now() - since > 14, rest = () => new Promise(r => { waitingFor.push(r); mc.port2.postMessage(0); });
/** Corners of a big mesh in compact arrays that grow as needed: place, direction, colour, and whatever else is asked for as [name, numbers a corner].
 * Places are whole centimetres from (ox, oz), so that a corner takes 28 bytes: the mesh is put there and drawn at a hundredth. */
export class Store {
  constructor(more, ox = 0, oz = 0, n = 4096) { this.ox = ox; this.oz = oz; this.n = 0; this.m = 0; this.cap = n; this.p = new Int16Array(n * 4); this.d = new Int8Array(n * 4); this.c = new Uint8Array(n * 4); this.more = more.map(([name, k]) => ({ name, k, a: new Int16Array(n * k) })); this.i = new Uint32Array(n * 2); }
  room(v, i) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; const g = (a, k) => { const b = new a.constructor(this.cap * k); b.set(a); return b; }; this.p = g(this.p, 4); this.d = g(this.d, 4); this.c = g(this.c, 4); for (const q of this.more) q.a = g(q.a, q.k); }
    if (this.m + i > this.i.length) { const b = new Uint32Array(Math.max(this.i.length * 2, this.m + i)); b.set(this.i); this.i = b; }
  }
  vert(x, y, z, nx, ny, nz, c) { const n = this.n++, b = n * 4, p = this.p, X = Math.round((x - this.ox) * 100), Z = Math.round((z - this.oz) * 100); if (X > 32767 || X < -32768 || Z > 32767 || Z < -32768) this.over = true; p[b] = X; p[b + 1] = Math.round(y * 100); p[b + 2] = Z; this.d[b] = nx * 127; this.d[b + 1] = ny * 127; this.d[b + 2] = nz * 127; this.c[b] = c.r * 255 + .5; this.c[b + 1] = c.g * 255 + .5; this.c[b + 2] = c.b * 255 + .5; this.c[b + 3] = 255; return n; }
  tri(a, b, c) { const i = this.i, m = this.m; i[m] = a; i[m + 1] = b; i[m + 2] = c; this.m = m + 3; }
  /** Four corners just placed, seen from their front. */
  quad() { const b = this.n - 4; this.tri(b, b + 2, b + 1); this.tri(b, b + 3, b + 2); }
  build() { const g = new THREE.BufferGeometry(), n = this.n, a = (name, v, k, w) => g.setAttribute(name, new THREE.BufferAttribute(v.slice(0, n * k), k, w)); a('position', this.p, 4); a('normal', this.d, 4, true); a('color', this.c, 4, true); for (const q of this.more) a(q.name, q.a, q.k); g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(this.i.subarray(0, this.m)) : this.i.slice(0, this.m), 1)); return g; }
  put(mesh) { mesh.position.set(this.ox, 0, this.oz); mesh.scale.setScalar(.01); mesh.updateMatrix(); return mesh; }
}
