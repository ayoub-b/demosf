// Closes the gaps between the mapped buildings: where a street in a built-up block has no footprint, party-wall houses are laid along it.
// node scripts/infill.mjs   (run after build_city.py; writes the "infill" list into data/city.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { City, insideRings, seeded } from '../src/city.js';
const file = new URL('../data/city.json', import.meta.url), raw = JSON.parse(readFileSync(file)); delete raw.infill;
const c = new City(raw), [X0, Z0, X1, Z1] = raw.bounds, R = 2, W = Math.ceil((X1 - X0) * R), H = Math.ceil((Z1 - Z0) * R), rnd = seeded(77);
const FREE = 0, STREET = 1, HOUSE = 2, KEEP = 3, m = new Uint8Array(W * H);
const at = (x, z) => { const i = Math.floor((x - X0) * R), j = Math.floor((z - Z0) * R); return i < 0 || j < 0 || i >= W || j >= H ? KEEP : m[j * W + i]; };
const fill = (rings, v) => { let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); e = Math.min(e, r[i + 1]); f = Math.max(f, r[i + 1]); }
  for (let j = Math.max(0, Math.floor((e - Z0) * R)); j <= Math.min(H - 1, (f - Z0) * R); j++) { const z = Z0 + (j + .5) / R, xs = []; for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if ((r[i + 1] > z) !== (r[k + 1] > z)) xs.push((r[k] - r[i]) * (z - r[i + 1]) / (r[k + 1] - r[i + 1]) + r[i]); xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.round((xs[k] - X0) * R)); i < Math.min(W, Math.round((xs[k + 1] - X0) * R)); i++) m[j * W + i] = v; } };
