// The bicycle, its rider, and how they move.
import * as THREE from 'three';
import { Shape, paint } from './kit.js';
import { closest } from './city.js';
const PI = Math.PI, FRAME = '#1d4f91', CHROME = '#c9ced1';

function wheel() { const s = new Shape(); s.torus(.33, .021, { rot: [0, PI / 2, 0], color: '#1d1c1b' }, 8, 40).torus(.306, .012, { rot: [0, PI / 2, 0], color: '#d5d8d9' }, 6, 40).cyl(.022, .022, .09, 10, { rot: [0, 0, PI / 2], color: CHROME }); for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI; s.cyl(.0016, .0016, .3, 3, { at: [i % 2 ? .012 : -.012, Math.sin(a) * .152, Math.cos(a) * .152], rot: [-a + PI / 2, 0, 0], color: '#dcdfe0' }); } return s.build(); }

export class Bike {
  constructor(scene, city) {
    this.city = city; Object.assign(this, { x: 0, z: 0, yaw: 0, v: 0, steer: 0, lean: 0, spin: 0, crank: 0, bump: 0, dist: 0 }); this.group = new THREE.Group(); scene.add(this.group);
    const steel = paint({ roughness: .3, metalness: .35, envMapIntensity: 1.6 }), soft = paint({ roughness: .85 }); const M = (g, m, p) => { const q = new THREE.Mesh(g, m); q.castShadow = true; q.receiveShadow = true; q.renderOrder = 10; p.add(q); return q; };
    this.body = new THREE.Group(); this.group.add(this.body); // leans around the line where the tyres touch the ground
    const f = new Shape(), t = (a, b, r = .017, c = FRAME) => f.tube([a, b], r, { color: c }); t([0, .86, -.36], [0, .84, .16]); t([0, .76, -.39], [0, .3, .02], .02); t([0, .95, .2], [0, .3, .02]); for (const s of [-1, 1]) { t([.05 * s, .3, .04], [.06 * s, .335, .5], .01); t([.02 * s, .82, .17], [.06 * s, .335, .5], .009); } t([0, .72, -.4], [0, .92, -.335], .024);
    f.box(.15, .05, .26, { at: [0, .98, .22], color: '#6d3f22' }).box(.07, .04, .16, { at: [0, .985, .04], color: '#6d3f22' }).cyl(.1, .1, .012, 24, { at: [.055, .3, .02], rot: [0, 0, PI / 2], color: CHROME }).box(.006, .014, .47, { at: [.055, .395, .27], rot: [.02, 0, 0], color: '#333' }).box(.006, .014, .47, { at: [.055, .22, .27], rot: [-.09, 0, 0], color: '#333' }); f.add(new THREE.TorusGeometry(.365, .022, 4, 20, 2.3).scale(1, 1, 1.6), { at: [0, .335, .5], rot: [0, PI / 2, 0], color: FRAME }); f.box(.05, .05, .03, { at: [0, .8, .34], color: '#c01f1a' }); M(f.build(), steel, this.body);
    this.rear = M(wheel(), steel, this.body); this.rear.position.set(0, .335, .5);
    this.cranks = new THREE.Group(); this.cranks.position.set(0, .3, .02); this.body.add(this.cranks); const c = new Shape(); for (const s of [-1, 1]) c.box(.016, .17, .024, { at: [.085 * s, .085 * s, 0], color: CHROME }); M(c.build(), steel, this.cranks);
    this.front = new THREE.Group(); this.front.position.set(0, .92, -.335); this.front.rotation.order = 'XYZ'; this.body.add(this.front);
    const h = new Shape(), T = (p, r, col) => h.tube(p, r, { color: col }); for (const s of [-1, 1]) { T([[.045 * s, -.2, -.07], [.05 * s, -.42, -.15], [.055 * s, -.585, -.255]], .012, FRAME); T([[0, .12, -.01], [.09 * s, .15, -.05], [.2 * s, .135, -.03], [.29 * s, .1, .1], [.3 * s, .095, .14]], .0115, CHROME); T([[.292 * s, .1, .1], [.302 * s, .094, .23]], .0175, '#5b3219'); T([[.27 * s, .1, .07], [.33 * s, .085, .06], [.345 * s, .072, .2]], .005, CHROME); T([[.25 * s, .1, .05], [.17 * s, .24, -.1], [.03 * s, .12, -.15], [0, -.1, -.1]], .003, '#222'); }
    h.box(.11, .03, .045, { at: [0, -.2, -.07], color: FRAME }); T([[0, -.2, -.07], [0, .13, 0]], .015, CHROME); h.ball(.03, { at: [-.17, .165, -.045], color: '#d2a63c', scale: [1, .7, 1] }, 14).box(.03, .008, .012, { at: [-.135, .16, -.03], color: CHROME }); h.cyl(.045, .03, .07, 16, { at: [0, -.05, -.46], rot: [-PI / 2, 0, 0], color: CHROME }).cyl(.04, .04, .004, 16, { at: [0, -.05, -.497], rot: [-PI / 2, 0, 0], color: '#fff3cf' });
    h.add(new THREE.TorusGeometry(.365, .022, 4, 20, 2).scale(1, 1, 1.6), { at: [0, -.585, -.255], rot: [0, PI / 2, .5], color: FRAME }); M(h.build(), steel, this.front);
    // a rack with a wooden crate: oranges, mint, a folded newspaper
    const k = new Shape(), W = '#b98a52'; for (let j = 0; j < 3; j++) { const y = -.02 + j * .062; for (const s of [-1, 1]) { k.box(.36, .046, .012, { at: [0, y, -.27 + .125 * s], color: j % 2 ? '#a97a44' : W }).box(.012, .046, .25, { at: [.18 * s, y, -.27], color: j % 2 ? W : '#a97a44' }); } } for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(.022, .19, .022, { at: [a * .166, .04, -.27 + b * .11], color: '#94683a' }); k.box(.35, .01, .24, { at: [0, -.04, -.27], color: '#94683a' });
    this.crate = M(k.build(), soft, this.front); const load = new Shape(); const or = [[-.11, .03, -.2], [-.035, .03, -.21], [-.11, .03, -.28], [-.03, .03, -.285], [-.1, .03, -.345], [-.07, .085, -.245], [-.035, .035, -.35], [-.09, .083, -.31]]; for (const o of or) load.ball(.039, { at: o, color: '#ee7d17' }, 12); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = .01 + .05 * Math.sqrt(i / 46), y = .1 + (i % 5) * .016; load.add(new THREE.OctahedronGeometry(.022, 0), { at: [.09 + Math.cos(a) * r, y + .05 - r * .4, -.24 + Math.sin(a) * r], rot: [a, a * 2, 0], scale: [1, .28, .6], color: i % 3 ? '#3f8f3a' : '#59a94a' }); } load.cyl(.03, .02, .14, 7, { at: [.09, .04, -.24], color: '#4f8a3a' }).box(.1, .02, .2, { at: [.1, .07, -.33], rot: [.5, 0, .1], color: '#ece8dc' }); M(load.build(), soft, this.front);
    this.wheelF = M(wheel(), steel, this.front); this.wheelF.position.set(0, -.585, -.255);
    this.lamp = new THREE.SpotLight('#ffe2b0', 0, 38, .5, .7, 1.3); this.lamp.position.set(0, -.05, -.5); this.lamp.target.position.set(0, -1.6, -8); this.front.add(this.lamp, this.lamp.target);
    this.buildRider(soft, M);
  }
  buildRider(mat, M) {
    const r = this.rider = new THREE.Group(); this.body.add(r); const J = '#e8e1d3', S = '#a56f4c', P = '#2f3d4f';
    const b = new Shape().tube([[0, 1, .2], [0, 1.2, .13], [0, 1.44, -.01]], .125, { color: J }).ball(.15, { at: [0, 1.02, .2], color: P, scale: [1.1, .8, 1] }).ball(.155, { at: [0, 1.38, .02], color: J, scale: [1.3, .85, .85] }, 14).cyl(.045, .05, .1, 10, { at: [0, 1.52, -.035], color: S }).ball(.1, { at: [0, 1.63, -.05], color: S, scale: [.9, 1.12, 1] }, 16).ball(.108, { at: [0, 1.665, -.035], color: '#1d1714', scale: [.94, .95, 1] }, 14).cyl(.1, .106, .075, 20, { at: [0, 1.735, -.03], color: '#b3261f' }).ball(.03, { at: [0, 1.64, -.155], color: S }, 6); M(b.build(), mat, r);
    const limb = (l, r1, r2, c, ex) => { const s = new Shape().cyl(r2, r1, l, 10, { at: [0, l / 2, 0], color: c }).ball(r1 * 1.02, { color: c }).ball(r2, { at: [0, l, 0], color: c }); ex?.(s); return M(s.build(), mat, r); };
    this.limbs = [-1, 1].map(s => ({ s, thigh: limb(.42, .078, .056, P), shin: limb(.42, .055, .04, P, q => q.box(.085, .07, .24, { at: [0, .45, .05], color: '#f1efe8' })), up: limb(.28, .052, .042, J), fore: limb(.27, .04, .03, S, q => q.ball(.04, { at: [0, .28, 0], color: S })) }));
  }
  bones(A, B, la, lb, bend, m1, m2) { // two-bone reach from A to B, elbow or knee towards `bend`
    const d = V1.subVectors(B, A), L = Math.min(d.length(), la + lb - .001), a = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - a * a)); d.normalize(); const n = V2.copy(bend).addScaledVector(d, -bend.dot(d)).normalize(), K = V3.copy(A).addScaledVector(d, a).addScaledVector(n, h);
    m1.position.copy(A); m1.quaternion.setFromUnitVectors(UP, V4.subVectors(K, A).normalize()); m2.position.copy(K); m2.quaternion.setFromUnitVectors(UP, V4.subVectors(B, K).normalize());
  }
  /** input: {go: -1..1, turn: -1..1, sprint} */
  update(dt, input, audio) {
    const top = input.sprint ? 12.5 : 8, go = input.go; let v = this.v;
    if (go > 0) v += (v < top ? 3.4 * (1 - v / (top * 1.12)) + .5 : -1.2) * go * dt; else if (go < 0) v += (v > .3 ? -9 : -1.6) * dt; else v -= Math.sign(v) * Math.min(Math.abs(v), (.35 + .012 * v * v) * dt);
    v = Math.max(-1.6, Math.min(13, v)); const lim = .62 / (1 + Math.abs(v) * .16), k = 1 - Math.exp(-dt * 6); this.steer += (input.turn * lim - this.steer) * k;
    const turn = v * Math.tan(this.steer) / 1.02 * (Math.abs(v) < 1 ? 1.4 : 1); this.yaw += turn * dt; this.lean += (Math.atan(v * turn / 9.8) * .75 - this.lean) * (1 - Math.exp(-dt * 7));
    const n = Math.ceil(Math.abs(v) * dt / .25) || 1; let hit = 0;
    for (let i = 0; i < n; i++) { this.x += Math.sin(this.yaw) * v * dt / n; this.z -= Math.cos(this.yaw) * v * dt / n; hit = Math.max(hit, this.collide()); }
    if (hit) { const loss = hit * Math.min(1, 6 * dt + (hit > .75 ? .7 : .05)); if (hit > .7 && v > 3) { this.bump = .5; audio?.thud(v); } v *= 1 - loss; }
    const [x0, z0, x1, z1] = this.city.bounds; this.x = Math.max(x0 + 40, Math.min(x1 - 40, this.x)); this.z = Math.max(z0 + 40, Math.min(z1 - 40, this.z));
    this.dist += Math.abs(v) * dt; this.v = v; this.spin -= v * dt / .335; this.pedal = go > 0 && v > -.1; if (this.pedal) this.crank -= Math.max(1.5, v * 1.05) * dt; this.bump *= Math.exp(-dt * 6); this.pose();
  }
  collide(R = .42) { // returns how head-on the contact was, 0 to 1
    let hit = 0; for (let k = 0; k < 2; k++) { let best = null, D = 0; this.city.solid.near(this.x, this.z, 1.6, s => { const c = closest(this.x, this.z, s[0], s[1], s[2], s[3]), p = R + s[4] - c.d; if (p > D) { D = p; best = c; } }); if (!best) break; const nx = (this.x - best.x) / (best.d || 1), nz = (this.z - best.z) / (best.d || 1); this.x += nx * D; this.z += nz * D; hit = Math.max(hit, Math.abs(nx * Math.sin(this.yaw) - nz * Math.cos(this.yaw))); } return hit;
  }
  pose() {
    this.group.position.set(this.x, 0, this.z); this.group.rotation.y = -this.yaw; this.body.rotation.z = -this.lean; this.front.rotation.y = -this.steer * 1.15; this.rear.rotation.x = this.wheelF.rotation.x = this.spin; this.cranks.rotation.x = this.crank;
    if (!this.rider.visible) return; const c = Math.cos(this.steer * 1.15), q = Math.sin(this.steer * 1.15);
    for (const l of this.limbs) { const a = this.crank, y = .17 * l.s; A.set(.075 * l.s, 1, .19); B.set(.12 * l.s, .3 + y * Math.cos(a) + .08, .02 + y * Math.sin(a) + .03); this.bones(A, B, .42, .42, KNEE, l.thigh, l.shin); l.shin.quaternion.multiply(FLIP); const hx = .3 * l.s, hz = .17; A.set(.19 * l.s, 1.41, .02); B.set(hx * c + hz * q, 1.045, -.335 - hx * q + hz * c); this.bones(A, B, .28, .27, ELB.set(l.s, -.6, .4), l.up, l.fore); }
  }
}
const V = THREE.Vector3, V1 = new V(), V2 = new V(), V3 = new V(), V4 = new V(), A = new V(), B = new V(), UP = new V(0, 1, 0), KNEE = new V(0, .3, -1), ELB = new V(), FLIP = new THREE.Quaternion().setFromAxisAngle(UP, PI);
