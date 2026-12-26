// The city file, decoded: streets as a graph, walls as a collision grid, and the questions the rest of the game asks of them.
const decode = a => { const o = new Float32Array(a.length); let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o[i] = x / 10; o[i + 1] = z / 10; } return o; };

/** Buckets for "what is near this point". */
export class Grid {
  constructor(size) { this.size = size; this.cells = new Map(); }
  key(i, j) { return (i + 4096) * 8192 + j + 4096; }
  addSegment(x1, z1, x2, z2, item, pad = 0) {
    const s = this.size, a = Math.floor((Math.min(x1, x2) - pad) / s), b = Math.floor((Math.max(x1, x2) + pad) / s), c = Math.floor((Math.min(z1, z2) - pad) / s), d = Math.floor((Math.max(z1, z2) + pad) / s);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = this.key(i, j); let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(item); }
  }
  near(x, z, r, f) {
    const s = this.size;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) { const l = this.cells.get(this.key(i, j)); if (l) for (const it of l) f(it); }
  }
}

/** The same for walls, of which there are hundreds of thousands: five numbers each in one long list. What `near` hands over is only good until the next one. */
class Walls {
  constructor(size) { this.size = size; this.d = new Float32Array(1 << 16); this.n = 0; this.m = 0; this.what = new Int32Array(1 << 16); this.then = new Int32Array(1 << 16); this.cells = new Map(); this.out = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; this.deep = 0; }
  addSegment(x1, z1, x2, z2, r = 0) {
    const more = a => { const b = new a.constructor(Math.ceil(a.length * 1.5)); b.set(a); return b; }, s = this.size, a = Math.floor((Math.min(x1, x2) - r) / s), b = Math.floor((Math.max(x1, x2) + r) / s), c = Math.floor((Math.min(z1, z2) - r) / s), e = Math.floor((Math.max(z1, z2) + r) / s), q = this.n++, o = q * 5; if (o + 5 > this.d.length) this.d = more(this.d); const D = this.d; D[o] = x1; D[o + 1] = z1; D[o + 2] = x2; D[o + 3] = z2; D[o + 4] = r;
    for (let i = a; i <= b; i++) for (let j = c; j <= e; j++) { const k = (i + 4096) * 8192 + j + 4096, m = this.m++; if (m >= this.what.length) { this.what = more(this.what); this.then = more(this.then); } this.what[m] = q; this.then[m] = this.cells.get(k) ?? -1; this.cells.set(k, m); }
  }
  near(x, z, r, f) {
    const s = this.size, D = this.d, t = this.out[this.deep] || [0, 0, 0, 0, 0]; this.deep++;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) for (let m = this.cells.get((i + 4096) * 8192 + j + 4096) ?? -1; m >= 0; m = this.then[m]) { const o = this.what[m] * 5; t[0] = D[o]; t[1] = D[o + 1]; t[2] = D[o + 2]; t[3] = D[o + 3]; t[4] = D[o + 4]; f(t); }
    this.deep--;
  }
}

export function closest(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l)) : 0;
  const px = x1 + dx * t, pz = z1 + dz * t; return { x: px, z: pz, t, d: Math.hypot(x - px, z - pz) };
}

/** Just the distance, leaving nothing behind in memory: this is asked millions of times. */
export function apart(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l = dx * dx + dz * dz; let t = l ? ((x - x1) * dx + (z - z1) * dz) / l : 0; if (t < 0) t = 0; else if (t > 1) t = 1;
  const a = x - x1 - dx * t, b = z - z1 - dz * t; return Math.sqrt(a * a + b * b);
}

export function insideRings(x, z, rings) {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
}

/** A line you can ask "where is metre s, and which way does it point there". */
export class Path {
  constructor(pts) { this.pts = pts; this.cum = [0]; for (let i = 2; i < pts.length; i += 2) this.cum.push(this.cum.at(-1) + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); this.length = this.cum.at(-1); }
  at(s, out = {}) {
    s = Math.max(0, Math.min(this.length, s)); let lo = 0, hi = this.cum.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.cum[m] <= s) lo = m; else hi = m - 1; }
    const p = this.pts, i = lo * 2, l = this.cum[lo + 1] - this.cum[lo] || 1, t = (s - this.cum[lo]) / l;
    out.dx = (p[i + 2] - p[i]) / l; out.dz = (p[i + 3] - p[i + 1]) / l; out.x = p[i] + (p[i + 2] - p[i]) * t; out.z = p[i + 1] + (p[i + 3] - p[i + 1]) * t; return out;
  }
  project(x, z, from = 0, to = Infinity) {
    let bd = Infinity, bi = -1; const p = this.pts, cum = this.cum;
    for (let i = 0; i < cum.length - 1; i++) { if (cum[i + 1] < from || cum[i] > to) continue; const d = apart(x, z, p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]); if (d < bd) { bd = d; bi = i; } }
    if (bi < 0) return { d: Infinity, s: 0 }; const c = closest(x, z, p[bi * 2], p[bi * 2 + 1], p[bi * 2 + 2], p[bi * 2 + 3]); c.s = cum[bi] + c.t * (cum[bi + 1] - cum[bi]); return c;
  }
}

