// What there is to find: thirty cats, things for the bike, and what people call after you.
import * as THREE from 'three';
import { Shape, Scatter, paint, place } from './kit.js';
import { seeded } from './city.js';
import { startReaction } from './feedback.js';
import { Conversations } from './conversations.js';
import { line, CATS } from './talk.js';

export const FUR = ['#c47a34', '#3a3633', '#8d8378', '#d8cfc0', '#5e5146', '#1d1b1b', '#b98f5a'], fur = i => FUR[(i * 5) % 7];
/** What the bike can wear: [id, what earns it, value]. A place gives its gift when it is reached; `cats` is the thirtieth cat. */
export const GOODS = {
  frame: [['blue', '', '#2b62a8'], ['mint', 'mosque', '#5fae93'], ['taxi', 'globe', '#a80f10'], ['saffron', 'park', '#e0a21c'], ['rose', 'coeur', '#c96a86'], ['black', 'twins', '#17191c'], ['gold', 'cats', '#d9a93a'], ['lagoon','cup','#04c4bd']],
  load: [['oranges', ''], ['bread', 'clock'], ['flowers', 'market'], ['radio', 'square']], bell: [['classic', ''], ['double', 'port'], ['horn', 'marina']] };

export class Play {
  /** h: what the game lends: G, save, set, ui, audio, reached, T(), keep() */
  constructor(h) { this.h = h; this.stam = 1; this.chat = 4; this.near = 0; this.bubbles = []; this.spill = []; this.mem = { recent: [] }; const s = h.save; s.cats ||= []; s.wear = { frame: 'blue', load: 'oranges', bell: 'classic', ...s.wear }; for (const k in GOODS) if (!GOODS[k].some(q => q[0] === s.wear[k] && this.has(q[1]))) s.wear[k] = GOODS[k][0][0]; }
  get gear() {
    const {save,set} = this.h;
    return set.game ? save.wear : (save.rideWear ||= {...save.wear});
  }
  has(by) { if (by === 'cup') return this.h.cup().score >= 6; return !by || (by === 'cats' ? this.h.save.cats.length >= 30 : this.h.reached.has(by)); }
  setup() {
    const { G } = this.h, r = seeded(77), c = G.city, spots = this.cats = []; // cats sit by the walls of thirty streets, never two in the same quarter
    const seat = (e, at, k, gap) => { const p = e.path.at(at), o = (e.w / 2 + Math.min(e.side || .3, 1.6)) * k, x = p.x - p.dz * o, z = p.z + p.dx * o; if (c.clearance(x, z, .5) < .32 || c.inSea(x, z) || spots.some(q => Math.hypot(q.x - x, q.z - z) < gap)) return null; return { x, z, yaw: Math.atan2(p.x - x, -(p.z - z)) }; };
    const add = q => spots.push({ x: q.x, z: q.z, yaw: q.yaw + (r() - .5), i: spots.length, name: CATS[spots.length], s: .9 + r() * .25, t: 0 }), good = e => e.kind <= 5 && c.main[e.a] && e.len > 12;
    // the first five wait where a new rider is likely to pass: down the road from the mosque, then on the way to the old town
    const way = c.route(-1082, -1212, 240, -190), first = way ? [60, .22, .42, .62, .84].map(f => way.at(f > 1 ? f : f * way.length, {})) : []; for (const g of first) { let best = null, D = 90; for (const e of c.edges) { if (!good(e)) continue; const m = e.path.at(e.len / 2); if (Math.hypot(m.x - g.x, m.z - g.z) > D + e.len / 2) continue; for (let s = 4; s < e.len - 4; s += 5) for (const k of [-1, 1]) { const q = seat(e, s, k, 60), d = q ? Math.hypot(q.x - g.x, q.z - g.z) : 1e9; if (d < D) { D = d; best = q; } } } if (best) add(best); }
    for (let i = 0; i < 12000 && spots.length < 30; i++) { const e = c.edges[Math.floor(r() * c.edges.length)]; if (!good(e) || e.len < 20) continue; const q = seat(e, e.len * (.2 + r() * .6), r() < .5 ? 1 : -1, 170); if (q) add(q); }
    const s = new Shape(), leg = (x, z, h) => s.cyl(.016, .018, h, 7, { at: [x, h / 2, z], tint: 1 }).ball(.022, { at: [x, .014, z - .012], color: '#efe9df', scale: [1, .7, 1.4] }, 8); s.ball(.105, { at: [0, .125, .07], scale: [.95, 1.05, 1.15], tint: 1 }, 16).ball(.082, { at: [0, .21, -.015], scale: [.92, 1.25, .95], rot: [.35, 0, 0], tint: 1 }, 14).ball(.05, { at: [0, .2, -.075], scale: [.8, 1.3, .5], color: '#efe9df' }, 12).ball(.066, { at: [0, .34, -.065], scale: [1, .92, .95], tint: 1 }, 16).ball(.027, { at: [0, .322, -.122], scale: [1.15, .75, .8], color: '#efe9df' }, 10).ball(.007, { at: [0, .332, -.143], color: '#c9727a' }, 6); leg(.034, -.075, .15); leg(-.034, -.075, .15);
    for (const k of [-1, 1]) s.cone(.024, .05, 4, { at: [k * .038, .402, -.055], rot: [0, .78, k * -.2], tint: 1 }).ball(.0115, { at: [k * .026, .349, -.119], color: '#c9b23a' }, 8).ball(.0055, { at: [k * .027, .349, -.1295], color: '#101010', scale: [.6, 1.3, 1] }, 6).ball(.05, { at: [k * .075, .055, .05], scale: [.7, .85, 1.3], tint: 1 }, 10); s.tube([[0, .06, .17], [.09, .04, .2], [.16, .045, .12], [.17, .05, .02]], .014, { tint: 1, move: 1 }, 14, 8);
    const col = FUR.map(q => new THREE.Color(q)); G.scatters.push(new Scatter(G.scene, spots.map((q, i) => ({ x: q.x, z: q.z, yaw: q.yaw, s: q.s, color: col[(i * 5) % 7] })), s.build(), paint({ roughness: .95, uniforms: { uT: G.sky.time }, move: 'if(aMove>0.)transformed.y+=(.5+.5*sin(uT*2.+float(gl_InstanceID)))*.05*smoothstep(.0,.15,position.x);' }), { max: 90, cap: 8, shadow: true }));
    const o = new Shape().ball(.04, { color: '#e8741a' }, 12); this.orange = new THREE.InstancedMesh(o.build(), paint(), 14); this.orange.count = 0; this.orange.frustumCulled = false; this.orange.renderOrder = 10; this.orange.castShadow = true; G.scene.add(this.orange); this.dress();
  }
  dress() { const w = this.gear, b = this.h.G.bike; b.paint(GOODS.frame.find(q => q[0] === w.frame)[2], w.load); this.h.audio.bellKind = w.bell; }
  wear(kind, id) { if (this.h.set.game && !this.has(GOODS[kind].find(q => q[0] === id)[1])) return false; this.gear[kind] = id; this.dress(); if (kind === 'bell') this.h.audio.bell(); this.h.keep(); return true; }
  /** Puts on what a place has just given, and says so. */
  gift(by) { for (const k in GOODS) for (const [id, from] of GOODS[k]) if (from === by) { this.wear(k, id); const t = this.h.T(); return t.goods[id]; } return ''; }