const disc = (x, z, r, v) => { for (let j = Math.floor((z - r - Z0) * R); j <= (z + r - Z0) * R; j++) for (let i = Math.floor((x - r - X0) * R); i <= (x + r - X0) * R; i++) if (i >= 0 && j >= 0 && i < W && j < H && Math.hypot(X0 + (i + .5) / R - x, Z0 + (j + .5) / R - z) <= r && (v !== STREET || m[j * W + i] !== HOUSE)) m[j * W + i] = v; };
const line = (p, r, v) => { const l = p.length ?? 0; for (let s = 0; s <= l; s += .5) { const q = p.at(s); disc(q.x, q.z, r, v); } };
for (const k of ['green', 'pitch', 'plaza', 'parking', 'pool', 'sea', 'dirt']) for (const p of raw.ground[k] ? c.ground[k] : []) fill(p, KEEP);
for (const t of c.trees) disc(...t, 1.2, KEEP); for (const f of c.fountains) disc(...f, 9, KEEP);
for (const t of c.trams) line(t, 3.4, KEEP); for (const t of c.rails) line(t, 7, KEEP);
// squares, monuments and quays that the map only knows by name
for (const [x, z, r] of [[-1181, -1503, 330], [168, 20, 75], [95, 385, 125], [30, 360, 95], [262, -214, 34], [749, 19, 60], [677, -900, 330], [-417, 423, 75], [-1143, 934, 60], [870, -334, 120], [640, -440, 130], [235, -200, 40], [80, -120, 110]]) disc(x, z, r, KEEP);
fill([new Float32Array([420, -640, 1000, -640, 1000, -900, 1330, -900, 1330, -400, 800, -400, 700, -560, 560, -560])], KEEP); // the docks
for (const [x, z, v] of [[118, -196, 176], [176, -199, 232], [232, -203, 282], [282, -205, 330], [330, -211, 352]]) for (let k = x; k < v; k += 2) disc(k, z - 6, 24, KEEP);
const front = e => e.kind < 6 ? e.w / 2 + (e.kind < 4 ? Math.max(e.side, 1.6) : Math.min(e.side, .9)) : 1.7;
for (const e of c.edges) line(e.path, front(e), STREET);
for (const b of c.buildings) fill([b.rings[0]], HOUSE);
// how built-up is it round here: houses / (houses + empty ground), in 120 m windows
const S = 10, w = Math.ceil(W / R / S), h = Math.ceil(H / R / S), hs = new Float32Array(w * h), fr = new Float32Array(w * h);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = Math.floor(j / R / S) * w + Math.floor(i / R / S), v = m[j * W + i]; if (v === HOUSE) hs[k]++; else if (v !== STREET) fr[k]++; }
const built = (x, z) => { const a = Math.floor((x - X0) / S), b = Math.floor((z - Z0) / S); let p = 0, q = 0; for (let j = b - 6; j <= b + 6; j++) for (let i = a - 6; i <= a + 6; i++) if (i >= 0 && j >= 0 && i < w && j < h) { p += hs[j * w + i]; q += fr[j * w + i]; } return p / (p + q + 1); };
const cells = new Map(), mid = c.buildings.map(b => { let x = 0, z = 0; const r = b.rings[0]; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return { x: x / r.length * 2, z: z / r.length * 2, b }; }); for (const q of mid) { const k = Math.floor(q.x / 60) + ',' + Math.floor(q.z / 60); cells.has(k) ? cells.get(k).push(q) : cells.set(k, [q]); }
const about = (x, z) => { const l = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) l.push(...(cells.get(Math.floor(x / 60) + i + ',' + (Math.floor(z / 60) + j)) || [])); const g = l.filter(q => q.b.style >= 0 && q.b.style < 3 || q.b.style === 5).map(q => [Math.hypot(q.x - x, q.z - z), q.b]).sort((a, b) => a[0] - b[0]).slice(0, 7); return g.length > 2 ? g : null; };
const out = [], order = c.edges.filter(e => e.len > 6).sort((a, b) => (a.kind === 6) - (b.kind === 6) || b.w - a.w);
for (const e of order) for (const side of [1, -1]) {
  const o0 = front(e) + .35, n = Math.floor(e.len), D = new Float32Array(n + 1), P = [];
  for (let s = 0; s <= n; s++) { const p = e.path.at(s), nx = -p.dz * side, nz = p.dx * side; let d = 0; while (d < 15 && at(p.x + nx * (o0 + d), p.z + nz * (o0 + d)) === FREE) d += .5; const hit = at(p.x + nx * (o0 + d), p.z + nz * (o0 + d)); D[s] = d >= 15 ? 15 : d; P.push({ x: p.x + nx * o0, z: p.z + nz * o0, nx, nz, hit }); }
  for (let s = 0; s < n;) {
    if (D[s] < 4.5) { s++; continue; } let t = s; while (t < n && D[t + 1] >= 4.5 && P[t].nx * P[t + 1].nx + P[t].nz * P[t + 1].nz > .985) t++;
    const L = t - s, Q = P[(s + t) >> 1]; if (L < 4 || Q.x < -1750 || Q.x > 1750 || Q.z < -1750 || Q.z > 1600) { s = t + 1; continue; }
    const M = P[(s + t) >> 1], near = about(M.x, M.z); if (!near || built(M.x, M.z) < (e.kind === 6 ? .42 : .24)) { s = t + 1; continue; }
    const vote = {}; for (const [, b] of near) vote[b.style] = (vote[b.style] || 0) + 1; const style = +Object.entries(vote).sort((a, b) => b[1] - a[1])[0][0]; if (e.kind === 6 && style) { s = t + 1; continue; }
    const size = style === 0 ? 7 : 13, k = Math.max(1, Math.round(L / size)), hh = near.map(q => q[1].h).sort((a, b) => a - b)[near.length >> 1];
    for (let i = 0; i < k; i++) { const a = s + Math.round(L * i / k), b = s + Math.round(L * (i + 1) / k); let d = 15; for (let q = a; q <= b; q++) d = Math.min(d, D[q]); if (b - a < 4) continue; const A = P[a], B = P[b], behind = P[(a + b) >> 1].hit === HOUSE; if (style && b - a < 6) continue; if (style && behind && d < 9) continue; // a big building set back from the street keeps its forecourt
       if (d >= 15) d = style === 0 ? 8 + Math.floor(rnd() * 4) : 11 + Math.floor(rnd() * 3); else if (behind) d += .4;
      const e1 = i ? 0 : at(A.x - (B.x - A.x) / (b - a) * 1.2, A.z - (B.z - A.z) / (b - a) * 1.2) === HOUSE ? .9 : 0, e2 = i < k - 1 ? 0 : at(B.x + (B.x - A.x) / (b - a) * 1.2, B.z + (B.z - A.z) / (b - a) * 1.2) === HOUSE ? .9 : 0, ux = (B.x - A.x) / (b - a), uz = (B.z - A.z) / (b - a);
      const q = [A.x - ux * e1, A.z - uz * e1, B.x + ux * e2, B.z + uz * e2, B.x + ux * e2 + B.nx * d, B.z + uz * e2 + B.nz * d, A.x - ux * e1 + A.nx * d, A.z - uz * e1 + A.nz * d];
      let bad = 0; for (let u = 0; u <= 1; u += .1) for (const v of [.05, .5]) { const x = q[0] + (q[2] - q[0]) * u, z = q[1] + (q[3] - q[1]) * u, x2 = q[6] + (q[4] - q[6]) * u, z2 = q[7] + (q[5] - q[7]) * u, f = at(x + (x2 - x) * v, z + (z2 - z) * v); bad += f === STREET || f === KEEP; } if (bad > 1) continue;
      const fl = style === 0 ? 0 : Math.floor(rnd() * 3) - 1, ht = Math.max(style === 0 ? 5.4 : 7.6, Math.min(24, hh) + fl * 3.2 + rnd() * .5), r = new Float32Array(q); fill([r], HOUSE); out.push([ht, style, Math.floor(rnd() * 256), r]); }
    s = t + 1;
  }
}
// shops wherever a main street passes, some in the lanes of the medina; pavilions in the park
const shops = (sd, p) => { let k = sd; if (rnd() < p) while ((k / 256 * 7) % 1 <= .38) k = (k + 1) % 256; return k; }, main = e => e.kind <= 3 && e.kind >= 0, lane = e => e.kind <= 5;
for (const o of out) { const r = o[3], x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2; if (o[1] === 1 || o[1] === 2) { if (c.nearestStreet(x, z, main, 30)?.d < 14) o[2] = shops(o[2], .94); } }
const park = c.ground.green.filter(p => { let a = 0; const q = p[0]; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) a += q[j] * q[i + 1] - q[i] * q[j + 1]; return Math.abs(a) > 60000; });
mid.forEach((q, i) => { const b = raw.buildings[i]; if ((b[1] === 1 || b[1] === 2) && Math.abs(q.x) < 1900 && Math.abs(q.z) < 1900) { const s = c.nearestStreet(q.x, q.z, main, 60); if (s && s.d < 34) b[2] = shops(b[2], .9); } if (park.some(p => insideRings(q.x, q.z, p))) { b[0] = Math.min(b[0], 44); b[1] = 5; } });
raw.infill = out.map(([ht, st, sd, r]) => { const o = []; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { const a = Math.round(r[i] * 10), b = Math.round(r[i + 1] * 10); o.push(a - x, b - z); x = a; z = b; } return [Math.round(ht * 10), st, sd, [o]]; });
writeFileSync(process.argv[2] || file, JSON.stringify(raw)); console.log(out.length, 'houses added', (JSON.stringify(raw.infill).length / 1024 | 0) + ' KB', [0, 1, 2, 5].map(s => s + ':' + out.filter(o => o[1] === s).length).join(' '));