function footprint(points,x,z,angle) {
  const c = Math.cos(angle*Math.PI/180), s = Math.sin(angle*Math.PI/180);
  return Float32Array.from(points, (v,i) => i%2 ? z + points[i-1]*s + v*c : x + v*c - points[i+1]*s);
}

export class City {
  constructor(d) {
    this.bounds = d.bounds; this.areas = d.areas || [d.bounds]; this.names = d.names.map(([fr, ar]) => [fr, (ar || '').replace(/[A-Za-zÀ-ÿ'’.-]+/g, '').trim()]); this.nodes = decode(d.nodes);
    this.edges = d.edges.map(([a, b, kind, w, side, one, name, pts], id) => { const path = new Path(decode(pts)); return { id, a, b, kind, w: w / 10, side: side / 10, one, name, path, pts: path.pts, len: path.length }; });
    this.adj = Array.from({ length: this.nodes.length / 2 }, () => []);
    for (const e of this.edges) { this.adj[e.a].push(e); this.adj[e.b].push(e); }
    this.buildings = d.buildings.concat(d.infill || []).map(([h, style, seed, rings]) => ({ h: h / 10, style, seed: seed / 256, rings: rings.map(decode) })); for (const b of this.buildings) if (b.style === 5) { const r = b.rings[0]; let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; a = Math.abs(a / 2); if (a > 560) b.style = 2; else b.h = a < 45 ? 3.3 : a > 260 && Math.floor(b.seed * 256 + .5) / 256 * 3 % 1 > .75 ? 9.6 : 6.4; } // villas have one floor over the ground floor
    { const f = this.buildings.find(b => b.h > 118 && b.rings[0].length === 8 && Math.hypot(b.rings[0][0] + 3798, b.rings[0][1] - 3485) < 45); if (f) f.bare = true; } // src/anfa.js draws the tower of Casablanca Finance City
    for (const [ids, o] of SPECIAL) for (const i of ids) Object.assign(this.buildings[i], o);
    // Rialto replaces a generic corner. The café is missing from this
    // building layer, so also register its walls for routing, shadows and sound.
    const rialto = this.buildings[25796];
    if (Math.abs(rialto.rings[0][0] - 521.2) < .3) {
      rialto.bare = true;
      rialto.style = -1;
      rialto.h = 12.5;
      const front = [14,0, 4,0, 2.47,.31, 1.17,1.17, .31,2.47, 0,4, 0,11, 14,11];
      rialto.rings[0] = footprint(front,508.2,64.6,22.4);
    }
    this.buildings.push({ bare:true, style:-1, seed:0, h:10.4,
      rings:[footprint([-7,-5.5, 7,-5.5, 7,5.5, -7,5.5],-30,-1116,-22)] });
    this.ground = Object.fromEntries(Object.entries(d.ground).map(([k, v]) => [k, v.map(p => p.map(decode))]));
    const pt = l => l.map(p => [p[0] / 10, p[1] / 10]);
    for (const k of ['trees', 'signals', 'crossings', 'fountains', 'stops']) this[k] = pt(d[k]);
    this.walls = d.walls.map(([hedge, l, seed]) => { const w = { hedge: hedge === 1, gate: hedge === 2, pts: decode(l) }; if (seed !== undefined) { w.seed = seed / 256; const k = w.seed * 53.7 % 1; w.tall = k < .34 ? 1.85 : k < .60 ? 1.6 : k < .80 ? 1.05 : 2.25; } return w; }); // seed: whose garden it is
    { let x = 0, z = 0; this.garden = (d.garden || []).map(l => { const o = new Float32Array(l.length); for (let i = 0; i < l.length; i += 2) { o[i] = (x += l[i]) / 2; o[i + 1] = (z += l[i + 1]) / 2; } return o; }); }
    this.trams = d.trams.map(l => new Path(decode(l))); this.rails = d.rails.map(l => new Path(decode(l)));

    { // the white city turns its corners in a curve: some houses at a crossing get a rounded one
      const near = new Map(), key = (x, z) => Math.floor(x / 20) * 4096 + Math.floor(z / 20); this.adj.forEach((l, i) => { if (l.length > 2 && l.some(e => e.kind < 5)) { const k = key(this.nodes[i * 2], this.nodes[i * 2 + 1]); near.has(k) ? near.get(k).push(i) : near.set(k, [i]); } }); const crossing = (x, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of near.get(key(x + i * 20, z + j * 20)) || []) if (Math.hypot(this.nodes[n * 2] - x, this.nodes[n * 2 + 1] - z) < 19) return true; return false; };
      for (const b of this.buildings) { const q = b.rings[0], n = q.length / 2; if (b.skip || b.h < 10 || b.style !== 1 && b.style !== 2 || n < 4 || n > 14 || (b.seed * 61) % 1 > (b.style === 1 ? .8 : .45)) continue; let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += q[j * 2] * q[i * 2 + 1] - q[i * 2] * q[j * 2 + 1]; const way = Math.sign(a);
        for (let i = 0; i < n; i++) { const x = q[i * 2], z = q[i * 2 + 1], p = (i + n - 1) % n, o = (i + 1) % n, l1 = Math.hypot(x - q[p * 2], z - q[p * 2 + 1]), l2 = Math.hypot(q[o * 2] - x, q[o * 2 + 1] - z); if (l1 < 9 || l2 < 9) continue; const ax = (x - q[p * 2]) / l1, az = (z - q[p * 2 + 1]) / l1, cx = (q[o * 2] - x) / l2, cz = (q[o * 2 + 1] - z) / l2, turn = Math.atan2(ax * cz - az * cx, ax * cx + az * cz) * way; if (turn < 1.1 || turn > 2 || !crossing(x, z)) continue;
          const r = 4.4, t = r * Math.tan(turn / 2), X = x - ax * t - az * r * way, Z = z - az * t + ax * r * way, N = 7, pts = []; for (let k = 0; k <= N; k++) { const g = turn * k / N * way, vx = az * way, vz = -ax * way; pts.push(X + (vx * Math.cos(g) - vz * Math.sin(g)) * r, Z + (vx * Math.sin(g) + vz * Math.cos(g)) * r); }
          b.rings[0] = Float32Array.from([...q.slice(0, i * 2), ...pts, ...q.slice(i * 2 + 2)]); b.round = { i, n: N, x: X, z: Z, r, len: r * turn }; break; } } }
    this.lines = new Grid(20); for (const t of this.trams) if (t.length > 500) for (let i = 2; i < t.pts.length; i += 2) { const q = [t.pts[i - 2], t.pts[i - 1], t.pts[i], t.pts[i + 1]]; this.lines.addSegment(...q, q); }
    // streets that share the rails: no cars there
    { for (const e of this.edges) if (e.kind > 1 && e.kind < 5 && e.len > 8) { let n = 0; for (const k of [.2, .5, .8]) { const p = e.path.at(e.len * k); n += this.railed(p.x, p.z, 3.5); } e.rail = n > 1; } }
    this.solid = new Walls(16); this.streets = new Grid(50);
    for (const b of this.buildings) if (!b.skip) for (const r of b.rings) this.addSolidRing(r);
    for (const p of this.ground.sea || []) for (const r of p) this.addSolidRing(r);
    for (const w of this.walls) for (let i = 2; i < w.pts.length; i += 2) this.addSolid(w.pts[i - 2], w.pts[i - 1], w.pts[i], w.pts[i + 1], .15);
    for (const e of this.edges) for (let i = 2; i < e.pts.length; i += 2) this.streets.addSegment(e.pts[i - 2], e.pts[i - 1], e.pts[i], e.pts[i + 1], [e, i], 0);
    this.findMainland();
  }
  addSolid(x1, z1, x2, z2, r = 0) { this.solid.addSegment(x1, z1, x2, z2, r); }
  addSolidRing(r) { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) this.addSolid(r[j], r[j + 1], r[i], r[i + 1]); }
  /** The part of the street network you can actually get around in. */
  findMainland() {
    const seen = new Int32Array(this.adj.length).fill(-1); let best = 0, bestN = 0;
    for (let s = 0, c = 0; s < seen.length; s++) if (seen[s] < 0) { let n = 0; const st = [s]; seen[s] = c; while (st.length) { const u = st.pop(); n++; for (const e of this.adj[u]) { const v = e.a === u ? e.b : e.a; if (seen[v] < 0) { seen[v] = c; st.push(v); } } } if (n > bestN) { bestN = n; best = c; } c++; }
    this.main = Uint8Array.from(seen, c => +(c === best));
  }
  /** Height of the house standing at a point, 0 in the open: read from maps of one metre squares, 128 m wide, drawn when first asked for. `roofs = null` lets go of them. */
  roof(x, z) {
    const N = 128, [x0, z0] = this.bounds, u = Math.floor(x - x0), v = Math.floor(z - z0); if (!(u >= 0 && v >= 0 && x < this.bounds[2] && z < this.bounds[3])) return 0; const bi = u >> 7, bj = v >> 7, key = bi * 4096 + bj;
    if (!this.under) { const U = this.under = new Map(); for (const b of this.buildings) { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; const r = b.rings[0]; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); d = Math.max(d, r[i]); c = Math.min(c, r[i + 1]); e = Math.max(e, r[i + 1]); } for (let i = Math.floor(a - x0) >> 7; i <= Math.floor(d - x0) >> 7; i++) for (let j = Math.floor(c - z0) >> 7; j <= Math.floor(e - z0) >> 7; j++) { const k = i * 4096 + j, l = U.get(k); l ? l.push(b) : U.set(k, [b]); } } }
    const L = this.under.get(key); if (!L) return 0; let m = (this.roofs ||= new Map()).get(key);
    if (!m) { this.roofs.set(key, m = new Uint8Array(N * N)); const X = [], ox = x0 + bi * N, oz = z0 + bj * N;
      for (const b of L) { let lo = 1e9, hi = -1e9; const r = b.rings[0]; for (let i = 1; i < r.length; i += 2) { lo = Math.min(lo, r[i]); hi = Math.max(hi, r[i]); } const v = Math.min(255, Math.max(1, b.h * 2)); for (let j = Math.max(0, Math.ceil(lo - oz - .5)); j < Math.min(N, hi - oz - .5); j++) { const y = oz + j + .5; X.length = 0; for (const q of b.rings) for (let i = 0, k = q.length - 2; i < q.length; k = i, i += 2) if (q[i + 1] > y !== q[k + 1] > y) X.push(q[i] + (y - q[i + 1]) / (q[k + 1] - q[i + 1]) * (q[k] - q[i])); X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let c = Math.max(0, Math.ceil(X[i] - ox - .5)); c < Math.min(N, X[i + 1] - ox - .5); c++) if (m[j * N + c] < v) m[j * N + c] = v; } } }
    return m[(v & 127) * N + (u & 127)] / 2;
  }
  inSea(x, z) { return this.ground.sea.some(p => insideRings(x, z, p)); }
  /** Would something r metres thick standing from (x1, z1) to (x2, z2) leave every street open? foot: half the width kept on footways; lanes: also on roads that the map draws over the tracks. */
  open(x1, z1, x2 = x1, z2 = z1, r = .2, foot = 1.6, lanes = false) {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / .8)); let ok = true;
    for (let i = 0; i <= n && ok; i++) { const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n; this.streets.near(x, z, 9, q => { const e = q[0], k = q[1]; if (ok && e.kind <= 6 && apart(x, z, e.pts[k - 2], e.pts[k - 1], e.pts[k], e.pts[k + 1]) < (e.kind < 5 && !lanes ? e.w / 2 : Math.min(e.w / 2, foot)) + r + .12) ok = false; }); }
    return ok;
  }
  /** Is there a tram line within r? */
  railed(x, z, r) { let hit = false; this.lines.near(x, z, r, q => { hit ||= apart(x, z, q[0], q[1], q[2], q[3]) < r; }); return hit; }
  /** Distance to the nearest wall, up to r. */
  clearance(x, z, r) { let d = r; this.solid.near(x, z, r, s => { d = Math.min(d, apart(x, z, s[0], s[1], s[2], s[3]) - s[4]); }); return d; }
  nearestStreet(x, z, ok = () => true, max = 400) {
    for (let r = 30; r <= max; r *= 2) {
      let bd = Infinity, be = null, bi = 0;
      this.streets.near(x, z, r, q => { const e = q[0], i = q[1]; if (!this.main[e.a] || !ok(e)) return; const d = apart(x, z, e.pts[i - 2], e.pts[i - 1], e.pts[i], e.pts[i + 1]); if (d < bd) { bd = d; be = e; bi = i; } });
      if (be && bd <= r) { const p = be.pts, c = closest(x, z, p[bi - 2], p[bi - 1], p[bi], p[bi + 1]), u = be.path.cum; c.edge = be; c.s = u[bi / 2 - 1] + c.t * (u[bi / 2] - u[bi / 2 - 1]); return c; }
    }
    return null;
  }
  /** Shortest pleasant way between two points, as a Path. Cup routes follow traffic on divided avenues. */
  route(x1, z1, x2, z2, directed = false) {
    const A = this.nearestStreet(x1, z1, e => e.kind <= 5), B = this.nearestStreet(x2, z2, e => e.kind <= 5); if (!A || !B) return null;
    const N = this.adj.length, g = new Float64Array(N).fill(Infinity), from = new Array(N), heap = [], n = this.nodes, cost = [1.25, 1.05, 1, 1, 1.15, 1, 2.5];
    const push = (f, v) => { let i = heap.length; heap.push([f, v]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    const h = v => Math.hypot(n[v * 2] - x2, n[v * 2 + 1] - z2);
    const slice = (e, s0, s1) => { const o = [], p = e.path, a = p.at(s0), b = p.at(s1); o.push(a.x, a.z); if (s0 < s1) { for (let i = 0; i < p.cum.length; i++) if (p.cum[i] > s0 && p.cum[i] < s1) o.push(p.pts[2 * i], p.pts[2 * i + 1]); } else for (let i = p.cum.length - 1; i >= 0; i--) if (p.cum[i] < s0 && p.cum[i] > s1) o.push(p.pts[2 * i], p.pts[2 * i + 1]); o.push(b.x, b.z); return o; };
    if (A.edge === B.edge && (!directed || !(A.edge.one && A.edge.kind<2) || A.s <= B.s)) return new Path(clean(slice(A.edge, A.s, B.s)));
    if (!directed || !(A.edge.one && A.edge.kind<2) || A.s < .01) {
      g[A.edge.a] = A.s;
      push(g[A.edge.a] + h(A.edge.a), A.edge.a);
    }
    g[A.edge.b] = A.edge.len - A.s; push(g[A.edge.b] + h(A.edge.b), A.edge.b);
    const done = new Uint8Array(N); let left = 2;
    while (heap.length && left) {
      const [, u] = pop(); if (done[u]) continue; done[u] = 1; if (u === B.edge.a || u === B.edge.b) left--;
      for (const e of this.adj[u]) { if (directed && e.one && e.kind<2 && e.a !== u) continue; const v = e.a === u ? e.b : e.a, c = g[u] + e.len * cost[e.kind]; if (c < g[v]) { g[v] = c; from[v] = e; push(c + h(v), v); } }
    }
    const viaA = g[B.edge.a] + B.s, viaB = directed && B.edge.one && B.edge.kind<2 && B.edge.len - B.s > .01 ? Infinity : g[B.edge.b] + B.edge.len - B.s, end = viaA < viaB ? B.edge.a : B.edge.b; if (!isFinite(Math.min(viaA, viaB))) return null;
    const legs = [slice(B.edge, end === B.edge.a ? 0 : B.edge.len, B.s)]; let u = end;
    while (from[u]) { const e = from[u], rev = e.b !== u; legs.push(slice(e, rev ? e.len : 0, rev ? 0 : e.len)); u = rev ? e.b : e.a; }
    legs.push(slice(A.edge, A.s, u === A.edge.a ? 0 : A.edge.len));
    return new Path(clean(legs.reverse().flat()));
  }
}
const clean = p => { const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) if (Math.hypot(p[i] - o.at(-2), p[i + 1] - o.at(-1)) > .05) o.push(p[i], p[i + 1]); if (o.length < 4) o.push(o[0] + .1, o[1]); return o; };

/** Repeatable randomness, so the city is the same city every time. */
export const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Buildings known from photographs: places in the list, and what sets them apart. Style -1 is a plain wall that src/civic.js dresses, -4 the Twin Center, -5 bare concrete. */
const SPECIAL = [[[7043], { style: -1, h: 12.4, color: '#e9e2d4' }], [[7035], { style: -1, h: 13.4, color: '#d9cfc0' }], [[7014, 7015], { style: -1, h: 13.8, color: '#b5503e' }], [[7029, 7030, 7033], { style: -1, h: 11.6, color: '#eae4d8' }], [[7018], { style: 2, h: 36 }], [[7150], { style: 2, h: 30, color: '#4a6660' }], [[7021, 7022, 7023, 7024, 7025, 7026, 7027, 7028, 7031, 7032], { skip: true }], [[3405, 3446], { style: -4, color: '#f3f0e8' }], [[8463, 8464, 8465, 8466, 8468, 8469, 8470, 8471, 8472], { style: -5, h: 44, color: '#bdb3a4' }]];
