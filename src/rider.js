// The rider: a skinned body whose hands really hold the grips. Bones are posed directly, in the bicycle's space.
import * as THREE from 'three';
import { grip } from './bike.js';
import { clothGLSL } from './people.js';
const { Vector3: V, Quaternion: Q, Matrix4: M4 } = THREE, X = new V(1, 0, 0), rad = Math.PI / 180;

export class Rider {
  constructor(p, bike, cloth) {
    const g = p.lods[0]; this.group = new THREE.Group(); bike.body.add(this.group); this.J = p.joints.map(j => new V(...j)); this.par = p.parent; this.ix = Object.fromEntries(p.bones.map((b, i) => [b, i]));
    const bones = p.bones.map(() => new THREE.Bone()); this.group.add(...bones); this.bones = bones; this.R = bones.map(() => new Q()); this.P = this.J.map(j => j.clone());
    p.map.anisotropy = 8; const mat = new THREE.MeshStandardMaterial({ map: p.map, roughness: .62, alphaTest: .4, side: THREE.DoubleSide }), m = new THREE.SkinnedMesh(g, mat); m.bind(new THREE.Skeleton(bones, this.J.map(j => new M4().makeTranslation(-j.x, -j.y, -j.z))), new M4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.renderOrder = 11; this.group.add(m); this.mesh = m;
    if (cloth) this.dress(cloth, m, p);
    // how each hand is built: knuckles, across the palm, palm side
    this.hand = [-1, 1].map(s => { const L = s < 0 ? 'L' : 'R', j = n => this.J[this.ix[n + L]], H = j('hand'), d = new V().subVectors(j('f31'), H), len = d.length(); d.normalize(); const a = new V().subVectors(j('f21'), j('f51')); a.addScaledVector(d, -a.dot(d)).normalize(); const n = new V().crossVectors(a, d), curl = new V().subVectors(j('f33'), j('f31')).normalize().sub(d), sg = Math.sign(n.dot(curl)); n.multiplyScalar(sg); return { L, s, sg, d, a, n, len, m: new Q().setFromRotationMatrix(new M4().makeBasis(a, d, new V().crossVectors(a, d))).invert() }; });
    this.look = 0;
    this.frame = bike.body;
  }
  /** Swaps the painted-on shirt and trousers for the simulated ones. */
  dress(c, body, p) {
    const g0 = body.geometry, t = g0.attributes.aTint.array, I = g0.index.array, keep = []; for (let i = 0; i < I.length; i += 3) if (!(t[I[i]] > 0)) keep.push(I[i], I[i + 1], I[i + 2]); const bare = new THREE.BufferGeometry(); for (const k in g0.attributes) bare.setAttribute(k, g0.attributes[k]); bare.setIndex(keep); bare.boundingSphere = g0.boundingSphere; body.geometry = bare;
    const g = new THREE.BufferGeometry(), n = c.pos.length / 3; g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(c.pos, v => v / 8192), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(.577), 3)); g.setAttribute('uv', new THREE.BufferAttribute(c.uv, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(c.bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(c.wgt, 4, true)); g.setAttribute('aRef', new THREE.BufferAttribute(Float32Array.from(c.ref), 1)); g.setIndex(new THREE.BufferAttribute(c.idx, 1)); g.boundingSphere = g0.boundingSphere;
    const split = c.ref.reduce((a, r, i) => c.pos[i * 3 + 1] / 8192 > 1.3 && r > a ? r : a, 0), u = this.wind = { value: new THREE.Vector3(0, 0, 1) }, m = new THREE.MeshStandardMaterial({ map: p.map, roughness: .9, side: THREE.DoubleSide, envMapIntensity: .7 });
    const patch = depth => s => { s.uniforms.tCloth = { value: c.tex }; s.uniforms.uLim = { value: c.lim / 127 }; s.uniforms.uWind = u; s.vertexShader = 'uniform sampler2D tCloth;uniform float uLim;uniform vec3 uWind;attribute float aRef;vec3 strayed,facing;\n' + (depth ? s.vertexShader : s.vertexShader.replace('#include <beginnormal_vertex>', clothGLSL(c, `aRef>${split}.5?uWind.x:uWind.y`, 'uWind.z') + '\nvec3 objectNormal=facing;')).replace('#include <begin_vertex>', (depth ? clothGLSL(c, `aRef>${split}.5?uWind.x:uWind.y`, 'uWind.z') : '') + '\nvec3 transformed=position+strayed;');
      if (!depth) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `{vec2 q=vMapUv*vec2(560.,560.);float f=1.-smoothstep(.15,.6,max(fwidth(q.x),fwidth(q.y)));normal=normalize(normal+f*.16*vec3(sin(q.x*6.283+q.y*3.14),cos(q.y*6.283),0.));}`); }; // the weave
    m.onBeforeCompile = patch(false); m.customProgramCacheKey = () => 'cloth'; const q = new THREE.SkinnedMesh(g, m); q.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); q.customDepthMaterial.onBeforeCompile = patch(true); q.customDepthMaterial.customProgramCacheKey = () => 'clothDepth'; q.bind(body.skeleton, new M4()); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.renderOrder = 11; this.group.add(q); this.flap = 0;
  }
  set(b, r, p) { const i = this.ix[b]; this.R[i].copy(r); if (p) this.P[i].copy(p); else { const q = this.par[i]; this.P[i].subVectors(this.J[i], this.J[q]).applyQuaternion(this.R[q]).add(this.P[q]); } return this.P[i]; }
  aim(b, child, from, to, twist) { const d0 = v1.subVectors(this.J[this.ix[child]], this.J[this.ix[b]]).normalize(), d = v2.subVectors(to, from).normalize(), q = new Q().setFromUnitVectors(d0, d); if (twist) { const t = q1.copy(twist).multiply(q2.copy(q).invert()), k = t.x * d.x + t.y * d.y + t.z * d.z; let w = 2 * Math.atan2(k, t.w); if (w > Math.PI) w -= 2 * Math.PI; if (w < -Math.PI) w += 2 * Math.PI; q.premultiply(q2.setFromAxisAngle(d, w * .62)); } return q; }
  len(a, b) { return this.J[this.ix[a]].distanceTo(this.J[this.ix[b]]); }
  /** Where the middle joint goes when a two-part limb reaches from A to B. */
  joint(A, B, la, lb, bend) { const d = v1.subVectors(B, A), L = Math.min(d.length(), la + lb - .002), a = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - a * a)); d.normalize(); const n = v2.copy(bend).addScaledVector(d, -bend.dot(d)).normalize(); return new V().copy(A).addScaledVector(d, a).addScaledVector(n, h); }
  // Left foot stays over the front truck. The pushing leg sweeps back along
  // the ground, lifts at the heel and recovers above the trailing truck.
  skate(b,r) {
    const hit=b.impact, brace=hit?.brace||0, catchFoot=hit?.catch||0;
    const sway=hit?.sway||0, pitch=hit?.pitch||0;
    // Keep a foot over the front truck. The free leg checks a stumble
    // while the arms swing out to rebalance the upper body.
    const k=b.kick, weight=b.kickWeight*(1-catchFoot), tilt=b.lean, brake=b.brake;
    const push=Math.cos((k-.13)*2*Math.PI)*weight;
    const compress=weight*(.5+.5*Math.sin((k-.08)*2*Math.PI));
    const turn=-47+Math.max(weight,catchFoot)*37+tilt*35;
    this.set('hips',r(-8+pitch*9,turn,-tilt*50-sway*10),
      new V(.014-tilt*.22+.057*sway+.041*catchFoot,.992-.073*compress-.07*brake-.13*brace-.052*catchFoot,.04-weight*.101+pitch*.072));
    this.set('spine',r(-12+pitch*16-brace*8,turn*.79,-sway*20));
    this.set('chest',r(-17-weight*7+pitch*19-brace*6,turn*.61+sway*18,-tilt*90-sway*24));
    this.set('neck',r(-7+pitch*10,-16,-sway*13));
    this.set('head',r(-3,-8-b.steer*49+sway*21,tilt*67-sway*8));
    for(const {s,L} of this.hand) {
      const lifted=s>0 && (k>.51||k<.14) ? weight*Math.sin(Math.PI*((k+.49)%1)/.63) : 0;
      const hip=this.set('uleg'+L,r(0));
      const reach=Math.min(1,weight+brake);
      const an=s<0 ? new V(-.026,.19,-.144) :
        new V(.034+.228*reach,.189-.095*reach+.143*lifted,.28-.128*weight-.225*push);
      if(s>0 && catchFoot) an.lerp(v3.set(.34,.094,.1+.11*pitch),catchFoot);
      // Knees open independently. Spread the hip rotation through each
      // thigh and shin instead of twisting the entire leg at the ankle.
      const bend=s<0?.12-.39*reach:.85-.4*reach;
      const kn=this.joint(hip,an,this.len('uleg'+L,'lleg'+L),this.len('lleg'+L,'foot'+L),v5.set(bend,.1,-.82));
      const shoe=r(-4-lifted*18,s<0?-27*(1-weight):-67*(1-reach)*(1-catchFoot),0);
      this.set('uleg'+L,this.aim('uleg'+L,'lleg'+L,hip,kn,this.R[this.ix.hips]));
      this.set('lleg'+L,this.aim('lleg'+L,'foot'+L,kn,an,shoe));
      this.set('foot'+L,shoe);
      this.set('toe'+L,shoe);
      this.set('clav'+L,this.R[this.ix.chest]);
      const sh=this.set('uarm'+L,r(0));
      const wrist=sh.clone().add(new V(s*(.29+Math.abs(tilt)*1.5)-tilt*.6,-.49+Math.abs(tilt)*1.5,s*(.16-push*.29)-.06));
      if(hit) {
        wrist.x+=s*.27*brace-.1*sway;
        wrist.y+=.46*brace-.12*s*sway;
        wrist.z+=.28*pitch;
        wrist.sub(sh).clampLength(0,this.len('uarm'+L,'farm'+L)+this.len('farm'+L,'hand'+L)-.012).add(sh);
      }
      const el=this.joint(sh,wrist,this.len('uarm'+L,'farm'+L),this.len('farm'+L,'hand'+L),v5.set(s,-.5,.9));
      this.set('uarm'+L,this.aim('uarm'+L,'farm'+L,sh,el));
      const lower=this.aim('farm'+L,'hand'+L,el,wrist);
      this.set('farm'+L,lower);
      this.set('hand'+L,lower);
      for(let f=1;f<=5;f++)for(let j=1;j<=3;j++)this.set('f'+f+j+L,lower);
    }
  }
  // Solve the planted ankle in ground space. The tyre contact line is the
  // frame's roll pivot, so a fixed local ankle would sink below the road.
  support(b,s,down,an,tilt,r) {
    const h=b.impact;
    const wide=h?.support===s && h.force>0;
    const step=wide ? h.force*(1-h.recover) : 0;
    let x=s*(.285+.146*step), z=.096-.103*step;
    const frame=this.frame.parent;
    if(wide && frame && h.age<.67) {
      // Hold the shoe through the first weight transfer. A short shuffle
      // brings it back under the rider as the machine comes upright.
      const yaw=-frame.rotation.y, c=Math.cos(yaw), k=Math.sin(yaw);
      if(!h.anchor && down>.98) h.anchor={
        x:frame.position.x+c*x-k*z,z:frame.position.z+k*x+c*z
      };
      if(h.anchor) {
        const a=h.anchor.x-frame.position.x, d=h.anchor.z-frame.position.z;
        const hold=(1-h.recover)*down;
        x+=Math.max(-.085,Math.min(.085,a*c+d*k-x))*hold;
        z+=Math.max(-.116,Math.min(.116,d*c-a*k-z))*hold;
      }
    }
    const lift=wide ? .05*4*h.recover*(1-h.recover)*h.force : 0;
    const level=q1.copy(this.frame.quaternion).invert();
    const ankle=v3.set(x,.093+lift-(b.h||0),z).applyQuaternion(level);
    an.lerp(ankle,down);
    tilt.slerp(level.multiply(r(-4,-10*s,3*s)),down);
  }
  pose(b, dt) {
    if (this.wind) { this.flap += dt * (.22 + Math.min(1.5, Math.abs(b.v) * .17)); this.wind.value.set(b.crank / 6.28318530718, this.flap, b.vehicle==='skateboard'?.25:1); }
    // Rise out of the saddle on hard efforts, then settle back while braking.
    this.attack = (this.attack || 0) + ((b.sprinting ? 1 : 0) - (this.attack || 0)) * (1 - Math.exp(-dt * 6));
    const effort = this.attack, push = effort * Math.sin(b.crank);
    const hit=b.impact, brace=hit?.brace||0, shift=hit?.sway||0;
    // The heels and bars limit backward travel more than a forward fold.
    const pitch=hit?.pitch>0 ? hit.pitch*.54*(1-.75*Math.abs(b.steer)) : hit?.pitch||0;
    const first = b.first, sway = Math.sin(b.crank) * .02 * (b.effort || 0) + push * .026, breath = Math.sin(b.clock * 1.7) * .4, sit = b.brake * 5 + breath - effort * 9, st = -b.steer * 1.15, r = (x, y = 0, z = 0) => new Q().setFromEuler(e1.set(x * rad, y * rad, z * rad, 'YXZ'));
    if(b.vehicle==='skateboard')this.skate(b,r);
    else {
    const moto=b.vehicle==='motorbike';
    const foot=b.supportFoot||-1;
    let left=foot<0 ? b.plant||0 : 0, right=foot>0 ? b.plant||0 : 0;
    if(hit) {
      if(hit.support!==hit.from) {
        // The leg that was already down carries the bike until the other
        // foot has reached the road. Never pop to the default leg at rest.
        const prev=hit.wasDown*(1-THREE.MathUtils.smoothstep(hit.age,.23,.42));
        const rest=(b.plant||0)*hit.recover;
        left=hit.from<0 ? prev+left*hit.recover : foot<0 ? rest : 0;
        right=hit.from>0 ? prev+right*hit.recover : foot>0 ? rest : 0;
      }
      if(hit.support<0) left=Math.max(left,hit.catch);
      else right=Math.max(right,hit.catch);
    }
    const plant=Math.max(left,right), stagger=hit?.stagger||0;
    // The saddle limits hip travel on the motorcycle. The spine and
    // elbows take up the motion while both grips remain in bike space.
    this.set('hips',r(-14+pitch*6,shift*6,sway*80-shift*8),
      v3.set(sway*.4+(right-left)*.055+shift*(moto?.02:.047),
        (moto?.975:1.085)-plant*(moto?.021:.128)+effort*.048-Math.abs(push)*.012-brace*(moto?.009:.029)-stagger*(moto?.009:.034),
        (moto?.27:.235)-plant*(moto?.045:.20)-effort*.065+b.brake*.032+pitch*(moto?.028:.061)));
    this.set('spine',r(-20+sit*.3+pitch*14-brace*5,shift*7,sway*40-shift*15));
    this.set('chest',r(-24+sit*.6+pitch*18-brace*6,st*19+shift*12,-shift*19));
    this.set('neck',r(-14+pitch*11-brace*4,st*14+shift*9,-shift*10));
    this.set('head',r(-3+b.brake*2-effort*3+(hit?.nod||0)*13,st*26+b.lean*17+shift*18,b.lean*30-shift*8));
    for (const h of this.hand) {
      const { L, s } = h; // legs: heel over the pedal
      const hip = this.set('uleg' + L, r(0)), a = b.crank, ped = v4.set(.137 * s, .3 + .17 * s * Math.cos(a), .02 + .17 * s * Math.sin(a)), tilt = r(-10 - 14 * s * Math.sin(a) * 1), an = new V().subVectors(this.J[this.ix['foot' + L]], this.J[this.ix['toe' + L]]).applyQuaternion(tilt).add(ped).add(v3.set(0, .052, 0)); an.x = .125 * s;
      if(moto) {
        an.set(.195*s,.41,.122);
        tilt.copy(r(-7,-s*6));
      }
      const down=s<0 ? left : right;
      if(down>0) this.support(b,s,down,an,tilt,r);
      const kn = this.joint(hip, an, this.len('uleg' + L, 'lleg' + L), this.len('lleg' + L, 'foot' + L), v5.set(.12 * s, .5, -1)); this.set('uleg' + L, this.aim('uleg' + L, 'lleg' + L, hip, kn)); this.set('lleg' + L, this.aim('lleg' + L, 'foot' + L, kn, an)); this.set('foot' + L, tilt); this.set('toe' + L, tilt);
      // hand: palm on the grip, fingers wrapped round it, two of them ready on the brake
      const T = p => p.applyAxisAngle(Y, st).add(O), c = T(grip(s, .56)), g = T(grip(s, 1)).sub(T(grip(s, 0))).normalize(), ac = new V().copy(g).negate(), d = new V(g.z * s, 0, -g.x * s).normalize(); d.addScaledVector(ac, -d.dot(ac)).normalize(); d.applyAxisAngle(ac, .34 * s);
      const n = new V().crossVectors(ac, d), Rh = new Q().setFromRotationMatrix(m1.makeBasis(ac, d, n)).multiply(h.m), pn = n.clone().multiplyScalar(h.sg), wrist = new V().copy(c).addScaledVector(d, -h.len * .94).addScaledVector(pn, -.031);
      const ax = new V().crossVectors(d, pn).normalize(), clav = this.set('clav' + L, this.R[this.ix.chest]); let sh = this.set('uarm' + L, r(0)).clone();
      const lu = this.len('uarm' + L, 'farm' + L), lf = this.len('farm' + L, 'hand' + L); let el;
      // A hard turn plus a shove from behind can put the far grip beyond
      // the elbow's reach. Roll that shoulder forward around the clavicle.
      if(!first && sh.distanceToSquared(wrist)>(lu+lf-.002)**2) {
        const length=this.len('clav'+L,'uarm'+L);
        // At full steering lock let the shoulder girdle slide forward
        // the final centimetres instead of stretching the forearm.
        const palm=v5.subVectors(wrist,clav);
        const extra=palm.length()-(length+lu+lf-.004);
        if(extra>0) clav.addScaledVector(palm.normalize(),extra);
        sh.copy(this.joint(clav,wrist,length,lu+lf-.002,v5.subVectors(sh,clav)));
        this.set('clav'+L,this.aim('clav'+L,'uarm'+L,clav,sh,this.R[this.ix.chest]),clav);
      }
      if (first) { el = new V((.05+.14*brace)*s+.05*shift, -.075-.1*brace, lf+.07*pitch).normalize().multiplyScalar(lf).add(wrist); sh.set(.2 * s, 1.36, .4); } else el = this.joint(sh, wrist, lu, lf, v5.set((.9+.43*brace)*s, -.8+.32*brace, .35));
      const Ru = this.aim('uarm' + L, 'farm' + L, sh, el), Rf = this.aim('farm' + L, 'hand' + L, el, wrist, Rh); if (first) sh = v3.subVectors(this.J[this.ix['uarm' + L]], this.J[this.ix['farm' + L]]).applyQuaternion(Ru).add(el); this.set('uarm' + L, Ru, sh); this.set('farm' + L, Rf, el); this.set('hand' + L, Rh, wrist);
      for (let f = 2; f <= 5; f++) { const lift = f < 4 ? 1 - Math.max(b.brake,brace) : 0, C = f < 4 ? [38 - 20 * lift, 92 - 40 * lift, 135 - 62 * lift] : [44, 108, 152]; for (let j = 1; j < 4; j++) this.set(`f${f}${j}${L}`, q3.setFromAxisAngle(ax, C[j - 1] * rad).multiply(Rh)); }
      // thumb: under the bar, towards the fingers
      const t0 = v1.subVectors(this.J[this.ix['f13' + L]], this.J[this.ix['f11' + L]]).applyQuaternion(Rh).normalize(), want = [[.35, .62, .7], [.2, .95, .55], [-.35, .95, .35]]; for (let j = 1; j < 4; j++) { const w = want[j - 1], dir = v2.set(0, 0, 0).addScaledVector(ac, w[0]).addScaledVector(d, w[1]).addScaledVector(pn, w[2]).normalize(); this.set(`f1${j}${L}`, q3.setFromUnitVectors(t0, dir).multiply(Rh)); }
    }
    }
    if (first) for (const n of ['spine', 'chest', 'neck', 'head', 'clavL', 'clavR']) { const o = this.bones[this.ix[n]]; o.scale.setScalar(1e-4); this.P[this.ix[n]].set(0, 1.35, .75); } else if (this.was) for (const o of this.bones) o.scale.setScalar(1); this.was = first;
    this.bones.forEach((o, i) => { o.position.copy(this.P[i]); o.quaternion.copy(this.R[i]); });
  }
}
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), e1 = new THREE.Euler(), m1 = new M4(), Y = new V(0, 1, 0), O = new V(0, .92, -.335);