  // ---- every frame
  update(dt, live) {
    const { G, audio, ui, save } = this.h, b = G.bike, T = this.h.T(), life = G.life, L = this.h.set.lang;
    // breath: six seconds of sprint, ten to get it back
    if (b.sprinting) { this.stam = this.stops?.boost > 0 ? 1 : Math.max(0, this.stam - dt / 6); if (!this.stam) b.tired = true; if ((this.puff = (this.puff || 0) - dt) < 0) { this.puff = .62; audio.breath(1 - this.stam); } } else { this.stam = Math.min(1, this.stam + dt / 10); if (this.stam > .3) b.tired = false; } if (this.h.set.game) ui.breath(this.stam, b.tired);
    this.near -= dt; this.chat -= dt;
    for (const e of life.news.splice(0)) {
      if (e.k === 'close' && this.near < 0 && Math.abs(b.v) > 4) { this.near = 3; audio.whoosh(e.pan); if (this.h.set.game && this.chat < 1) ui.toast(T.near, '', 1300); }
      else if (e.k === 'crash' && startReaction(b,e)) {
        const h=b.impact;
        audio.crash(e.v,e.pan,b.vehicle,e.kind,e.glancing);
        this.h.feedback.pulse('crash',h.power,h.side);
        this.knock(e.v);
        if(this.chat<2 && e.v>3 && !e.glancing) this.say('crash',e);
      }
      else if (e.k === 'scare' && this.chat < 3.4) this.say('scare', e); else if (e.k === 'greet') this.say(e.say || 'greet', e); else if (e.k === 'wait' && this.chat < 0) this.say('driver', e); else if (e.k === 'kick') audio.kick(e.pan, e.far); }
    if (b.hit > 2.5) {
      // A traffic impact can push the rider onto a kerb in the same frame.
      // Keep that as one hit instead of playing two crashes and penalties.
      if(!(b.impact?.age<.2) && startReaction(b,{v:b.hit,kind:'solid',side:0,fore:-1})) {
        audio.thud(b.hit);
        this.h.feedback.pulse('hit',b.impact.power);
        this.knock(b.hit);
      }
    } else if (b.scrape > .5) audio.scrape(b.scrape); else if (b.skid > .3) audio.skid(Math.min(1, b.v / 8)); b.hit = b.scrape = 0;
    // cats
    let close = this.cats[0], cd = 1e9; for (const c of this.cats) { if (this.h.set.game && save.cats.includes(c.i)) continue; const d = Math.hypot(c.x - b.x, c.z - b.z); if (d < cd) { cd = d; close = c; } } this.cat = cd < (this.stops?.crumbs > 0 ? 420 : 150) && (!this.h.set.game || !save.cats.includes(close.i)) ? close : null; if (this.tip && save.cats.includes(this.tip.i)) this.tip = null;
    if (this.cat && cd < 38 && (this.mew = (this.mew || 0) - dt) < 0) { this.mew = 3.4 + Math.random() * 3; const x = close.x - b.x, z = close.z - b.z; audio.meow((x * Math.cos(b.yaw) + z * Math.sin(b.yaw)) / Math.max(3, cd), cd / 60); }
    if (!this.h.set.game) {
      if (cd<3 && this.purring!==close) { this.purring=close; audio.purr(); }
      if (cd>6) this.purring=null;
    } else if (this.cat && live && cd < 4.2) { save.cats.push(close.i); audio.purr(); this.h.feedback.pulse('reward'); this.h.keep(); const all = save.cats.length === this.cats.length, n = close.name[L === 'ar' ? 1 : 0]; this.bubble({ x: close.x, z: close.z, y: .75 }, '♥', '', 2.4); if (all) { audio.fanfare(); ui.toast(T.allCats, `${n}. ${T.gift} ${this.gift('cats')}`, 7000); } else ui.toast(n, `${T.cat} ${save.cats.length}/${this.cats.length}`, 2600); }
    if (live && !this.stops?.at) (this.conversations ??= new Conversations()).update(this);
    if (!this.conversations?.scene && this.chat < -9 && live && !this.stops?.at) { const q = life.someone(b); if (q) { if (this.h.set.game && !q.sits && Math.random() < .28 && this.hint(q)) return; this.say(q.vendor || (q.sits ? 'cafe' : 'greet'), q); } else this.chat = 0; }
    this.oranges(dt); for (const q of this.bubbles) q.t -= dt; this.bubbles = this.bubbles.filter(q => q.t > 0); ui.bubbles(this.bubbles, G.cam, dt);
  }
  /** at: a person of the crowd (followed while the bubble shows) or a point. */
  say(kind, at) {
    const audio = this.h.audio, takes = audio.on && audio.street?.takes(at);
    this.tell(line(kind, this.moment(), this.mem, takes), at);
  }
  /** Where and when we are, for lines that only make sense there. */
  moment() { const { G, save, coast } = this.h, b = G.bike, far = (x, z) => Math.hypot(b.x - x, b.z - z), at = []; if (coast() < 110) at.push('sea'); if (far(-1186, -1400) < 330) at.push('mosque'); if (b.x > -260 && b.x < 340 && b.z > -950 && b.z < -230) at.push('medina'); if (far(743, 0) < 80) at.push('market'); if (far(-395, 640) < 330) at.push('park'); if (G.life.heard?.tram.d < 60) at.push('tram'); return { hour: G.sky.hour, at, load: this.gear.load, frame: this.gear.frame }; }
  tell(w, at) { const { G, audio } = this.h, L = this.h.set.lang; this.chat = 4.5; const b = G.bike, p = at?.person || at || { x: b.x + Math.sin(b.yaw) * 5, z: b.z - Math.cos(b.yaw) * 5 }, X = (p.X ?? p.x) - b.x, Z = (p.Z ?? p.z) - b.z, d = Math.hypot(X, Z); this.bubble(p, L === 'ar' ? w.ar : w.say, L === 'ar' ? '' : w[L], 3.4); audio.street?.speak(w.ar, p, (X * Math.cos(b.yaw) + Z * Math.sin(b.yaw)) / Math.max(3, d), Math.min(.8, d / 35)); }
  /** Somebody has seen a cat: it goes on the small map. */
  hint(at) { const { G, save } = this.h, b = G.bike; let best = null, D = 420; for (const c of this.cats) { const d = Math.hypot(c.x - b.x, c.z - b.z); if (d > 90 && d < D && !save.cats.includes(c.i)) { D = d; best = c; } } if (!best || best === this.tip) return false; const s = G.city.nearestStreet(best.x, best.z, e => G.city.names[e.name][0], 60); if (!s) return false; const [f, a] = G.city.names[s.edge.name]; this.tip = best; this.tell({ say: `Kayn mech 7da ${f}!`, ar: `كاين مش حدا ${a || f}!`, en: `There’s a cat near ${f}!`, fr: `Il y a un chat vers ${f} !` }, at); return true; }
  bubble(p, a, b, t) { this.bubbles = this.bubbles.filter(q => q.p !== p).slice(-2); this.bubbles.push({ p, a, b, t, id: this.id = (this.id || 0) + 1 }); }
  /** A hard knock sends oranges rolling. */
  knock(v) {
    if(v>=3) this.h.impact();
    const b=this.h.G.bike, cart=b.vehicle==='carrossa';
    if(v<=3.5 || !(cart || b.vehicle==='bicycle' && this.gear.load==='oranges')) return;
    // Loose fruit carries its momentum off the basket or the back of the cart.
    const dx=Math.sin(b.yaw),dz=-Math.cos(b.yaw),along=cart?-1.03:.7;
    const forward=b.v*.44-b.impact.fore*v*.33;
    const across=-b.impact.side*Math.min(4,v*.44);
    const count=Math.min(6,Math.floor(v*.63));
    for(let i=0;i<count;i++) {
      const offset=cart ? (Math.random()-.5)*.8 : 0;
      this.spill.push({x:b.x+dx*along-dz*offset,y:cart?1.12:.95,z:b.z+dz*along+dx*offset,
        vx:dx*forward-dz*across+(Math.random()-.5)*3,vy:1.5+Math.random()*1.5,
        vz:dz*forward+dx*across+(Math.random()-.5)*3,t:7});
    }
    this.spill=this.spill.slice(-14);
  }
  oranges(dt) { const m = this.orange; let n = 0; for (const o of this.spill) { o.t -= dt; o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .04) { o.y = .04; o.vy = Math.abs(o.vy) > .6 ? -o.vy * .45 : 0; const k = Math.exp(-dt * .8); o.vx *= k; o.vz *= k; } place(m.instanceMatrix.array, n++, o.x, o.y, o.z, 0, Math.min(1, o.t)); } if (n || m.count) { m.count = n; m.instanceMatrix.needsUpdate = true; } this.spill = this.spill.filter(o => o.t > 0); }
}
