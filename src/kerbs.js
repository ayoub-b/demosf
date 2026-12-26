// Kerbstones that really stand up, wherever a pavement meets the road and nothing crosses it; red and white near the junctions. A street gets its stones when the rider first comes near.
import * as THREE from 'three';
import { Grid } from './city.js';
import { Shape, paint, place, Scatter } from './kit.js';
const RED = new THREE.Color('#a8261c'), PALE = new THREE.Color('#d9d4c8'), STONE = new THREE.Color('#b3ada2'), REACH = 75, CAP = 1400;

function stone() { // two of them, a metre each; the road is on the left
  const g = new Shape(), w = .18, h = .10, q = new THREE.PlaneGeometry(1, 1);
  g.add(q, { scale: [2, h, 1], at: [-w / 2, h / 2, 0], rot: [0, -Math.PI / 2, 0], tint: 1, color: '#b8b4ac' }).add(q, { scale: [w * .84, 2, 1], at: [.01, h, 0], rot: [-Math.PI / 2, 0, 0], tint: 1 }).add(q, { scale: [.03, 2, 1], at: [-w / 2 + .005, h - .006, 0], rot: [-Math.PI / 2, -.7, 0], tint: 1 })
    .add(q, { scale: [2, .12, 1], at: [w / 2 + .03, h / 2, 0], rot: [-.55, Math.PI / 2, 0, 'YXZ'], tint: 1, color: '#cfcac0' }); for (const z of [-.995, -.005]) g.box(.012 + w, h + .004, .012, { at: [0, h / 2, z], color: '#5d5952' });
  return g.build();
}

/** Drawn like a Scatter: update() lays out the stones around the camera. */
export class Kerbs {
  constructor(scene, city) {
    this.city = city; this.zebra = new Grid(20); for (const z of city.walks.zebra) for (const [x, y] of [[z[0], z[1]], [z[2], z[3]]]) this.zebra.addSegment(x, y, x + .01, y, [x, y], 0);
    const m = this.mesh = new THREE.InstancedMesh(stone(), paint({ roughness: .95 }), CAP); m.setColorAt(0, STONE); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.renderOrder = 10; scene.add(m); this.done = new Map(); this.last = null; this.seen = new Set();
  }
  /** x, z, yaw, half length, colour for every pair of stones along one street. */
  lay(e) {
    const c = this.city, out = [], rows = [[], []], n = Math.floor(e.len / 2), l = e.len / n, red = e.kind <= 3 && (e.len * 7 + e.name) % 1 < .45, free = (x, z) => c.open(x, z, x, z, -.06);
    for (let i = 0; i < n; i++) {
      const s = (i + .5) * l, p = e.path.at(s), px = p.x, pz = p.z, dx = p.dx, dz = p.dz, end = Math.min(s, e.len - s); for (const k of [-1, 1]) { const o = (e.w / 2 + .09) * k, x = px - dz * o, z = pz + dx * o, a = l * .5; let walk = false; this.zebra.near(x, z, 3, q => { walk ||= Math.hypot(q[0] - x, q[1] - z) < 2.3; }); if (walk) continue; if (!free(x, z) || !free(x - dx * a, z - dz * a) || !free(x + dx * a, z + dz * a) || c.railed(x, z, 2.1) || c.clearance(x, z, .15) < .15) continue; rows[k > 0 ? 1 : 0].push(i, x, z, Math.atan2(dx * k, -dz * k), l / 2 * 1.01, red && end < 19 ? 1 + i % 2 : 0); }
    }
    for (const l of rows) for (let i = 0; i < l.length;) { let j = i + 6; while (j < l.length && l[j] === l[j - 6] + 1) j += 6; if (j - i >= 18 || e.len < 8) for (; i < j; i += 6) out.push(...l.slice(i + 1, i + 6)); i = j; } // no odd stones on their own in the road
    return Float32Array.from(out);
  }
  update(x, z, force, yaw = null, half = 1) {
    const L = this.last; if (!force && this.reach === Scatter.reach && !this.more && L && Math.hypot(x - L[0], z - L[1]) < 6 && (yaw === null || Math.abs(Math.atan2(Math.sin(yaw - L[2]), Math.cos(yaw - L[2]))) < .2)) return false; this.reach = Scatter.reach; this.last = [x, z, yaw];
    const t = performance.now(), m = this.mesh, M = m.instanceMatrix.array, C = m.instanceColor.array, R = REACH * Math.min(1.3, Scatter.reach), seen = this.seen, sx = Math.sin(yaw ?? 0), sz = -Math.cos(yaw ?? 0); let n = 0; this.more = false; seen.clear();
    this.city.streets.near(x, z, R, ([e]) => {
      if (seen.has(e)) return; seen.add(e); if (e.kind > 4 || e.w < 4.6 || !(e.side > .6) || !this.city.main[e.a]) return;
      let d = this.done.get(e); if (!d) { if (!force && performance.now() - t > 2) { this.more = true; return; } this.done.set(e, d = this.lay(e)); }
      for (let i = 0; i < d.length && n < CAP; i += 5) { const X = d[i] - x, Z = d[i + 1] - z, q = X * X + Z * Z; if (q > R * R || yaw !== null && q > 36 && X * sx + Z * sz < Math.sqrt(q) * Math.cos(Math.min(3, half + .35))) continue; place(M, n, d[i], 0, d[i + 1], d[i + 2], 1, 1, d[i + 3]); const c = d[i + 4] ? d[i + 4] > 1 ? RED : PALE : STONE; C[n * 3] = c.r; C[n * 3 + 1] = c.g; C[n * 3 + 2] = c.b; n++; }
    });
    m.count = n; m.visible = n > 0; for (const [a, k] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } return true;
  }
}
