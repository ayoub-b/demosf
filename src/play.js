// What there is to do: delivery shifts, thirty cats, dirhams and the garage, and what people call after you.
import * as THREE from 'three';
import { Shape, paint, place } from './kit.js';
import { seeded } from './city.js';
import { SAY, CATS, TRADES } from './words.js';

const pick = l => l[Math.floor(Math.random() * l.length)];
/** What the garage sells: [id, dirhams, value]. */
export const GOODS = {
  frame: [['blue', 0, '#2b62a8'], ['taxi', 40, '#a80f10'], ['mint', 40, '#5fae93'], ['saffron', 60, '#e0a21c'], ['black', 60, '#17191c'], ['rose', 90, '#c96a86'], ['gold', 300, '#d9a93a']],
  load: [['oranges', 0], ['bread', 50], ['flowers', 80], ['radio', 120]], bell: [['classic', 0], ['double', 30], ['horn', 70]] };

export class Play {
  /** h: what the game lends: G, save, ui, audio, aim(point), clear(), T(), keep(), placeName(p), addr(edge), PLACES */
  constructor(h) { this.h = h; this.order = null; this.shift = null; this.stam = 1; this.tips = 0; this.chat = 4; this.near = 0; this.bubbles = []; this.spill = []; const s = h.save; s.cats ||= []; s.own ||= { frame: ['blue'], load: ['oranges'], bell: ['classic'] }; s.wear ||= { frame: 'blue', load: 'oranges', bell: 'classic' }; s.purse ||= 0; s.bestShift ||= 0; }
  setup() {
    const { G } = this.h, r = seeded(77), c = G.city, spots = this.cats = []; // cats sit by the walls of thirty streets, never two in the same quarter
    for (let i = 0; i < 9000 && spots.length < 30; i++) { const e = c.edges[Math.floor(r() * c.edges.length)]; if (e.kind > 5 || !c.main[e.a] || e.len < 20) continue; const p = e.path.at(e.len * (.2 + r() * .6)), k = r() < .5 ? 1 : -1, o = (e.w / 2 + Math.min(e.side || .3, 1.6)) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (c.clearance(x, z, .5) < .32 || c.inSea(x, z) || spots.some(q => Math.hypot(q.x - x, q.z - z) < 170)) continue; const y = Math.atan2(p.x - x, -(p.z - z)); spots.push({ x, z, yaw: y + (r() - .5), i: spots.length, name: CATS[spots.length], s: .9 + r() * .25, t: 0 }); }
    const s = new Shape(), leg = (x, z, h) => s.cyl(.016, .018, h, 7, { at: [x, h / 2, z], tint: 1 }).ball(.022, { at: [x, .014, z - .012], color: '#efe9df', scale: [1, .7, 1.4] }, 8); s.ball(.105, { at: [0, .125, .07], scale: [.95, 1.05, 1.15], tint: 1 }, 16).ball(.082, { at: [0, .21, -.015], scale: [.92, 1.25, .95], rot: [.35, 0, 0], tint: 1 }, 14).ball(.05, { at: [0, .2, -.075], scale: [.8, 1.3, .5], color: '#efe9df' }, 12).ball(.066, { at: [0, .34, -.065], scale: [1, .92, .95], tint: 1 }, 16).ball(.027, { at: [0, .322, -.122], scale: [1.15, .75, .8], color: '#efe9df' }, 10).ball(.007, { at: [0, .332, -.143], color: '#c9727a' }, 6); leg(.034, -.075, .15); leg(-.034, -.075, .15);
    for (const k of [-1, 1]) s.cone(.024, .05, 4, { at: [k * .038, .402, -.055], rot: [0, .78, k * -.2], tint: 1 }).ball(.0115, { at: [k * .026, .349, -.119], color: '#c9b23a' }, 8).ball(.0055, { at: [k * .027, .349, -.1295], color: '#101010', scale: [.6, 1.3, 1] }, 6).ball(.05, { at: [k * .075, .055, .05], scale: [.7, .85, 1.3], tint: 1 }, 10); s.tube([[0, .06, .17], [.09, .04, .2], [.16, .045, .12], [.17, .05, .02]], .014, { tint: 1, move: 1 }, 14, 8);
    const m = this.catMesh = new THREE.InstancedMesh(s.build(), paint({ roughness: .95, uniforms: { uT: G.sky.time }, move: 'if(aMove>0.)transformed.y+=(.5+.5*sin(uT*2.+float(gl_InstanceID)))*.05*smoothstep(.0,.15,position.x);' }), 30), col = ['#c47a34', '#3a3633', '#8d8378', '#d8cfc0', '#5e5146', '#1d1b1b', '#b98f5a'].map(q => new THREE.Color(q)); m.count = spots.length; spots.forEach((q, i) => { place(m.instanceMatrix.array, i, q.x, 0, q.z, q.yaw, q.s); m.setColorAt(i, col[(i * 5) % 7]); }); m.frustumCulled = false; m.castShadow = true; m.renderOrder = 10; G.scene.add(m);
    const o = new Shape().ball(.04, { color: '#e8741a' }, 12); this.orange = new THREE.InstancedMesh(o.build(), paint(), 14); this.orange.count = 0; this.orange.frustumCulled = false; this.orange.renderOrder = 10; this.orange.castShadow = true; G.scene.add(this.orange); this.dress();
  }
  dress() { const w = this.h.save.wear, b = this.h.G.bike; b.paint(GOODS.frame.find(q => q[0] === w.frame)[2], w.load); this.h.audio.bellKind = w.bell; }
  buy(kind, id) { const s = this.h.save, [, price] = GOODS[kind].find(q => q[0] === id); if (!s.own[kind].includes(id)) { if (s.purse < price) return false; s.purse -= price; s.own[kind].push(id); this.h.audio.coin(); } s.wear[kind] = id; this.dress(); if (kind === 'bell') this.h.audio.bell(); this.h.keep(); return true; }
  pay(n) { this.h.save.purse = Math.round(this.h.save.purse + n); }

