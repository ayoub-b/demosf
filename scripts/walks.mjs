// Works out where people may walk and stand: paints the ground as the game does into half-metre squares, lays a line along every
// pavement, joins the lines round the corners, and puts zebra crossings where the big streets are crossed.
// usage: node scripts/walks.mjs data/<city>.json data/walks.json
import { readFileSync, writeFileSync } from 'node:fs';
import { City, closest } from '../src/city.js';
const c = new City(JSON.parse(readFileSync(process.argv[2]))), [bx, bz, cx, cz] = c.bounds, Q = .5, W = Math.ceil((cx - bx) / Q), H = Math.ceil((cz - bz) / Q), G = new Uint8Array(W * H);
const OPEN = 0, PAVED = 1, LANE = 2, ROAD = 3, RAIL = 4, WALL = 5, GREEN = 6, road = e => e.kind <= 4 && e.w >= 4.6, lane = e => e.kind <= 4 && e.w < 4.6;
const at = (x, z) => { const i = Math.floor((x - bx) / Q), j = Math.floor((z - bz) / Q); return i < 0 || j < 0 || i >= W || j >= H ? WALL : G[j * W + i]; };
function poly(rings, v) { let lo = 1e9, hi = -1e9; for (let i = 1; i < rings[0].length; i += 2) { lo = Math.min(lo, rings[0][i]); hi = Math.max(hi, rings[0][i]); } for (let j = Math.max(0, Math.floor((lo - bz) / Q)); j < Math.min(H, (hi - bz) / Q); j++) { const y = bz + (j + .5) * Q, X = []; for (const q of rings) for (let i = 0, k = q.length - 2; i < q.length; k = i, i += 2) if (q[i + 1] > y !== q[k + 1] > y) X.push(q[i] + (y - q[i + 1]) / (q[k + 1] - q[i + 1]) * (q[k] - q[i])); X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let k = Math.max(0, Math.ceil((X[i] - bx) / Q - .5)); k < Math.min(W, (X[i + 1] - bx) / Q - .5); k++) G[j * W + k] = v; } }
function band(p, r, v) { for (let n = 2; n < p.length; n += 2) { const [a, b, d, e] = [p[n - 2], p[n - 1], p[n], p[n + 1]]; for (let j = Math.max(0, Math.floor((Math.min(b, e) - r - bz) / Q)); j <= Math.min(H - 1, (Math.max(b, e) + r - bz) / Q); j++) for (let i = Math.max(0, Math.floor((Math.min(a, d) - r - bx) / Q)); i <= Math.min(W - 1, (Math.max(a, d) + r - bx) / Q); i++) if (closest(bx + (i + .5) * Q, bz + (j + .5) * Q, a, b, d, e).d <= r) G[j * W + i] = v; } }
const disc = (x, z, r, v) => band([x, z, x + .01, z], r, v);
for (const [k, v] of [['dirt', GREEN], ['plaza', PAVED], ['green', GREEN], ['pitch', GREEN], ['parking', ROAD], ['pool', WALL], ['sea', WALL]]) for (const p of c.ground[k] || []) poly(p, v);
const n = c.adj.length, rad = new Float32Array(n), sid = new Float32Array(n), kin = new Uint8Array(n).fill(9);
for (const e of c.edges) { if (e.side > .3) band(e.pts, e.w / 2 + e.side, PAVED); for (const u of [e.a, e.b]) { rad[u] = Math.max(rad[u], e.w / 2); sid[u] = Math.max(sid[u], e.w / 2 + e.side); kin[u] = Math.min(kin[u], e.kind > 4 ? e.kind : e.w < 4.6 ? 4 : 0); } }
for (const b of c.buildings) { const p = b.rings[0]; band([...p, p[0], p[1]], 2.4, PAVED); }
for (let u = 0; u < n; u++) if (sid[u] > rad[u] + .3 && kin[u] < 5) disc(c.nodes[u * 2], c.nodes[u * 2 + 1], sid[u], PAVED);
for (const [ok, v] of [[e => e.kind > 4, PAVED], [lane, LANE], [road, ROAD]]) { for (const e of c.edges) if (ok(e)) band(e.pts, e.w / 2, v); const [lo, hi] = v === PAVED ? [5, 6] : v === LANE ? [4, 4] : [0, 0]; for (let u = 0; u < n; u++) if (kin[u] >= lo && kin[u] <= hi) disc(c.nodes[u * 2], c.nodes[u * 2 + 1], rad[u], v); }
for (const t of [...c.trams, ...c.rails]) band(t.pts, 2.1, RAIL);
for (const b of c.buildings) if (!b.skip) { band([...b.rings[0], b.rings[0][0], b.rings[0][1]], .45, WALL); poly(b.rings, WALL); }
for (const w of c.walls) band(w.pts, .5, WALL); for (const [x, z] of c.trees) disc(x, z, .55, WALL);

