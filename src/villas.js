// The villas of Anfa, the CIL and the other garden quarters, after photographs of houses there: white blocks set off against each other,
// long windows under roller shutters, slabs that reach out over them, arches and grilles, bands and curves of the thirties, roofs of red or green tiles.
import { VILLA } from './mood.js';

/** Which of five kinds a villa is. The shader works this out from the seed in the same way. */
export const KIND = seed => { const k = (Math.floor(seed * 256 + .5) / 256 * 37.3) % 1; return k < .40 ? 0 : k < .56 ? 1 : k < .68 ? 2 : k < .87 ? 3 : 4; }; // 0 modern of the fifties, 1 Moorish, 2 streamlined, 3 tiled roof, 4 of today
const TONES = [['#fbfaf6', '#f6f2e8', '#f3ead8', '#ffffff', '#f1e6cf', '#f7f4ee'], ['#fdfcf9', '#fbf9f4', '#f8f1e2', '#ffffff'], ['#fbf6ea', '#f6ecd6', '#ffffff', '#f3e9d9'], ['#f3dcae', '#f7ead0', '#efd2a4', '#fbf3e4', '#f0d6bd', '#f6e6c8'], ['#ffffff', '#f4f2ee', '#eceae5', '#f8f6f2']], ACCENT = ['#bd8068', '#c9a06a', '#b3afa6', '#cdb893', '#a8705a', '#dccfb4'];
const TILE = ['#96604a', '#a26a4e', '#8a5a4a'], GREEN = ['#3c6e57', '#34665f'];
export const tone = seed => { const l = TONES[KIND(seed)]; return l[Math.floor(seed * 97) % l.length]; };
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
/** The outline as points, the right way round, without corners that are none. */
function outline(q) { let r = []; for (let i = 0; i < q.length; i += 2) r.push([q[i], q[i + 1]]); if (area(r) < 0) r.reverse(); for (let i = 0; i < r.length && r.length > 4;) { const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .5 || Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l < .12) r.splice(i, 1); else i++; } return r; }
/** The outline moved outwards, every wall by its own measure (d: number, or one for the wall that starts at each corner). */
export function grow(r, d) { const n = r.length, D = i => typeof d === 'number' ? d : d[i], N = r.map((a, i) => { const b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); return r.map((v, i) => { const h = (i + n - 1) % n, a = N[h], b = N[i], c = a[0] * b[0] + a[1] * b[1], p = D(h), q = D(i), k = 1 - c * c; if (k < .12) { const m = (p + q) / 2; return [v[0] + b[0] * m, v[1] + b[1] * m]; } return [v[0] + (a[0] * (p - q * c) + b[0] * (q - p * c)) / k, v[1] + (a[1] * (p - q * c) + b[1] * (q - p * c)) / k]; }); }
/** What lies on one side of a line. */
function clip(r, x, z, nx, nz) { const o = [], s = p => (p[0] - x) * nx + (p[1] - z) * nz; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], p = s(a), q = s(b); if (p >= 0) o.push(a); if (p >= 0 !== q >= 0) { const k = p / (p - q); o.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } } return o; }
const convex = r => r.every((a, i) => { const b = r[(i + 1) % r.length], c = r[(i + 2) % r.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -.02; });

/** The volumes of a villa, worked out once from its outline. free(x, z): how high the neighbour stands there. */
export function plan(b, free) {
  const s = Math.floor(b.seed * 256 + .5) / 256, f = k => (s * k) % 1, kind = KIND(b.seed), r = outline(b.rings[0]), n = r.length, A = area(r); let L = 0, at = 0; const own = [];
  for (let i = 0; i < n; i++) { const a = r[i], c = r[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > L) { L = l; at = i; } const nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l; let shut = false; for (const k of [.2, .5, .8]) shut ||= free(a[0] + (c[0] - a[0]) * k + nx * .9, a[1] + (c[1] - a[1]) * k + nz * .9) > 0; own.push(!shut); }
  const a = r[at], c = r[(at + 1) % n], ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L; let lo = 1e9, hi = -1e9; for (const p of r) { const t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uz; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const lone = own.every(Boolean), H = A < 45 ? 3.3 : 6.4 + (A > 260 && f(3) > .75 ? 3.2 : 0), parts = [], tiled = (kind === 3 || kind === 1 && f(13) > .62) && convex(r) && n < 7; let cut = null;
  if (A > 90 && hi - lo > 10.5 && f(19) < .8) { const k = .52 + f(29) * .2, flip = f(7) > .5, t = lo + (hi - lo) * (flip ? 1 - k : k), x = a[0] + ux * t, z = a[1] + uz * t, d = flip ? 1 : -1; const main = clip(r, x, z, ux * d, uz * d), wing = clip(r, x, z, -ux * d, -uz * d); if (area(main) > 40 && area(wing) > 22 && main.length > 3 && wing.length > 3) { cut = [x, z, ux, uz]; parts.push({ r: main, H }, { r: wing, H: 3.3 + (f(5) > .72 ? 3.2 : 0), wing: true }); } }
  if (!parts.length) parts.push({ r, H }); return { s, f, kind, parts, cut, lone, tiled, A };
}
/** Draws one villa. T: the tools of buildings.js. fine: only what is made out from nearby. */
export function villa(b, t, T, fine) {
  const p = b.plan ||= plan(b, T.free), { s, f, kind, cut } = p, base = T.colour(tone(b.seed)), accent = T.colour(ACCENT[Math.floor(f(11) * 6)]), roofC = T.colour('#d9d3c6');
  const inner = (a, c) => cut && [a, c].every(q => Math.abs((q[0] - cut[0]) * cut[2] + (q[1] - cut[1]) * cut[3]) < .06), flat = r => { const o = new Float32Array(r.length * 2); r.forEach((q, i) => { o[i * 2] = q[0]; o[i * 2 + 1] = q[1]; }); return o; };
  p.parts.forEach((part, pi) => {
    const { r, H } = part, n = r.length, c = part.wing && f(17) > .55 ? accent : base, walls = r.map((a, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || .01, nx = (q[1] - a[1]) / l, nz = -(q[0] - a[0]) / l, m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2], hid = inner(a, q); return { a, q, l, nx, nz, m, hid, open: !hid && !T.free(m[0] + nx * 1.1, m[1] + nz * 1.1) }; });
    const two = H > 5, jut = !part.wing && two && (kind === 0 && f(41) > .3 || kind === 4 && f(41) > .2) ? .75 : 0, up = jut ? grow(r, walls.map(w => w.open ? jut : 0)) : r, tiled = p.tiled && convex(r) && !(part.wing && f(43) > .5), par = tiled ? 0 : part.wing || kind === 4 ? .95 : .55, slab = !tiled && !part.wing && (kind === 0 || kind === 2) && f(53) > .25 ? kind === 0 ? 1.0 : .55 : 0;
    if (!fine) {
      const ring = (R, y0, y1, top, col) => R.forEach((a, i) => { const q = R[(i + 1) % n], w = walls[i], l = Math.hypot(q[0] - a[0], q[1] - a[1]); T.wall(t, a[0], a[1], q[0], q[1], y0, y1, top, b.seed, w.open && l > 1.9 ? 5 : 8, col); });
      if (jut) { ring(r, 0, 3.2, H, kind === 0 && f(59) > .5 ? accent : c); ring(up, 3.2, H + par, H, c); T.lid(t, up, 3.2, c, b.seed, -1); } else ring(r, 0, H + par, H, c);
      T.roof(t, [flat(up)], tiled ? H - .02 : H, roofC, b.seed);
      if (slab) { const R = grow(up, walls.map(w => w.open ? slab : 0)), y = H + .28; T.lid(t, R, y, base, b.seed, -1); T.lid(t, R, y + .26, base, b.seed, 1); R.forEach((a, i) => { const q = R[(i + 1) % n]; T.wall(t, a[0], a[1], q[0], q[1], y, y + .26, y, b.seed, 8, base); }); }
      if (tiled) { // a hipped roof: eaves out, and up to the ridge
        const E = grow(up, walls.map(w => w.open ? .6 : .05)), y = H - .05, tc = T.colour(kind === 1 ? GREEN[f(67) > .5 ? 1 : 0] : TILE[Math.floor(f(67) * 3)]); let half = 1e9; const N = walls; for (const w of N) { let d = 0; for (const q of up) d = Math.max(d, -((q[0] - w.a[0]) * w.nx + (q[1] - w.a[1]) * w.nz)); half = Math.min(half, d / 2); } half = Math.min(half * .96, 5.2); const I = grow(up, -half), rise = half * .46 + .25;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.slope(t, E[i], E[j], I[j], I[i], y, y + rise, tc, b.seed); } T.lid(t, I, y + rise, tc, b.seed, 1); T.lid(t, E, y - .02, base, b.seed, -1); }
      let cx = 0, cz = 0; for (const q of r) { cx += q[0] / n; cz += q[1] / n; } const box = (x, z, w, d, y0, y1) => { const u = walls[0], dx = (u.q[0] - u.a[0]) / u.l, dz = (u.q[1] - u.a[1]) / u.l, P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([e, g]) => [x + dx * e - dz * g, z + dz * e + dx * g]); if (area(P) < 0) P.reverse(); P.forEach((a, i) => { const q = P[(i + 1) % 4]; T.wall(t, a[0], a[1], q[0], q[1], y0, y1, y1, b.seed, 8, base); }); T.lid(t, P, y1, base, b.seed, 1); };
      if (!tiled && !part.wing && p.A > 110 && f(61) > .45) box(cx, cz, 1.6, 1.3, H, H + (kind === 1 ? 3.1 : 2.3)); if (f(71) > .5 && !part.wing) { const w = walls.find(w => w.open) || walls[0]; box(cx + (w.m[0] - cx) * .62, cz + (w.m[1] - cz) * .62, .42, .28, H - .5, H + (tiled ? 2.5 : 1.7)); }
      return; }
    // the mouldings: string courses, canopies over the doors, balconies, blades that keep the sun out, pergolas
    const box = (a, q, o0, o1, y0, y1, col, thin) => { const l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, ux = (q[0] - a[0]) / l, uz = (q[1] - a[1]) / l, nx = uz, nz = -ux, P = (e, o) => [e[0] + nx * o, e[1] + nz * o], A0 = P(a, o0), B0 = P(q, o0), A1 = P(a, o1), B1 = P(q, o1), F = (p4, n3) => T.flat(p4, n3, col, b.seed);
      F([A1[0], y0, A1[1], B1[0], y0, B1[1], B1[0], y1, B1[1], A1[0], y1, A1[1]], [nx, 0, nz]); if (thin) return; F([A1[0], y1, A1[1], B1[0], y1, B1[1], B0[0], y1, B0[1], A0[0], y1, A0[1]], [0, 1, 0]); F([A0[0], y0, A0[1], B0[0], y0, B0[1], B1[0], y0, B1[1], A1[0], y0, A1[1]], [0, -1, 0]); F([A0[0], y0, A0[1], A1[0], y0, A1[1], A1[0], y1, A1[1], A0[0], y1, A0[1]], [-ux, 0, -uz]); F([B1[0], y0, B1[1], B0[0], y0, B0[1], B0[0], y1, B0[1], B1[0], y1, B1[1]], [ux, 0, uz]); };
    const dark = T.colour(f(73) > .5 ? '#33383b' : '#e9e6de'), wood = T.colour(['#7a4d2b', '#5d3a22', '#8d5f36'][Math.floor(f(79) * 3)]); let best = null; for (const w of walls) if (w.open && w.l > 3.4 && (!best || w.l > best.l)) best = w;
    r.forEach((_, i) => { const w = walls[i]; if (!w.open || w.l < 1.2) return; const a = up[i], q = up[(i + 1) % n];
      if (!tiled) { box(a, q, 0, .10, H + par - .02, H + par + .10, base); if (kind === 1 || kind === 2) box(a, q, 0, .16, H - .10, H + .06, base); }
      if (kind === 2) for (const y of [2.86, 3.02]) box(a, q, 0, .07, y, y + .07, base);
      if (w.l < 2.6) return; const dx = (q[0] - a[0]) / Math.hypot(q[0] - a[0], q[1] - a[1]), dz = (q[1] - a[1]) / Math.hypot(q[0] - a[0], q[1] - a[1]), at = u => [a[0] + dx * u, a[1] + dz * u], l = Math.hypot(q[0] - a[0], q[1] - a[1]);
      if ((kind === 0 || kind === 2) && two) { const y = 3.2 + 2.32; box(at(.35), at(l - .35), 0, kind === 0 ? .42 : .34, y + .10, y + .20, base); } // the brow over the long windows
      if (kind === 0 && !jut && f(83) > .55 && w !== best && l > 4) { const u0 = l * .5 - 1.3; for (let k = 0; k < 8; k++) box(at(u0 + k * .36), at(u0 + k * .36 + .06), 0, .55, two ? 3.35 : .4, H - .25, base); } // blades against the sun
      if (kind === 4 && l > 6 && f(89) > .4) for (let k = 0; k < 11; k++) box(at(.5 + k * .2), at(.5 + k * .2 + .09), 0, .08, .15, H - .1, wood, true);
      if (w === best) {
        if (two && !part.wing) { // the balcony, before the long front
          const half = Math.min(l * .5 - .3, kind === 4 ? 4 : 1.7 + f(97) * 1.9), m = l * (.35 + .3 * f(101)), e0 = Math.max(.25, m - half), e1 = Math.min(l - .25, m + half), o = 1.15 + f(103) * .35, y = 3.16, A = at(e0), B = at(e1); box(A, B, 0, o, y - .16, y, base); const P = (e, d) => [e[0] + w.nx * d, e[1] + w.nz * d];
          if (kind === 0 && f(107) > .45 || kind === 3 && f(107) > .7) { box(P(A, 0), P(B, 0), o - .10, o, y, y + .92, base); for (const e of [e0, e1 - .1]) box(at(e), at(e + .1), 0, o, y, y + .92, base); }
          else if (kind === 4) { box(A, B, o - .04, o - .02, y + .05, y + .98, T.colour('#a9bcbd')); box(A, B, o - .05, o - .01, y + .98, y + 1.02, dark); }
          else { const bar = (y0, d = .035) => { box(A, B, o - d - .02, o - .02, y0, y0 + d, dark); for (const e of [e0, e1 - d]) box(at(e), at(e + d), 0, o, y0, y0 + d, dark); }; bar(y + .94, .05); if (kind === 2) for (const g of [.24, .48, .72]) bar(y + g, .045); else { bar(y + .12); for (let u = e0; u < e1; u += .14) box(at(u), at(u + .018), o - .045, o - .025, y + .12, y + .95, dark, true); } }
          if (o > 1.3) for (const e of [e0 + .1, e1 - .4]) box(at(e), at(e + .28), o - .36, o - .08, 0, y - .16, base); }
        const u = Math.min(l - 2.2, Math.max(.2, l * f(109))), y = 2.52; if (kind === 1 || kind === 3) { const tc = T.colour(kind === 1 ? GREEN[0] : TILE[1]); T.slope(t, P0(at(u), w, 1.0), P0(at(u + 2), w, 1.0), P0(at(u + 2), w, 0), P0(at(u), w, 0), y, y + .5, tc, b.seed, true); box(at(u), at(u + 2), 0, 1.0, y - .10, y - .01, wood); for (const e of [u + .1, u + 1.8]) box(at(e), at(e + .1), 0, .8, y - .5, y - .1, wood); } else box(at(u), at(u + 2.1), 0, 1.25, y, y + .16, base); }
    });
    if (part.wing && H < 4 && f(113) > .35) { // a pergola on the terrace of the wing
      const w = walls.reduce((m, q) => q.l > m.l ? q : m, walls[0]), dx = (w.q[0] - w.a[0]) / w.l, dz = (w.q[1] - w.a[1]) / w.l, L = Math.min(w.l - 1, 5.5), y = H + 2.35, at = (u, o) => [w.a[0] + dx * (.5 + u) - w.nx * (.5 + o), w.a[1] + dz * (.5 + u) - w.nz * (.5 + o)], col = kind === 1 || kind === 3 ? wood : base; let dep = 0; for (const q of r) dep = Math.max(dep, -((q[0] - w.a[0]) * w.nx + (q[1] - w.a[1]) * w.nz)); const D = Math.min(3, dep - 1); if (D > 1.4) { for (const o of [0, D]) { box(at(0, o), at(L, o), 0, .14, y, y + .2, col); for (const e of [0, L - .14]) box(at(e, o), at(e + .14, o), 0, .14, H, y, col); } for (let e = 0; e < L; e += .5) box(at(e, D + .3), at(e + .07, D + .3), 0, D + .6, y + .2, y + .32, col); } }
  });
}
const P0 = (e, w, d) => [e[0] + w.nx * d, e[1] + w.nz * d];
export { VILLA };
