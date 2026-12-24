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

/** Painted material that understands aTint, and runs `move` (GLSL) on the vertex before it is placed. */
export function paint({ move = '', uniforms = {}, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: .75, vertexColors: true, ...o });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'attribute float aTint;attribute float aMove;' + Object.entries(uniforms).map(([k]) => `uniform float ${k};`).join('') + '\n' + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, instanceColor.rgb * color.rgb, aTint);
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move);
  };
  m.customProgramCacheKey = () => 'paint' + move; return m;
}

/** Many copies of one thing, of which only those near the camera are drawn. items: {x,z,y?,yaw?,s?,color?} */
export class Scatter {
  constructor(scene, items, geo, mat, { min = 0, max = 300, cap = 4000, shadow = false, cell = 60, step = 18 } = {}) {
    Object.assign(this, { items, min, max, step }); this.cells = new Map(); this.cell = cell;
    for (const it of items) { const k = Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(it); }
    this.cap = Math.min(cap, items.length); this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.cap)); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow; this.mesh.count = 0; this.mesh.renderOrder = 10;
    if (items[0]?.color) this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    // only the copies close enough to matter are drawn into the shadow map; update() puts those first
    const m = this.mesh; let all = 0; m.onBeforeShadow = () => { all = m.count; m.count = Math.min(all, this.close); }; m.onAfterShadow = () => { m.count = all; }; this.close = 0;
    scene.add(this.mesh); this.last = null;
  }
  update(x, z, force) {
    if (!force && this.last && Math.hypot(x - this.last[0], z - this.last[1]) < this.step) return; this.last = [x, z];
    const c = this.cell, K = Scatter.reach, r = this.max * K, lo = this.min * K, e = this.mesh.instanceMatrix.array, col = this.mesh.instanceColor?.array, S = this.mesh.castShadow ? 105 : 0; let n = 0;
    for (const far of S && r > S ? [0, 1] : [2]) { const R = far ? r : S; for (let i = Math.floor((x - R) / c); i <= Math.floor((x + R) / c); i++) for (let j = Math.floor((z - R) / c); j <= Math.floor((z + R) / c); j++) for (const t of this.cells.get(i + ',' + j) || []) {
      const d = Math.hypot(t.x - x, t.z - z); if (d > r || d < lo || n >= this.cap || far < 2 && (d > S) !== !!far) continue;
      place(e, n, t.x, t.y || 0, t.z, t.yaw || 0, t.s || 1, t.sy || t.s || 1, t.sz || t.s || 1); if (col) { col[n * 3] = t.color.r; col[n * 3 + 1] = t.color.g; col[n * 3 + 2] = t.color.b; } n++;
    } if (far !== 1) this.close = n; }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (col) this.mesh.instanceColor.needsUpdate = true;
  }
}
/** How far detail reaches, set by the picture quality. */
Scatter.reach = 1;
/** Writes one instance matrix. yaw 0 faces north (-z) and grows clockwise, as on a compass. */
export function place(e, n, x, y, z, yaw, sx = 1, sy = sx, sz = sx) { const c = Math.cos(yaw), s = Math.sin(yaw), o = n * 16; e[o] = c * sx; e[o + 1] = 0; e[o + 2] = s * sx; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sy; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = -s * sz; e[o + 9] = 0; e[o + 10] = c * sz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; }

/** Flat strips and patches lying on the ground, gathered per square of the city so the camera can skip most of them. */
export class Flat {
  constructor(tile = 1100) { this.tile = tile; this.t = new Map(); }
  bin(x, z) { const k = Math.floor(x / this.tile) + ',' + Math.floor(z / this.tile); let b = this.t.get(k); if (!b) this.t.set(k, b = { p: [], a: [], i: [] }); return b; }
  /** A strip along a line, from half-width l on the left to r on the right. Mitred at the bends. */
  ribbon(pts, l, r = l, s0 = 0) {
    const n = pts.length / 2, b = this.bin(pts[0], pts[1]), base = b.p.length / 3; let s = s0;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2], z = pts[i * 2 + 1]; let ax, az, bx, bz; if (i) { ax = x - pts[i * 2 - 2]; az = z - pts[i * 2 - 1]; const d = Math.hypot(ax, az) || 1; s += d; ax /= d; az /= d; } if (i < n - 1) { bx = pts[i * 2 + 2] - x; bz = pts[i * 2 + 3] - z; const d = Math.hypot(bx, bz) || 1; bx /= d; bz /= d; }
      if (!i) { ax = bx; az = bz; } if (i === n - 1) { bx = ax; bz = az; }
      let nx = -(az + bz), nz = ax + bx; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d; const k = Math.min(1.8, 1 / Math.max(.4, nx * -az + nz * ax));
      b.p.push(x - nx * l * k, 0, z - nz * l * k, x + nx * r * k, 0, z + nz * r * k); b.a.push(s, 0, s, 1);
      if (i) { const q = base + i * 2; b.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    }
  }
  disc(x, z, r, n = 12) { const b = this.bin(x, z), c = b.p.length / 3; b.p.push(x, 0, z); b.a.push(0, 0); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; b.p.push(x + Math.cos(t) * r, 0, z + Math.sin(t) * r); b.a.push(0, 1); b.i.push(c, c + 1 + (i + 1) % n, c + 1 + i); } }
  poly(rings) {
    const b = this.bin(rings[0][0], rings[0][1]), v = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }), c = b.p.length / 3;
    const outer = v[0]; if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse(); for (const h of v.slice(1)) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    for (const r of v) for (const q of r) { b.p.push(q.x, 0, q.y); b.a.push(0, 0); }
    for (const f of THREE.ShapeUtils.triangulateShape(outer, v.slice(1))) b.i.push(c + f[0], c + f[2], c + f[1]);
  }
  meshes(mat, order, y = 0, shadow = true) {
    const g = new THREE.Group();
    for (const b of this.t.values()) {
      if (!b.i.length) continue; const q = new THREE.BufferGeometry(), nn = new Float32Array(b.p.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
      q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); q.setAttribute('aS', new THREE.Float32BufferAttribute(b.a, 2)); q.setIndex(b.i);
      const m = new THREE.Mesh(q, mat); m.renderOrder = order; m.receiveShadow = shadow; m.position.y = y; g.add(m);
    }
    return g;
  }
}
