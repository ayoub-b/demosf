// Finding an address: streets, crossings, districts, cafés, or a point copied from another map. Nothing typed here leaves the page.
import { PLACES } from './words.js';
const KX = 111320 * Math.cos(33.595 * Math.PI / 180), KZ = 110920;
export const toGeo = (x, z) => [33.595 - z / KZ, -7.62 + x / KX], fromGeo = (lat, lon) => [(lon + 7.62) * KX, (33.595 - lat) * KZ];
const SMALL = new Set('r rue bd bld blvd boulevard av ave avenue all allee place pl impasse passage route rte angle et de la le les l du des d el al a au casablanca casa maroc morocco no n numero bis quartier hay شارع زنقه زقاق ساحه طريق حي و في الدار البيضاء رقم'.split(' '));
/** One spelling for all: no accents, and the same letter for the many ways an Arabic name is written in French. */
export const plain = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/œ/g, 'oe').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
const sound = w => /^[a-z]/.test(w) ? w.replace(/ou|oo|w/g, 'u').replace(/sh|sch/g, 'ch').replace(/ph/g, 'f').replace(/[qk]|c(?![ehi])/g, 'k').replace(/gu(?=[ei])/g, 'g').replace(/[ij]e?y|y/g, 'i').replace(/ee|ea/g, 'i').replace(/dh/g, 'd').replace(/gh/g, 'g').replace(/kh/g, 'k').replace(/h/g, '').replace(/(.)\1+/g, '$1') || w : w.replace(/^ال(?=..)/, '');
const TYPES = { rue: 'rue', r: 'rue', bd: 'boulevard', bld: 'boulevard', blvd: 'boulevard', boulevard: 'boulevard', av: 'avenue', ave: 'avenue', avenue: 'avenue', شارع: 'boulevard', زنقه: 'rue' }, ALSO = { 'Rick’s Café': 'Ricks Cafe', 'Marché Central': 'مارشي سنطرال', 'Casablanca Finance City': 'CFC', 'Ancienne Medina': 'old medina', 'Assoukhour Assawda': 'Roches Noires', Habous: 'Quartier Habous' };
const words = s => plain(s).split(' ').filter(Boolean), key = s => { const all = words(s), big = all.filter(w => !SMALL.has(w)); return (big.length ? big : all).map(sound); };
/** Is b one slip of the finger away from a? */
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, slips = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (slips++) return false; if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return slips + (a.length - i) + (b.length - j) <= 1; };
/** How well the words typed fit those of a name: 0 for not at all. */
function fit(q, k) {
  let sum = 0; const used = new Set();
  for (const w of q) { let best = 0, at = -1; for (let i = 0; i < k.length; i++) { if (used.has(i)) continue; const c = k[i], v = c === w ? 1 : c.startsWith(w) ? .55 + .4 * w.length / c.length : w.length > 3 && c.length > 3 && near(w, c) ? .5 : w.length > 4 && near(w, c.slice(0, w.length)) ? .35 : 0; if (v > best) { best = v; at = i; } } if (!best) return 0; used.add(at); sum += best; }
  return sum / q.length * (.75 + .25 * q.length / Math.max(q.length, k.length));
}
export class Finder {
  constructor(city) { this.city = city; this.items = null; this.data = null; }
  /** Fetched only when the search is opened for the first time. */
  load() { return this.wait ||= fetch('data/places.json').then(r => r.ok ? r.json() : Promise.reject()).catch(() => { this.wait = null; return null; }).then(d => { if (d) { this.data = d; this.items = null; } }); }
  inside(x, z, m = 30) { return this.city.areas.some(([a, b, c, d]) => x > a + m && z > b + m && x < c - m && z < d - m); }
  build() {
    const C = this.city, L = this.items = [], add = (o, ...n) => { o.keys = n.filter(Boolean).map(key); L.push(o); };
    for (const p of PLACES) add({ kind: 'place', id: p.id, x: p.x, z: p.z, fr: p.fr, en: p.en, ar: p.ar, w: 1.3 }, p.fr, p.en, p.ar, ALSO[p.en]);
    const S = this.streets = new Map(); for (const e of C.edges) { if (e.kind > 6 || !C.names[e.name][0] && !C.names[e.name][1]) continue; if (!S.has(e.name)) S.set(e.name, []); S.get(e.name).push(e); }
    for (const [i, l] of S) { // the middle of the street, or of the longest of its pieces
      const n = C.names[i], sum = l.reduce((s, e) => s + e.len, 0); let x = 0, z = 0; for (const e of l) { const p = e.path.at(e.len / 2); x += p.x * e.len / sum; z += p.z * e.len / sum; } let D = 1e9, at = null; for (const e of l) { const p = e.path.at(e.len / 2), d = Math.hypot(p.x - x, p.z - z); if (d < D) { D = d; at = p; } }
      add({ kind: 'street', street: i, x: at.x, z: at.z, fr: n[0] || n[1], en: n[0] || n[1], ar: n[1] || n[0], w: 1 + Math.min(.12, sum / 20000) }, n[0], n[1]); }
    const d = this.data; if (d) { for (const [fr, ar, x, z] of d.areas) add({ kind: 'area', x, z, fr, en: fr, ar: ar || fr, w: 1.16, off: !this.inside(x, z) }, fr, ar, ALSO[fr]); for (const [n, k, x, z] of d.list) if (n !== 'Cinema Rialto' && n !== "Rick's Café Casablanca" && this.inside(x, z)) add({ kind: d.kinds[k], x, z, fr: n, en: n, ar: n, w: 1 }, n); }
    return L;
  }
  get all() { return this.items || this.build(); }
  /** A pair of coordinates, or a link copied from Google Maps, Apple Maps or OpenStreetMap. */
  point(s) {
    const t = decodeURIComponent(s.replace(/%(?![0-9a-f]{2})/gi, '%25')), n = '(-?\\d{1,3}\\.\\d+)', m = t.match(new RegExp(`!3d${n}!4d${n}`)) || t.match(new RegExp(`(?:[?&](?:q|query|ll|daddr|destination|center|coordinate)=|@|geo:)${n}[, +]+${n}`)) || t.match(new RegExp(`#map=[\\d.]+/${n}/${n}`)) || t.match(new RegExp(`mlat=${n}&mlon=${n}`)) || t.match(new RegExp(`^\\s*\\(?${n}\\s*[,; ]\\s*${n}\\)?\\s*$`));
    if (!m) return /goo\.gl|maps\.app/.test(t) ? { short: true } : null; const [x, z] = fromGeo(+m[1], +m[2]); return this.at(x, z);
  }
  /** What stands at a point: named after its street. */
  at(x, z) { if (!this.inside(x, z)) return { x, z, off: true, kind: 'point' }; const s = this.city.nearestStreet(x, z, e => this.city.names[e.name].some(Boolean) && e.kind < 6, 240), n = s ? this.city.names[s.edge.name] : ['', '']; return { kind: 'point', x, z, fr: n[0] || n[1], en: n[0] || n[1], ar: n[1] || n[0] }; }
  area(x, z) { const d = this.data; let b = null, D = 900; if (d) for (const a of d.areas) { const q = Math.hypot(a[2] - x, a[3] - z); if (q < D && !/^Place /.test(a[0])) { D = q; b = a; } } return b && { fr: b[0], en: b[0], ar: b[1] || b[0] }; }
  /** Best matches first. here: {x, z}, to prefer what is close when names are equal. */
  search(text, here, max = 24) {
    const p = this.point(text); if (p) return p.short ? [] : [p]; const typed = words(text).filter((w, i, l) => !(l.length > 1 && /^\d+$/.test(w))), big = typed.filter(w => !SMALL.has(w)), q = (big.length ? big : typed).map(sound); if (!q.length) return [];
    const out = [], close = o => .06 / (1 + Math.hypot(o.x - here.x, o.z - here.z) / 900), type = TYPES[words(text)[0]]; let top = 0; for (const o of this.all) { let b = 0; for (const k of o.keys) b = Math.max(b, fit(q, k)); top = Math.max(top, b); if (b > .3) out.push([b * o.w * (o.off ? .8 : 1) + close(o) + (type && o.kind === 'street' && plain(o.fr).startsWith(type) ? .3 : 0), o]); }
    out.sort((a, b) => b[0] - a[0]); const cross = top < .8 && this.crossing(q), seen = new Set(), l = []; for (const [, o] of out) { const many = o.kind === 'cafe' || o.kind === 'eat', k = plain(o.fr); if (!many && seen.has(k)) continue; seen.add(k); l.push(o); if (l.length >= max) break; } return cross ? [cross, ...l] : l;
  }
  /** "Zerktouni Anfa": the corner of two streets, which is how people here give an address. */
  crossing(q) {
    if (q.length < 2) return null; this.all; const C = this.city; let best = null, B = .62; const score = part => { const m = new Map(); for (const o of this.items) if (o.kind === 'street') { let b = 0; for (const k of o.keys) b = Math.max(b, fit(part, k)); if (b > .6) m.set(o.street, b); } return m; };
    for (let i = 1; i < q.length; i++) { const a = score(q.slice(0, i)), b = a.size ? score(q.slice(i)) : a; if (!b.size) continue; for (const [n, v] of a) for (const [m, w] of b) if (n !== m && (v + w) / 2 > B) { let D = 60, at = -1; for (const e of this.streets.get(n)) for (const j of [e.a, e.b]) for (const f of this.streets.get(m)) for (const k of [f.a, f.b]) { const d = j === k ? 0 : Math.hypot(C.nodes[j * 2] - C.nodes[k * 2], C.nodes[j * 2 + 1] - C.nodes[k * 2 + 1]); if (d < D) { D = d; at = j; } } if (at >= 0) { B = (v + w) / 2; best = [n, m, at]; } } } // a roundabout with a name of its own may lie between the two
    if (!best) return null; const [a, b] = best.map(i => C.names[i]), x = C.nodes[best[2] * 2], z = C.nodes[best[2] * 2 + 1], two = k => `${a[k] || a[1 - k]} × ${b[k] || b[1 - k]}`; return { kind: 'cross', x, z, fr: two(0), en: two(0), ar: two(1) };
  }
  /** The nearest ones of a kind. */
  of(kind, here, max = 40) { return this.all.filter(o => o.kind === kind && !o.off).map(o => [Math.hypot(o.x - here.x, o.z - here.z), o]).sort((a, b) => a[0] - b[0]).slice(0, max).map(q => q[1]); }
  /** Where a bicycle can stand for it, and which way it looks. */
  spot(o) {
    const p = o.id && PLACES.find(p => p.id === o.id); if (p) return { x: p.x, z: p.z, yaw: Math.atan2(p.look[0] - p.x, -(p.look[1] - p.z)) }; const C = this.city, ok = e => e.kind <= 5 && e.w > 2.5, s = (o.street !== undefined && C.nearestStreet(o.x, o.z, e => e.name === o.street && e.kind <= 5, 200)) || C.nearestStreet(o.x, o.z, ok, 900); if (!s) return null;
    const q = s.edge.path.at(s.s), d = Math.hypot(o.x - s.x, o.z - s.z); let dx = q.dx, dz = q.dz; if (o.kind !== 'street' && d > 9) { dx = (o.x - s.x) / d; dz = (o.z - s.z) / d; } return { x: s.x, z: s.z, yaw: Math.atan2(dx, -dz) };
  }
}
