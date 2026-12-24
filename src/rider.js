// The rider: a skinned body whose hands really hold the grips. Bones are posed directly, in the bicycle's space.
import * as THREE from 'three';
import { grip } from './bike.js';
const { Vector3: V, Quaternion: Q, Matrix4: M4 } = THREE, X = new V(1, 0, 0), rad = Math.PI / 180;

export class Rider {
  constructor(p, bike) {
    const g = p.lods[0]; this.group = new THREE.Group(); bike.body.add(this.group); this.J = p.joints.map(j => new V(...j)); this.par = p.parent; this.ix = Object.fromEntries(p.bones.map((b, i) => [b, i]));
    const bones = p.bones.map(() => new THREE.Bone()); this.group.add(...bones); this.bones = bones; this.R = bones.map(() => new Q()); this.P = this.J.map(j => j.clone());
    p.map.anisotropy = 8; const mat = new THREE.MeshStandardMaterial({ map: p.map, roughness: .62, alphaTest: .4, side: THREE.DoubleSide }), m = new THREE.SkinnedMesh(g, mat); m.bind(new THREE.Skeleton(bones, this.J.map(j => new M4().makeTranslation(-j.x, -j.y, -j.z))), new M4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.renderOrder = 11; this.group.add(m); this.mesh = m;
    // how each hand is built: knuckles, across the palm, palm side
    this.hand = [-1, 1].map(s => { const L = s < 0 ? 'L' : 'R', j = n => this.J[this.ix[n + L]], H = j('hand'), d = new V().subVectors(j('f31'), H), len = d.length(); d.normalize(); const a = new V().subVectors(j('f21'), j('f51')); a.addScaledVector(d, -a.dot(d)).normalize(); const n = new V().crossVectors(a, d), curl = new V().subVectors(j('f33'), j('f31')).normalize().sub(d), sg = Math.sign(n.dot(curl)); n.multiplyScalar(sg); return { L, s, sg, d, a, n, len, m: new Q().setFromRotationMatrix(new M4().makeBasis(a, d, new V().crossVectors(a, d))).invert() }; });
    this.look = 0;
  }
  set(b, r, p) { const i = this.ix[b]; this.R[i].copy(r); if (p) this.P[i].copy(p); else { const q = this.par[i]; this.P[i].subVectors(this.J[i], this.J[q]).applyQuaternion(this.R[q]).add(this.P[q]); } return this.P[i]; }
  aim(b, child, from, to, twist) { const d0 = v1.subVectors(this.J[this.ix[child]], this.J[this.ix[b]]).normalize(), d = v2.subVectors(to, from).normalize(), q = new Q().setFromUnitVectors(d0, d); if (twist) { const t = q1.copy(twist).multiply(q2.copy(q).invert()), k = t.x * d.x + t.y * d.y + t.z * d.z; let w = 2 * Math.atan2(k, t.w); if (w > Math.PI) w -= 2 * Math.PI; if (w < -Math.PI) w += 2 * Math.PI; q.premultiply(q2.setFromAxisAngle(d, w * .62)); } return q; }
  len(a, b) { return this.J[this.ix[a]].distanceTo(this.J[this.ix[b]]); }
  /** Where the middle joint goes when a two-part limb reaches from A to B. */
  joint(A, B, la, lb, bend) { const d = v1.subVectors(B, A), L = Math.min(d.length(), la + lb - .002), a = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - a * a)); d.normalize(); const n = v2.copy(bend).addScaledVector(d, -bend.dot(d)).normalize(); return new V().copy(A).addScaledVector(d, a).addScaledVector(n, h); }
  pose(b, dt) {
    const first = b.first, sway = Math.sin(b.crank) * .02 * (b.pedal ? 1 : 0), breath = Math.sin(b.clock * 1.7) * .4, sit = -b.brake * 3 + breath, st = -b.steer * 1.15, r = (x, y = 0, z = 0) => new Q().setFromEuler(e1.set(x * rad, y * rad, z * rad, 'YXZ'));
    this.set('hips', r(-14, 0, sway * 80), v3.set(sway * .4, 1.085, .235)); this.set('spine', r(-20 + sit * .3, 0, sway * 40)); this.set('chest', r(-24 + sit * .6, st * 8, 0)); this.set('neck', r(-14, st * 14, 0)); this.set('head', r(-3, st * 26, b.lean * 30));
    for (const h of this.hand) {
      const { L, s } = h; // legs: heel over the pedal
      const hip = this.set('uleg' + L, r(0)), a = b.crank, ped = v4.set(.137 * s, .3 + .17 * s * Math.cos(a), .02 + .17 * s * Math.sin(a)), tilt = r(-10 - 14 * s * Math.sin(a) * 1), an = new V().subVectors(this.J[this.ix['foot' + L]], this.J[this.ix['toe' + L]]).applyQuaternion(tilt).add(ped).add(v3.set(0, .052, 0)); an.x = .125 * s;
      const kn = this.joint(hip, an, this.len('uleg' + L, 'lleg' + L), this.len('lleg' + L, 'foot' + L), v5.set(.12 * s, .5, -1)); this.set('uleg' + L, this.aim('uleg' + L, 'lleg' + L, hip, kn)); this.set('lleg' + L, this.aim('lleg' + L, 'foot' + L, kn, an)); this.set('foot' + L, tilt); this.set('toe' + L, tilt);
      // hand: palm on the grip, fingers wrapped round it, two of them ready on the brake
      const T = p => p.applyAxisAngle(Y, st).add(O), c = T(grip(s, .56)), g = T(grip(s, 1)).sub(T(grip(s, 0))).normalize(), ac = new V().copy(g).negate(), d = new V(g.z * s, 0, -g.x * s).normalize(); d.addScaledVector(ac, -d.dot(ac)).normalize(); d.applyAxisAngle(ac, .34 * s);
      const n = new V().crossVectors(ac, d), Rh = new Q().setFromRotationMatrix(m1.makeBasis(ac, d, n)).multiply(h.m), pn = n.clone().multiplyScalar(h.sg), wrist = new V().copy(c).addScaledVector(d, -h.len * .94).addScaledVector(pn, -.031);
      const ax = new V().crossVectors(d, pn).normalize(), clav = this.set('clav' + L, this.R[this.ix.chest]); let sh = this.set('uarm' + L, r(0)).clone();
      const lu = this.len('uarm' + L, 'farm' + L), lf = this.len('farm' + L, 'hand' + L); let el;
      if (first) { el = new V(.05 * s, -.075, lf).normalize().multiplyScalar(lf).add(wrist); sh.set(.2 * s, 1.36, .4); } else el = this.joint(sh, wrist, lu, lf, v5.set(.9 * s, -.8, .35));
      const Ru = this.aim('uarm' + L, 'farm' + L, sh, el), Rf = this.aim('farm' + L, 'hand' + L, el, wrist, Rh); if (first) sh = v3.subVectors(this.J[this.ix['uarm' + L]], this.J[this.ix['farm' + L]]).applyQuaternion(Ru).add(el); this.set('uarm' + L, Ru, sh); this.set('farm' + L, Rf, el); this.set('hand' + L, Rh, wrist);
      for (let f = 2; f <= 5; f++) { const lift = f < 4 ? 1 - b.brake : 0, C = f < 4 ? [38 - 20 * lift, 92 - 40 * lift, 135 - 62 * lift] : [44, 108, 152]; for (let j = 1; j < 4; j++) this.set(`f${f}${j}${L}`, q3.setFromAxisAngle(ax, C[j - 1] * rad).multiply(Rh)); }
      // thumb: under the bar, towards the fingers
      const t0 = v1.subVectors(this.J[this.ix['f13' + L]], this.J[this.ix['f11' + L]]).applyQuaternion(Rh).normalize(), want = [[.35, .62, .7], [.2, .95, .55], [-.35, .95, .35]]; for (let j = 1; j < 4; j++) { const w = want[j - 1], dir = v2.set(0, 0, 0).addScaledVector(ac, w[0]).addScaledVector(d, w[1]).addScaledVector(pn, w[2]).normalize(); this.set(`f1${j}${L}`, q3.setFromUnitVectors(t0, dir).multiply(Rh)); }
    }
    if (first) for (const n of ['spine', 'chest', 'neck', 'head', 'clavL', 'clavR']) { const o = this.bones[this.ix[n]]; o.scale.setScalar(1e-4); this.P[this.ix[n]].set(0, 1.35, .75); } else if (this.was) for (const o of this.bones) o.scale.setScalar(1); this.was = first;
    this.bones.forEach((o, i) => { o.position.copy(this.P[i]); o.quaternion.copy(this.R[i]); });
  }
}
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), e1 = new THREE.Euler(), m1 = new M4(), Y = new V(0, 1, 0), O = new V(0, .92, -.335);