const free = (x, z, r = .45, lanes = true) => { for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const v = at(x + a, z + b); if (v === ROAD || v === RAIL || v === WALL || !lanes && v === LANE) return false; } return true; };
const clear = (x, z, X, Z, lanes = true) => { const n = Math.ceil(Math.hypot(X - x, Z - z) / .4); for (let i = 1; i < n; i++) if (!free(x + (X - x) * i / n, z + (Z - z) * i / n, .3, lanes)) return false; return true; };
// a line along each side of each street, in pieces where something is in the way
const gaps = [], runs = [], near = new Map(), key = (x, z) => Math.floor(x / 8) * 65536 + Math.floor(z / 8), around = (x, z, r) => { const o = []; for (let i = Math.floor((x - r) / 8); i <= (x + r) / 8; i++) for (let j = Math.floor((z - r) / 8); j <= (z + r) / 8; j++) for (const q of near.get(i * 65536 + j) || []) { const d = Math.hypot(q.x - x, q.z - z); if (d <= r) o.push([d, q]); } return o.sort((a, b) => a[0] - b[0]); };
for (const e of c.edges) {
  if (e.kind > 6 || e.len < 1.5) continue; const paved = e.kind <= 4 && e.side > .6, tries = paved ? [e.w / 2 + Math.min(e.side * .55, 1.6), e.w / 2 + .6, e.w / 2 + Math.max(.6, e.side - .5)] : road(e) ? [e.w / 2 + .7] : [0]; const parts = [];
  for (const k of tries[0] ? [-1, 1] : [1]) { let run = null; let was = runs.length; const N = Math.max(1, Math.round(e.len)); for (let i = 0; i <= N; i++) { const p = e.path.at(e.len * i / N); let hit = null; for (const o of tries) { const x = p.x - p.dz * o * k, z = p.z + p.dx * o * k; if (free(x, z)) { hit = { x, z, o, e, k, s: e.len * i / N }; break; } } if (hit && run && clear(run.at(-1).x, run.at(-1).z, hit.x, hit.z)) run.push(hit); else if (hit) runs.push(run = [hit]); else run = null; } if (e.kind > 4) for (let i = was + 1; i < runs.length; i++) parts.push([runs[i - 1], runs[i]]); }
  gaps.push(...parts);
}
for (let i = runs.length - 1; i >= 0; i--) if (runs[i].length < 3) runs.splice(i, 1);
runs.forEach((r, id) => r.forEach((q, i) => { q.r = id; q.i = i; const k = key(q.x, q.z); near.has(k) ? near.get(k).push(q) : near.set(k, [q]); }));
// round the corners
const links = [], join = (a, b, t) => { a.keep = b.keep = true; links.push([a, b, t]); };
const tied = new Set(), tie = (a, b) => { const k = a.r < b.r ? a.r * 65536 + b.r + '' + (a.i ? 1 : 0) : b.r * 65536 + a.r + '' + (b.i ? 1 : 0); if (tied.has(k)) return false; tied.add(k); return true; };
for (const ends of [true, false]) for (const r of runs) for (const a of [r[0], r.at(-1)]) {
  const in_ = a === r[0] ? r[Math.min(3, r.length - 1)] : r.at(-Math.min(4, r.length)); a.ways ||= [Math.atan2(in_.z - a.z, in_.x - a.x)];
  for (const [d, q] of around(a.x, a.z, ends ? 12 : 9)) {
    if (a.ways.length > (ends ? 2 : 1)) break; const tip = q.i === 0 || q.i === runs[q.r].length - 1; if (tip !== ends || q.r === a.r && Math.abs(q.i - a.i) < 12) continue; const w = Math.atan2(q.z - a.z, q.x - a.x);
    if (d > .7 && a.ways.some(t => Math.abs(Math.atan2(Math.sin(w - t), Math.cos(w - t))) < .9) || !clear(a.x, a.z, q.x, q.z)) continue; if (tie(a, q)) join(a, q, 0); a.ways.push(d > .7 ? w : a.ways[0] + Math.PI); if (tip) (q.ways ||= [w + Math.PI]).push(d > .7 ? w + Math.PI : a.ways[0]);
  }
}
// zebra crossings
const zebra = [], all = [];
for (const [a, b] of gaps) { const p = a.at(-1), q = b[0]; if (a.length < 3 || b.length < 3) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); let ok = d < 26; for (let t = 0; t < d && ok; t += .4) ok = at(p.x + (q.x - p.x) * t / d, p.z + (q.z - p.z) * t / d) !== WALL; if (ok) { join(p, q, 1); all.push([(p.x + q.x) / 2, (p.z + q.z) / 2]); } }
function crossing(e, s, gap, paint = true) {
  const p = e.path.at(s); if (all.some(z => Math.hypot(z[0] - p.x, z[1] - p.z) < gap)) return false; let best = null;
  for (const [, q] of around(p.x - p.dz * -(e.w / 2 + 1.2), p.z + p.dx * -(e.w / 2 + 1.2), 2.6)) { let r = 0, hit = null, last = -1, first = -1; for (let t = .3; t < 34; t += .3) { const x = q.x - p.dz * t, z = q.z + p.dx * t, v = at(x, z); if (v === WALL) break; if (v === ROAD || v === LANE) { r += .3; last = t; if (first < 0) first = t; } else if (v !== RAIL && last > 0 && t - last > .9 && free(x, z)) { const m = around(x, z, 2).find(([, m]) => m.r !== q.r && clear(x, z, m.x, m.z)); if (m) { hit = m[1]; break; } } } if (hit && r > 2 && r < 24) { best = [q, hit, first, last]; break; } }
  if (!best) return false; const [q, h, a, b] = best; join(q, h, 1); const seg = [q.x - p.dz * a, q.z + p.dx * a, q.x - p.dz * b, q.z + p.dx * b]; all.push([p.x, p.z]); if (paint) zebra.push(seg); return true;
}
for (const [x, z] of c.crossings) { const s = c.nearestStreet(x, z, e => e.kind <= 3 && road(e), 30); if (s && s.d < 8) crossing(s.edge, s.s, 9); }
const osm = zebra.length; for (const e of c.edges) { if (e.kind > 3 || !road(e) || !(e.side > .6) || e.len < 14) continue; const small = e.kind === 3 && e.w < 7, big = [e.a, e.b].map(u => c.adj[u].filter(q => q.kind <= 3).length > 2); const f = (u, s) => rad[u] + s; if (big[0]) crossing(e, Math.min(e.len * .45, f(e.a, 3.2)), small ? 9 : 20, !small); if (big[1]) crossing(e, Math.max(e.len * .55, e.len - f(e.b, 3.2)), small ? 9 : 20, !small); }