  // ---- deliveries: a shift is five orders
  begin() { this.shift = { n: 0, dh: 0, stars: 0, streak: 0, tips: 0, best: 0 }; this.next(); }
  /** Finds a shop on a named street, 90 to 300 m from here, or a place that sells the thing itself. */
  next() {
    const { G, PLACES, aim, addr } = this.h, b = G.bike, c = G.city, near = id => { const p = PLACES.find(q => q.id === id); return Math.hypot(p.x - b.x, p.z - b.z) < 420 && p; };
    for (let tries = 0; tries < 40; tries++) {
      const it = pick(TRADES), place = it.at && near(it.at); if (it.at && !place) continue; if (it.item === this.order?.it.item) continue;
      let from = place && { x: place.x, z: place.z, place }; for (let i = 0; i < 900 && !from; i++) { const e = c.edges[Math.floor(Math.random() * c.edges.length)]; if (e.kind > 4 || !c.main[e.a] || e.len < 18 || !addr(e)) continue; const p = e.path.at(e.len / 2), d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 70 && d < 230) from = { x: p.x, z: p.z, edge: e }; } if (!from) continue;
      let to = null; for (let i = 0; i < 900 && !to; i++) { const e = c.edges[Math.floor(Math.random() * c.edges.length)]; if (e.kind > 3 || !c.main[e.a] || e.len < 25 || !addr(e)) continue; const p = e.path.at(e.len / 2), d = Math.hypot(p.x - from.x, p.z - from.z); if (d > 280 && d < 850) to = { x: p.x, z: p.z, edge: e }; } if (!to) continue;
      const r = aim(from); if (!r || r.length > 520) continue; this.order = { it, from, to, phase: 'pick', whole: 1 }; this.guest(from, 1); return;
    } this.order = null; this.h.clear();
  }
  /** Someone waits at the kerb and waves. */
  guest(p, who) { const { G } = this.h, s = p.edge, q = s ? s.path.at(s.len / 2) : { x: p.x, z: p.z, dx: 0, dz: 1 }, o = s ? s.w / 2 + .5 : 2.6; const x = q.x - q.dz * o, z = q.z + q.dx * o; G.life.guest = { x, z, X: x, Z: z, who: Math.floor(Math.random() * G.life.cast.length) }; }
  stop() { this.order = null; this.shift = null; this.h.G.life.guest = null; }
  job(link, off) { const o = this.order, T = this.h.T(), s = this.shift; if (!o) return null; const it = T.items[o.it.item], n = `${s.n + 1}/5 · ${s.dh} DH${s.streak > 1 ? ` · ×${this.mult()}` : ''}`; return o.phase === 'pick' ? { head: `${T.order} ${it}`, sub: `${o.from.place ? this.h.placeName(o.from.place) : `${o.it.shop[this.h.set.lang]}, ${this.h.addr(o.from.edge)}`} · ${n}`, link, off } : { head: `${T.drop} ${this.h.addr(o.to.edge)}`, sub: `${it}${o.it.frail ? ` · ${Math.round(o.whole * 100)}%` : ''} · ${n}`, time: o.time, link, off }; }
  mult() { return this.shift.streak > 3 ? 2 : this.shift.streak > 1 ? 1.5 : 1; }
  deliver(dt) {
    const o = this.order; if (!o) return; const { G, audio, ui, aim } = this.h, b = G.bike, T = this.h.T(), t = o.phase === 'pick' ? o.from : o.to, s = this.shift; if (o.phase === 'drop') { const was = Math.ceil(o.time); o.time -= dt; if (o.time < 10 && Math.ceil(o.time) < was && o.time > 0) audio.tick(o.time < 5); audio.rush(o.time < 20); }
    if (Math.hypot(t.x - b.x, t.z - b.z) < 12) {
      if (o.phase === 'pick') { const r = aim(o.to); if (!r) return this.next(); o.phase = 'drop'; o.par = r.length / 6.3 + 9; o.time = o.par; o.len = r.length; audio.chime(); this.say('take', G.life.guest); this.guest(o.to, 2); }
      else { const k = o.time / o.par, st = (k > .27 ? 3 : k > .10 ? 2 : 1), m = (s.streak = st > 1 ? s.streak + 1 : 0, this.mult()), pay = Math.round((6 + o.len / 60 + st * 4) * m * (o.it.frail ? .3 + .7 * o.whole : 1)); s.dh += pay; s.stars += st; s.n++; this.pay(pay); audio.coin(); audio.chime(); audio.rush(false); this.say('thanks', G.life.guest); ui.toast(`+${pay} DH`, `${'★'.repeat(st)}${'☆'.repeat(3 - st)}${m > 1 ? `  ×${m}` : ''}`, 2600); this.h.keep(); if (s.n >= 5) this.finish(); else this.next(); }
    } else if (o.phase === 'drop' && o.time < 0) { audio.fail(); audio.rush(false); this.say('late', null); ui.toast(T.late, '', 2600); s.streak = 0; s.n++; if (s.n >= 5) this.finish(); else this.next(); }
  }
  finish() { const s = this.shift, v = this.h.save, T = this.h.T(), rec = s.dh > v.bestShift; if (rec) v.bestShift = s.dh; const rank = T.ranks[Math.min(T.ranks.length - 1, Math.floor(s.stars / 15 * (T.ranks.length - .01)))]; this.stop(); this.h.clear(); this.h.keep(); this.h.audio.fanfare(); this.h.ui.card({ over: T.shiftDone, head: rank, lines: [[T.earnedS, `${s.dh} DH`], [T.starsS, `${s.stars}/15`], [T.tipsS, `${s.tips} DH`], [rec ? T.record : T.best, `${v.bestShift} DH`]], go: T.again, on: 'again', alt: T.garage, onAlt: 'garage' }); }

  // ---- every frame
  update(dt, live) {
    const { G, audio, ui, save } = this.h, b = G.bike, T = this.h.T(), life = G.life, L = this.h.set.lang;
    // breath: six seconds of sprint, ten to get it back
    if (b.sprinting) { this.stam = Math.max(0, this.stam - dt / 6); if (!this.stam) b.tired = true; if ((this.puff = (this.puff || 0) - dt) < 0) { this.puff = .62; audio.breath(1 - this.stam); } } else { this.stam = Math.min(1, this.stam + dt / 10); if (this.stam > .3) b.tired = false; } ui.breath(this.stam, b.tired);
    this.deliver(dt); this.near -= dt; this.chat -= dt;
    for (const e of life.news.splice(0)) {
      if (e.k === 'close' && this.near < 0 && Math.abs(b.v) > 4) { this.near = 3; audio.whoosh(e.pan); if (this.shift) { this.shift.tips += 2; this.shift.dh += 2; this.pay(2); audio.coin(); ui.toast(`+2 DH`, T.near, 1500); } }
      else if (e.k === 'crash') { audio.crash(e.v, e.pan); b.bump = Math.min(1, e.v / 8); navigator.vibrate?.(60); this.knock(e.v); if (this.chat < 2) this.say('crash', e); }
      else if (e.k === 'scare' && this.chat < 3.4) this.say('scare', e); else if (e.k === 'greet') this.say(e.say || 'greet', e); else if (e.k === 'wait' && this.chat < 0) this.say('driver', e); else if (e.k === 'kick') audio.kick(e.pan, e.far); }
    if (b.hit > 2.5) { audio.thud(b.hit); navigator.vibrate?.(40); this.knock(b.hit); } else if (b.scrape > .5) audio.scrape(b.scrape); b.hit = b.scrape = 0;
    // cats
    let close = null, cd = 1e9; for (const c of this.cats) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < cd) { cd = d; close = c; } } this.cat = cd < 150 && !save.cats.includes(close.i) ? close : null;
    if (this.cat && cd < 38 && (this.mew = (this.mew || 0) - dt) < 0) { this.mew = 3.4 + Math.random() * 3; const x = close.x - b.x, z = close.z - b.z; audio.meow((x * Math.cos(b.yaw) + z * Math.sin(b.yaw)) / Math.max(3, cd), cd / 60); }
    if (this.cat && live && cd < 4.2) { save.cats.push(close.i); this.pay(5); audio.purr(); audio.coin(); this.h.keep(); this.bubble({ x: close.x, z: close.z, y: .75 }, '♥', '', 2.4); ui.toast(close.name[L === 'ar' ? 1 : 0], save.cats.length === this.cats.length ? T.allCats : `${T.cat} ${save.cats.length}/${this.cats.length} · +5 DH`, 3200); if (save.cats.length === this.cats.length) { this.pay(200); audio.fanfare(); } }
    if (!this.order && this.chat < -9 && live) { const q = life.someone(b); if (q) this.say(q.sits ? 'cafe' : 'greet', q); else this.chat = 0; }
    this.oranges(dt); for (const q of this.bubbles) q.t -= dt; this.bubbles = this.bubbles.filter(q => q.t > 0); ui.bubbles(this.bubbles, G.cam, dt);
  }
  /** at: a person of the crowd (followed while the bubble shows) or a point. */
  say(kind, at) { const { G, audio } = this.h, L = this.h.set.lang, l = SAY[kind].filter(q => !q.h || G.sky.hour > q.h[0] && G.sky.hour < q.h[1]), w = pick(l); this.chat = 4.5; const b = G.bike, p = at || { x: b.x + Math.sin(b.yaw) * 5, z: b.z - Math.cos(b.yaw) * 5 }, X = (p.X ?? p.x) - b.x, Z = (p.Z ?? p.z) - b.z, d = Math.hypot(X, Z); this.bubble(p, L === 'ar' ? w.ar : w.say, L === 'ar' ? '' : w[L], 3.2); audio.mutter(w.say, (X * Math.cos(b.yaw) + Z * Math.sin(b.yaw)) / Math.max(3, d), Math.min(.8, d / 45), p.f); }
  bubble(p, a, b, t) { this.bubbles = this.bubbles.filter(q => q.p !== p).slice(-2); this.bubbles.push({ p, a, b, t, id: this.id = (this.id || 0) + 1 }); }
  /** A hard knock costs the load something, and oranges roll away. */
  knock(v) { const o = this.order; if (o?.phase === 'drop' && o.it.frail) { o.whole = Math.max(0, o.whole - Math.min(.45, v * .05)); } const b = this.h.G.bike; if (this.h.save.wear.load === 'oranges' && v > 3.5) for (let i = 0; i < 4; i++) this.spill.push({ x: b.x + Math.sin(b.yaw) * .7, y: .95, z: b.z - Math.cos(b.yaw) * .7, vx: Math.sin(b.yaw) * v * .5 + (Math.random() - .5) * 3, vy: 1.5 + Math.random() * 1.5, vz: -Math.cos(b.yaw) * v * .5 + (Math.random() - .5) * 3, t: 7 }); this.spill = this.spill.slice(-14); }
  oranges(dt) { const m = this.orange; let n = 0; for (const o of this.spill) { o.t -= dt; o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .04) { o.y = .04; o.vy = Math.abs(o.vy) > .6 ? -o.vy * .45 : 0; const k = Math.exp(-dt * .8); o.vx *= k; o.vz *= k; } place(m.instanceMatrix.array, n++, o.x, o.y, o.z, 0, Math.min(1, o.t)); } if (n || m.count) { m.count = n; m.instanceMatrix.needsUpdate = true; } this.spill = this.spill.filter(o => o.t > 0); }
}
