// What kind of place every street is, and how much goes on in it at every hour: a villa street is not a boulevard, and three in the morning is not five in the afternoon.
export const VILLA = 0, HOMES = 1, SHOPS = 2, AVENUE = 3, MEDINA = 4, CORNICHE = 5, OFFICE = 6, PARK = 7;
/** Moving cars, mopeds and walkers on 100 m of street, at these hours. */
const HOURS = [3, 7, 10, 13, 17, 20, 23, 27], T = [
  [[0, .16, .12, .16, .22, .18, .07], [0, .03, .04, .05, .07, .05, .01], [0, .7, .8, .7, 1.4, 1.1, .2]],
  [[.04, .5, .5, .6, .9, .7, .25], [.02, .2, .3, .4, .5, .4, .1], [.1, 2.2, 4, 4.5, 7.5, 6, 1.2]],
  [[.08, .9, 2.4, 2.6, 3.4, 3, .8], [.02, .4, 1.1, 1.3, 1.8, 1.6, .3], [.25, 3.5, 13, 14, 22, 21, 4]],
  [[.4, 4, 5, 5.6, 7.5, 5.6, 2.2], [.1, .9, 1.2, 1.5, 2.2, 1.6, .4], [.3, 5, 8, 9, 13, 11, 2.6]],
  [[0, .1, .1, .1, .1, .1, 0], [0, .3, .8, .8, 1, .6, .1], [.2, 3.5, 14, 16, 22, 15, 2.6]],
  [[.6, 1.6, 2.4, 3, 5, 5.8, 3.6], [.1, .3, .6, .8, 1.5, 1.5, .6], [.5, 4, 4.5, 6, 14, 19, 8]],
  [[.04, 2, 2, 2.4, 4, .9, .2], [0, .4, .5, .8, .9, .2, .05], [.05, 3, 4, 10, 8, 1.4, .3]],
  [[.1, 1.4, 1.6, 2, 3, 2.2, .7], [.03, .3, .4, .6, .8, .6, .2], [.1, 3, 5, 5, 14, 8, 1]]];
/** what: 0 cars, 1 mopeds, 2 walkers. */
export function much(mood, what, hour) { const h = hour < 3 ? hour + 24 : hour, l = T[mood][what]; let i = 0; while (h >= HOURS[i + 1]) i++; const k = (h - HOURS[i]) / (HOURS[i + 1] - HOURS[i]), a = l[i], b = l[(i + 1) % 7]; return a + (b - a) * k * k * (3 - 2 * k); }
const most = T.map(q => Math.max(...q[2]));
/** How awake a place is, against its own best hour. */
export const awake = (mood, hour) => much(mood, 2, hour) / most[mood];
/** How many of the shops are open. */
export function open(hour) { const P = [[0, .03], [6, .03], [8, .30], [10, .74], [12.5, .74], [13.5, .58], [16, .76], [20, .74], [22, .32], [23.5, .08], [24, .03]]; let i = 0; while (i < P.length - 2 && hour >= P[i + 1][0]) i++; const [a, x] = P[i], [b, y] = P[i + 1]; return x + (y - x) * Math.min(1, (hour - a) / (b - a)); }

/** Gives every street its .mood and its own measure of bustle. */
export function moods(city) {
  const S = 40, cells = new Map(), key = (i, j) => i * 4096 + j, sea = new Set();
  for (const b of city.buildings) { if (b.style < 0) continue; const r = b.rings[0]; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } x /= r.length / 2; z /= r.length / 2; const k = key(Math.floor(x / S), Math.floor(z / S)); let c = cells.get(k); if (!c) cells.set(k, c = { v: 0, o: 0, m: 0, s: 0, n: 0 }); const big = b.style === 5 ? 1 : 1.5; c.n += big; if (b.style === 5) c.v++; else if (b.style === 3) c.o += 2.5; else if (b.style === 0) c.m += big; else if (b.style < 3 && (b.seed * 7) % 1 > .35) c.s += big; }
  for (const p of city.ground.sea || []) { const r = p[0]; for (let i = 0; i < r.length; i += 2) sea.add(key(Math.floor(r[i] / 150), Math.floor(r[i + 1] / 150))); }
  const green = (city.ground.green || []).filter(p => { const q = p[0]; let a = 0; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) a += q[j] * q[i + 1] - q[i] * q[j + 1]; return Math.abs(a) > 24000; }).map(p => p[0]), inside = (x, z, q) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > z) !== (q[j + 1] > z) && x < (q[j] - q[i]) * (z - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; };
  const about = (x, z) => { const I = Math.floor(x / S - .5), J = Math.floor(z / S - .5), o = { v: 0, o: 0, m: 0, s: 0, n: 0 }; for (let i = I; i < I + 2; i++) for (let j = J; j < J + 2; j++) { const c = cells.get(key(i, j)); if (c) for (const k in o) o[k] += c[k]; } return o; };
  for (const e of city.edges) {
    const m = e.path.at(e.len / 2), q = about(m.x, m.z), hash = ((e.name * 2654435761 + e.id * 40503) >>> 0) % 1000 / 1000; let shore = false; if (m.x < -1300) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) shore ||= sea.has(key(Math.floor(m.x / 150) + i, Math.floor(m.z / 150) + j));
    let mood = q.n && q.v / q.n > .5 && e.kind > 1 ? VILLA : q.n && q.m / q.n > .5 && e.w < 9 ? MEDINA : e.kind <= 1 ? AVENUE : q.n && q.o / q.n > .3 ? OFFICE : q.s / 1.5 >= 5 || e.kind === 5 && q.s > 2 ? SHOPS : q.n > 1 || e.kind > 4 ? HOMES : AVENUE; if (e.kind === 2 && e.w > 8.5 && mood === HOMES) mood = AVENUE;
    if (shore && e.kind <= 3 && mood !== MEDINA) mood = CORNICHE; if (e.kind > 3 && green.some(g => inside(m.x, m.z, g))) mood = PARK;
    e.mood = mood; e.busy = (mood === VILLA ? .25 + 1.5 * hash * hash : .6 + .8 * hash) * (mood === AVENUE && e.w < 9 ? .6 : 1); e.mx = m.x; e.mz = m.z;
  }
}