// points: only where a line bends, joins or crosses
const pts = [], out = [], id = q => q.id ??= pts.push(q) - 1;
for (const r of runs) { r[0].keep = r.at(-1).keep = true; let a = 0; for (let i = 1; i < r.length; i++) { let far = false; for (let j = a + 1; j < i && !far; j++) far = closest(r[j].x, r[j].z, r[a].x, r[a].z, r[i].x, r[i].z).d > .3; if (far || i - a > 60) { r[i - 1].keep = true; a = i - 1; } if (r[i].keep) a = i; } const l = r.filter(q => q.keep); for (let i = 1; i < l.length; i++) out.push([id(l[i - 1]), id(l[i]), 0]); }
for (const [a, b, t] of links) out.push([id(a), id(b), t]);
// small islands nobody could leave are left out
const adj = pts.map(() => []); out.forEach(([a, b, t]) => { adj[a].push(b); adj[b].push(a); }); const isle = new Int32Array(pts.length).fill(-1), size = []; for (let s = 0; s < pts.length; s++) if (isle[s] < 0) { const st = [s]; let L = 0; isle[s] = size.length; while (st.length) { const u = st.pop(); for (const v of adj[u]) { L += Math.hypot(pts[u].x - pts[v].x, pts[u].z - pts[v].z) / 2; if (isle[v] < 0) { isle[v] = size.length; st.push(v); } } } size.push(L); }
const use = out.filter(([a, b]) => size[isle[a]] > 60 && a !== b), num = new Map(), P = []; for (const l of use) for (const q of l.slice(0, 2)) if (!num.has(q)) { num.set(q, P.length); P.push(pts[q]); }

// where people stop to talk: on pavements and squares, never on a crossing's landing or in the way of the cars
let sd = 41; const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, spots = [], taken = new Map();
const spot = (x, z, lanes) => { for (let a = 0; a < 6.28; a += .52) for (const r of [.5, 1]) { const v = at(x + Math.cos(a) * r, z + Math.sin(a) * r); if (v === ROAD || v === RAIL || v === WALL || v === LANE && !lanes) return; } if (zebra.some(q => Math.min(Math.hypot(q[0] - x, q[1] - z), Math.hypot(q[2] - x, q[3] - z)) < 3)) return; const k = Math.round(x / 2.4) * 8192 + Math.round(z / 2.4); if (taken.has(k)) return; taken.set(k, 1); spots.push([x, z]); };
const core = c.edges.filter(e => Math.hypot(e.pts[0] - 300, e.pts[1] + 100) < 950); for (let i = 0; i < 26000 && spots.length < 5600; i++) { const l = i % 3 ? core : c.edges, e = l[Math.floor(rnd() * l.length)]; if (e.kind > 6 || e.len < 12) continue; const p = e.path.at(e.len * (.1 + rnd() * .8)), k = rnd() < .5 ? 1 : -1, o = (e.kind <= 4 && e.side > .6 ? e.w / 2 + 1.05 + rnd() * Math.max(0, Math.min(e.side - 1.4, 2.4)) : e.w * .36) * k; spot(p.x - p.dz * o, p.z + p.dx * o, lane(e) && !(e.side > .6)); }
const talk = spots.length; for (const [x, z, R, n] of [[736, -26, 26, 16], [735, -50, 40, 34], [168, 30, 34, 16], [95, 385, 34, 14], [-1110, -1290, 90, 26], [235, -200, 24, 10], [640, -440, 26, 9]]) for (let i = 0, m = spots.length; i < n * 12 && spots.length - m < n; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * R; spot(x + Math.cos(a) * d, z + Math.sin(a) * d); }

const delta = l => { let x = 0, z = 0; const o = []; for (const q of l) { const X = Math.round((q.x ?? q[0]) * 10), Z = Math.round((q.z ?? q[1]) * 10); o.push(X - x, Z - z); x = X; z = Z; } return o; }; let last = 0; const L = []; for (const [a, b, t] of use) { const A = num.get(a), B = num.get(b); L.push(A - last, (B - A) * 2 + t); last = A; }
writeFileSync(process.argv[3], JSON.stringify({ about: 'Made by scripts/walks.mjs', points: delta(P), links: L, zebra: zebra.map(z => z.map(v => Math.round(v * 10))), spots: delta(spots) }) + '\n');
let len = 0, ends = 0; const deg = new Int32Array(P.length); for (const [a, b, t] of use) { deg[num.get(a)]++; deg[num.get(b)]++; len += Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z); } for (const d of deg) ends += d === 1;
console.log(runs.length, 'pavement pieces,', P.length, 'points,', use.length, 'links,', (len / 1000).toFixed(1), 'km,', ends, 'dead ends,', osm, '+', zebra.length - osm, 'zebras,', all.length, 'crossings,', talk, '+', spots.length - talk, 'standing places, biggest islands', size.sort((a, b) => b - a).slice(0, 5).map(v => (v / 1000).toFixed(1)).join(' '));
