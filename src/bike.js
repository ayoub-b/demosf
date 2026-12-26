// The bicycle, its rider, and how they move.
import * as THREE from 'three';
import { drive as driveVehicle, collideCart } from './drive.js';
import { beginRide } from './impact.js';
import { drivetrain } from './air.js';
import { Shape } from './kit.js';
import { closest } from './city.js';
const PI = Math.PI, FRAME = '#123f86';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3();

/** Points along the grip, in the space of the handlebar: s = -1 left, 1 right; t = 0 inner end, 1 outer end. */
export const grip = (s, t, out = new THREE.Vector3()) => out.set(s * (.215 + .125 * t), .15 - .012 * t, -.012 + .062 * t);

function wheel(hub) {
  const rub = new Shape(), met = new Shape(), ax = [0, PI / 2, 0]; rub.torus(.33, .0205, { rot: ax, color: '#1b1a19' }, 12, 72); for (const s of [-1, 1]) rub.torus(.329, .0195, { at: [.0035 * s, 0, 0], rot: ax, color: '#8d6c46' }, 6, 72);
  met.torus(.306, .0125, { rot: ax, color: '#e3e6e7', scale: [1, 1, .9] }, 10, 72).cyl(.02, .02, .085, 18, { rot: [0, 0, PI / 2], color: '#dfe2e3' }).cyl(hub, hub, .05, 20, { rot: [0, 0, PI / 2], color: '#dfe2e3' });
  for (let i = 0; i < 32; i++) { const a = i / 32 * 2 * PI, k = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? .5 : -.5), r = .026; met.tube([[.03 * k, Math.sin(b) * r, Math.cos(b) * r], [0, Math.sin(a) * .3, Math.cos(a) * .3]], .00115, { color: '#f0f2f2' }, 0, 4); }
  met.cyl(.003, .003, .03, 6, { at: [.0, .285, 0], color: '#222' }); return [rub.build(), met.build()];
}
/** A curved mudguard: an arc of channel section, R from the axle. */
function guard(R, from, to, w) {
  const N = 40, M = 8, p = [], ix = []; for (let i = 0; i <= N; i++) { const a = from + (to - from) * i / N; for (let j = 0; j <= M; j++) { const b = (j / M - .5) * 2, r = R - .013 * b * b; p.push(b * w, Math.sin(a) * r, Math.cos(a) * r); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** Joins meshes that move together into one. */
function fuse(list) {
  let n = 0, k = 0; for (const m of list) { const g = m.geometry; n += g.attributes.position.count; k += (g.index || g.attributes.position).count; } const keys = Object.keys(list[0].geometry.attributes).filter(a => list.every(m => m.geometry.attributes[a])), out = new THREE.BufferGeometry(), ix = new (n < 65536 ? Uint16Array : Uint32Array)(k);
  for (const a of keys) { const z = list[0].geometry.attributes[a].itemSize, v = new Float32Array(n * z); let o = 0; for (const m of list) { m.updateMatrix(); const s = m.geometry.attributes[a].clone(); if (a === 'position') s.applyMatrix4(m.matrix); else if (a === 'normal') s.transformDirection(m.matrix); for (let i = 0; i < s.count; i++) for (let j = 0; j < z; j++) v[(o + i) * z + j] = s.getComponent(i, j); o += s.count; } out.setAttribute(a, new THREE.BufferAttribute(v, z)); }
  let o = 0, i = 0; for (const m of list) { const g = m.geometry, c = g.attributes.position.count; if (g.index) for (const q of g.index.array) ix[i++] = q + o; else for (let q = 0; q < c; q++) ix[i++] = q + o; o += c; } out.setIndex(new THREE.BufferAttribute(ix, 1)); const first = list[0]; first.geometry = out; first.position.set(0, 0, 0); for (const m of list) if (m !== first) m.removeFromParent(); return first;
}
/** Wood grain and woven straw, painted once on a small canvas. */
function grain() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${60 + i % 50},${35 + i % 30},20,${.05 + (i % 7) * .025})`; const y = (i * 37.7) % 128; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y + 4 * Math.sin(i), 90, y - 4 * Math.cos(i), 128, y); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

export class Bike {
  constructor(scene, city) {
    this.vehicle='bicycle'; this.city = city; Object.assign(this, { x: 0, z: 0, yaw: 0, v: 0, steer: 0, lean: 0, spin: 0, rearSpin: 0, crank: 0, bump: 0, h: 0, vh: 0, rough: .1, slide: 0, skid: 0, wob: 0, dist: 0, brake: 0, clock: 0 }); this.group = new THREE.Group(); scene.add(this.group);
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), lack = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .45, metalness: .25, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), chrome = std({ roughness: .17, metalness: 1 }), rubber = std({ roughness: .88 }), leather = std({ roughness: .5 }), soft = std({ roughness: .8 }), glass = new THREE.MeshPhysicalMaterial({ roughness: .05, color: '#fff6df', emissive: '#ffdf9a', emissiveIntensity: .15, clearcoat: 1 }); const finish = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), FIN = new Map([[lack, [.45, .25, 1]], [chrome, [.17, 1, 0]], [rubber, [.88, 0, 0]], [leather, [.5, 0, 0]]]); this.shiny = [finish, glass];
    finish.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 aFin;varying vec3 vFin;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin=aFin;'); s.fragmentShader = 'varying vec3 vFin;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFin.y;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=vFin.z;'); }; finish.customProgramCacheKey = () => 'bike';
    const M = (g, m, p) => { const q = new THREE.Mesh(g, m); q.castShadow = true; q.receiveShadow = true; q.renderOrder = 10; p.add(q); return q; };
    this.body = new THREE.Group(); this.group.add(this.body); // leans around the line where the tyres touch the ground
    const f = new Shape(), m = new Shape(), l = new Shape(), t = (a, b, r = .0155, c = FRAME) => f.tube([a, b], r, { color: c }, 0, 16);
    t([0, .85, -.365], [0, .84, .165], .0145); t([0, .755, -.392], [0, .3, .02], .0175); t([0, .9, .19], [0, .3, .02]); for (const s of [-1, 1]) { f.tube([[.035 * s, .3, .05], [.05 * s, .305, .2], [.056 * s, .335, .5]], .0095, { color: FRAME }, 12, 10).tube([[.016 * s, .82, .172], [.045 * s, .6, .32], [.056 * s, .335, .5]], .0078, { color: FRAME }, 12, 10); m.tube([[.06 * s, .335, .5], [.058 * s, .7, .5]], .004, { color: '#dfe2e3' }, 0, 8); }
    t([0, .72, -.402], [0, .915, -.337], .0215); for (const [y, z] of [[.905, -.34], [.73, -.399]]) f.cyl(.0255, .0255, .018, 20, { at: [0, y, z], rot: [.33, 0, 0], color: '#e8c25a' }); f.cyl(.026, .026, .075, 20, { at: [0, .3, .02], rot: [0, 0, PI / 2], color: FRAME }); f.add(guard(.366, .35, 3.25, .027), { at: [0, .335, .5], color: FRAME });
    for (const x of [-.06, 0, .06]) m.box(.008, .008, .42, { at: [x, .705, .5], color: '#dfe2e3' }); for (const z of [.31, .5, .69]) m.box(.13, .008, .008, { at: [0, .705, z], color: '#dfe2e3' }); m.cyl(.0125, .0125, .16, 14, { at: [0, .93, .2], rot: [-.13, 0, 0], color: '#eceeee' });
    // chain wheel and chain
    m.torus(.087, .0045, { at: [.052, .3, .02], rot: [0, PI / 2, 0], color: '#e6e9ea' }, 6, 44); this.star = new THREE.Group(); f.box(.012, .1, .36, { at: [.075, .335, .24], rot: [.05, 0, 0], color: FRAME }).cyl(.05, .05, .012, 24, { at: [.075, .335, .43], rot: [0, 0, PI / 2], color: FRAME }).cyl(.1, .1, .012, 32, { at: [.075, .315, .03], rot: [0, 0, PI / 2], color: FRAME });
    // sprung leather saddle
    const sad = new THREE.SphereGeometry(1, 28, 18), q = sad.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = (z + 1) / 2, w = .022 + .105 * Math.pow(Math.max(0, k), 1.9) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, z), 6))); q.setXYZ(i, x * w, (y > 0 ? y * .03 : y * .045) + .02 * k * k - .012 * x * x, z * .145); } sad.computeVertexNormals(); l.add(sad, { at: [0, 1.0, .2], color: '#7a4524' }); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) m.torus(.018, .0032, { at: [.055 * s, .925 + i * .014, .285], rot: [PI / 2, 0, 0], color: '#dfe2e3' }, 6, 18); m.tube([[.014 * s, .985, .075], [.03 * s, .945, .16], [.05 * s, .945, .28]], .0035, { color: '#dfe2e3' }, 12, 8); m.ball(.006, { at: [.06 * s, 1.012, .32], color: '#d9a441' }, 8); }
    l.box(.045, .05, .025, { at: [0, .765, .715], color: '#a31412' }); M(f.build(), lack, this.body); M(m.build(), chrome, this.body); M(l.build(), leather, this.body);
    const W = p => { const g = new THREE.Group(), [r, k] = wheel(.024); M(r, rubber, g); M(k, chrome, g); p.add(g); return g; }; this.rear = W(this.body); this.rear.position.set(0, .335, .5);
    this.cranks = new THREE.Group(); this.cranks.position.set(0, .3, .02); this.body.add(this.cranks); const c = new Shape(); for (const s of [-1, 1]) c.box(.013, .17, .02, { at: [.085 * s, .085 * s, 0], color: '#e6e9ea' }).cyl(.017, .017, .016, 16, { at: [.085 * s, 0, 0], rot: [0, 0, PI / 2], color: '#e6e9ea' }); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; c.box(.005, .08, .012, { at: [.052, Math.cos(a) * .045, Math.sin(a) * .045], rot: [a, 0, 0], color: '#e6e9ea' }); } M(c.build(), chrome, this.cranks);
    this.pedals = [-1, 1].map(s => { const p = new Shape().box(.085, .022, .07, { color: '#222120' }).box(.09, .006, .078, { color: '#8a8d8f' }), g = M(p.build(), rubber, this.cranks); g.position.set(.137 * s, .17 * s, 0); return g; });
    this.front = new THREE.Group(); this.front.position.set(0, .92, -.335); this.front.rotation.order = 'XYZ'; this.body.add(this.front);
    const h = new Shape(), k = new Shape(), g = new Shape(), wire = new Shape();
    for (const s of [-1, 1]) {
      h.tube([[.038 * s, -.195, -.066], [.047 * s, -.42, -.145], [.052 * s, -.585, -.255]], .0115, { color: FRAME }, 16, 12); const G = [0, .25, .5, .75, 1].map(t => grip(s, t).toArray());
      k.tube([[0, .118, -.012], [.055 * s, .128, -.03], [.12 * s, .152, -.042], [.18 * s, .153, -.028], G[0], G[2], G[4]], .0112, { color: '#eceeee' }, 40, 16);
      g.tube([G[0], G[1], G[2], G[3], G[4]], .0162, { color: '#6b3a1c' }, 16, 20); for (let i = 0; i <= 11; i++) { const p = grip(s, i / 11); g.add(new THREE.TorusGeometry(.0158, .0016, 6, 20), { at: p.toArray(), rot: [0, s * (PI / 2 - .46), 0], color: '#542b13' }); } g.ball(.0178, { at: grip(s, 1).toArray(), color: '#542b13', scale: [.7, 1, 1] }, 14);
      // brake lever, its clamp and cable
      const F = V.set(s * .444, 0, -.896), P = (t, out, y = 0) => grip(s, t).addScaledVector(F, out).add(V4.set(0, y, 0)).toArray(); k.box(.024, .024, .03, { at: P(-.16, .012), rot: [0, s * -.46, 0], color: '#d9dcdd' });
      const lever = new THREE.Group(); lever.position.set(...P(-.12, .028)); this.front.add(lever); const o = V2.set(...P(-.12, .028)).clone(), L = new Shape(); L.tube([[-.12, .028, 0], [.15, .05, -.004], [.5, .055, -.008], [.88, .05, -.01], [1, .056, -.01]].map(([t, u, y]) => V3.set(...P(t, u, y)).sub(o).toArray()), .0046, { color: '#f2f4f4', scale: [1, 1, 1] }, 24, 10); M(L.build(), chrome, lever); (this.levers ??= []).push(lever);
      wire.tube([P(-.18, .03), [.15 * s, .2, -.15], [.05 * s, .14, -.19], [.012 * s, -.1, -.1]], .0026, { color: '#1a1a1a' }, 24, 8);
    }
    h.box(.1, .032, .045, { at: [0, -.195, -.066], color: FRAME }); k.tube([[0, -.19, -.066], [0, .125, -.006]], .0125, { color: '#e6e9ea' }, 0, 16).cyl(.019, .019, .045, 20, { at: [0, .118, -.012], rot: [0, 0, PI / 2], color: '#e6e9ea' }).cyl(.017, .017, .022, 6, { at: [0, .02, -.027], rot: [.33, 0, 0], color: '#d9dcdd' });
    // bell
    k.add(new THREE.SphereGeometry(.027, 28, 12, 0, 2 * PI, 0, PI / 2), { at: [-.135, .172, -.036], color: '#e9b949' }).cyl(.0275, .0275, .004, 28, { at: [-.135, .171, -.036], color: '#c9992f' }).cyl(.004, .004, .008, 10, { at: [-.135, .2, -.036], color: '#eceeee' }).box(.022, .004, .009, { at: [-.163, .172, -.02], rot: [0, .6, 0], color: '#eceeee' }).cyl(.008, .008, .02, 10, { at: [-.135, .16, -.036], color: '#333' });
    // headlamp in front of the crate
    k.add(new THREE.SphereGeometry(.05, 28, 14, 0, 2 * PI, 0, PI / 2), { at: [0, -.06, -.44], rot: [PI / 2, 0, 0], color: '#eceeee', scale: [1, 1.2, 1] }).torus(.05, .004, { at: [0, -.06, -.44], color: '#eceeee' }, 8, 28); const lens = new THREE.Mesh(new THREE.SphereGeometry(.049, 24, 8, 0, 2 * PI, 0, PI / 2), glass); lens.scale.y = .25; lens.rotation.x = -PI / 2; lens.position.set(0, -.06, -.44); lens.renderOrder = 10; this.front.add(lens);
    h.add(guard(.366, .1, 2.5, .027), { at: [0, -.585, -.255], color: FRAME }); M(h.build(), lack, this.front); M(k.build(), chrome, this.front); M(g.build(), leather, this.front); M(wire.build(), rubber, this.front);
    // a wooden crate: oranges, mint, a folded newspaper
    const wood = std({ roughness: .8, map: grain() }), box = new THREE.Group(); box.position.set(0, -.055, 0); this.front.add(box); const slat = (w, y, d, x, yy, z, col) => { const b = new THREE.BoxGeometry(w, y, d), n = b.attributes.position.count; b.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => new THREE.Color(col).toArray()).flat(), 3)); const e = M(b, wood, box); e.position.set(x, yy, z); return e; };
    for (let j = 0; j < 3; j++) { const y = -.02 + j * .06, col = ['#d1a368', '#c4935a', '#d9ae75'][j]; for (const s of [-1, 1]) { slat(.36, .05, .009, 0, y, -.27 + .125 * s, col); slat(.009, .05, .24, .177 * s, y, -.27, col); } } for (const a of [-1, 1]) for (const b of [-1, 1]) slat(.02, .185, .02, a * .162, .04, -.27 + b * .109, '#a9763f'); slat(.35, .008, .24, 0, -.04, -.27, '#a9763f');
    const load = new Shape(), or = [[-.12, .03, -.19], [-.045, .03, -.2], [-.12, .03, -.27], [-.04, .03, -.275], [-.115, .03, -.345], [-.08, .088, -.235], [-.04, .035, -.35], [-.095, .086, -.31], [-.02, .08, -.31]]; or.forEach((o, i) => load.ball(.0385, { at: o, color: ['#e8741a', '#ee8420', '#e36c12'][i % 3] }, 22).cyl(.004, .004, .004, 6, { at: [o[0] + .01, o[1] + .037, o[2]], color: '#5d6b2a' }));
    for (let i = 0; i < 170; i++) { const a = i * 2.39996, r = .008 + .062 * Math.sqrt(i / 170), y = .13 + (i * 7 % 11) * .008 - r * .5; const leaf = new THREE.CircleGeometry(.015, 6); load.add(leaf, { at: [.095 + Math.cos(a) * r, y, -.24 + Math.sin(a) * r], rot: [-1.1 + Math.sin(i) * .9, a, Math.cos(i * 1.7)], scale: [.62, 1.15, 1], color: ['#4c9440', '#5fae4c', '#3b7d35', '#74bb58'][i % 4] }); } for (let i = 0; i < 14; i++) { const a = i * 2.4, r = .02; load.cyl(.0022, .0022, .13, 5, { at: [.095 + Math.cos(a) * r, .06, -.24 + Math.sin(a) * r], rot: [Math.sin(a) * .2, 0, -Math.cos(a) * .2], color: '#5b8a45' }); }
    load.box(.1, .014, .19, { at: [.1, .07, -.335], rot: [.5, 0, .1], color: '#ece8dc' }); soft.side = THREE.DoubleSide; this.crate = M(load.build(), soft, box);
    this.wheelF = W(this.front); this.wheelF.position.set(0, -.585, -.255);
    this.lamp = new THREE.SpotLight('#ffe2b0', 0, 38, .5, .7, 1.3); this.lamp.position.set(0, .87, -.835); this.lamp.target.position.set(0, -.68, -8.3); this.beam = new THREE.Group(); this.beam.add(this.lamp, this.lamp.target); this.lamp.layers.enable(1); scene.add(this.beam); this.rider = null; this.first = true; this.lack = finish;
    // one material tells paint, chrome, rubber and leather apart by point; what moves together is one mesh
    const parts = []; this.group.traverse(o => { const f = o.isMesh && FIN.get(o.material); if (!f) return; const c = o.geometry.attributes.position.count, a = new Float32Array(c * 3); for (let i = 0; i < c; i++) a.set(f, i * 3); o.geometry.setAttribute('aFin', new THREE.BufferAttribute(a, 3)); o.material = finish; parts.push(o); });
    for (const g of [this.body, this.rear, this.front, this.wheelF]) fuse(g.children.filter(o => parts.includes(o))); for (const l of [...this.levers, ...this.pedals]) l.traverse(o => { o.castShadow = false; }); fuse(box.children.filter(o => o.material === wood)); this.load = { oranges: this.crate }; this.box = box; this.soft = soft; this.tired = this.sprinting = false; this.hit = this.scrape = 0;
  }
  /** Colour of the frame, and what lies in the crate. */
  paint(color, load) {
    const old = new THREE.Color(FRAME), now = new THREE.Color(color); this.group.traverse(o => { if (o.material !== this.lack) return; const c = o.geometry.attributes.color, m = o.userData.mask ||= Uint8Array.from({ length: c.count }, (_, i) => Math.abs(c.getX(i) - old.r) + Math.abs(c.getY(i) - old.g) + Math.abs(c.getZ(i) - old.b) < .004); for (let i = 0; i < c.count; i++) if (m[i]) c.setXYZ(i, now.r, now.g, now.b); c.needsUpdate = true; });
    if (!this.load[load]) { const s = LOADS[load](), m = new THREE.Mesh(s.build(), this.soft); m.castShadow = m.receiveShadow = true; m.renderOrder = 10; this.box.add(m); this.load[load] = m; } for (const k in this.load) this.load[k].visible = k === load;
  }
  /** input: {go: -1..1, turn: -1..1, sprint} */
  update(dt, input) {
    input=beginRide(this,dt,input);
    const other=!!this.vehicle && this.vehicle!=='bicycle', cart=this.vehicle==='carrossa', board=this.vehicle==='skateboard';
    this.sprinting = !other && input.sprint && !this.tired && input.go > 0 && this.v > 2; const top = this.sprinting ? 12.5 : 8, go = input.go; let v = this.v;
    const grip = (this.wet ? .76 : 1) * (this.surface === 'dirt' ? .61 : this.surface === 'setts' ? .78 : this.surface === 'paving' ? .9 : 1);
    // The two power strokes peak with the cranks horizontal. Blend in
    // above walking speed so starting at top dead centre stays responsive.
    const stroke = -Math.cos(2 * this.crank);
    const load = Math.min(1, Math.max(0, v / 2));
    const { push, drag, air, leverage } = other ? {push:0} : drivetrain(this, dt, go, grip);
    const drive = push * load;
    this.pressure = drive * (.5 + .5 * stroke);
    this.effort = (this.effort || 0) + (drive - (this.effort || 0)) * (1 - Math.exp(-dt * 10));

    // Once stopped, holding the brake keeps the wheel still. Press again to back up.
    if (go >= 0) this.holdBrake = false;
    if(other) v=driveVehicle(this,input,dt,grip);
    else if (go > 0) {
      const torque = Math.max(0,3.4 * (1 - v / (top * 1.12)) + .5);
      const power = torque * leverage * (1 + stroke * load * (this.sprinting ? .32 : .2));
      const stillAir = .012 * v * v;
      const loss = (1-grip)*1.6*Math.min(1, Math.max(0,v/3)) + air - stillAir;
      v += (push * (power-loss) - (1-push) * drag * load) * dt;
    }
    else if (go < 0 && v > 0) {
      this.holdBrake = true;
      v = Math.max(0, v + 9 * grip * go * dt);
    } else if (go < 0 && (!this.holdBrake || input.reverse)) v += 1.6 * go * dt;
    else v -= Math.sign(v) * Math.min(Math.abs(v), drag * dt);
    // Damped weight transfer follows deceleration, even after brake release.
    const target = go < 0 && this.v > .1 ? Math.min(1, (this.v - v) / Math.max(.001, dt * 9)) : 0;
    const kDive = 1 - Math.exp(-dt * 14);
    this.transfer = (this.transfer || 0) + (target - (this.transfer || 0)) * kDive;
    this.dive = (this.dive || 0) + (this.transfer - (this.dive || 0)) * kDive;
    this.plant = (this.plant || 0) + ((Math.abs(v) < .24 && !go || Math.abs(v) < .05 && this.holdBrake ? 1 : 0) - (this.plant || 0)) * (1 - Math.exp(-dt * (Math.abs(v) < .24 ? 6 : 12)));
    v = Math.max(-1.6, Math.min(other?21:13, v));
    const base=cart?.75:board?.31:.62;
    const lim=Math.min(base/(1+Math.abs(v)*(cart?.085:.16)),Math.atan((board?3.8:cart?6:other?10:7)*grip/Math.max(1,v*v)));
    const k=1-Math.exp(-dt*(cart?2.45:board?6:input.turn?4.4:7.5)); /* no more than 7 m/s² sideways */ this.steer += (input.turn * lim - this.steer) * k;
    // The rear tyre loses lateral force as it locks. Carry momentum outside the turn.
    const slip = this.skid * (1.15 - grip * .4);
    const turn = v * Math.tan(this.steer) * (1 - .32 * slip) / (cart?2.08:board?.62:other?1.29:1.02) * (Math.abs(v) < 1 ? 1.4 : 1); this.yaw += turn * dt; this.lean += (Math.atan(v * turn / 9.8) * (cart?.035:board?.28:.75) - this.lean) * (1 - Math.exp(-dt * 7));
    const travel = this.yaw - this.slide * slip * .65;
    const motion=this.impactMotion;
    const dx=Math.sin(travel)*v*dt+(motion?.dx||0);
    const dz=-Math.cos(travel)*v*dt+(motion?.dz||0);
    const n = Math.ceil(Math.max(Math.abs(v)*dt,Math.abs(dx),Math.abs(dz)) / .25) || 1; let hit = 0;
    for (let i = 0; i < n; i++) { this.x += dx / n; this.z += dz / n; hit = Math.max(hit, this.collide()); }
    if (hit) { const loss = hit * Math.min(1, 6 * dt + (hit > .75 ? .7 : .05)); if (hit > .7 && v > 2.5) { this.bump = .5; this.hit = v; } else if (hit > .08 && v > 1.5) this.scrape = Math.min(1, v / 6); v *= 1 - loss; }
    const [x0, z0, x1, z1] = this.city.bounds; this.x = Math.max(x0 + 40, Math.min(x1 - 40, this.x)); this.z = Math.max(z0 + 40, Math.min(z1 - 40, this.z));
    this.dist += Math.abs(v) * dt; this.v = v; this.spin -= v * dt / .335; this.rearSpin -= v * (1 - this.skid) * dt / .335; this.pedal = push > .02 && v > -.1; if (this.pedal) this.crank -= this.cadence * dt; this.bump *= Math.exp(-dt * 6);
    { // what the road does to the rider: stones shake the frame, a kerb throws it up, hard braking lets the back wheel step out, and slow pedalling wobbles
      const a = Math.abs(v), q = this.dist; this.vh += ((Math.sin(q * 17.3) + Math.sin(q * 29.1 + 1.7) * .7) * this.rough * Math.min(1, a / 5) * 5.2 - this.h * 900 - this.vh * 26) * Math.min(dt, .03); this.h = Math.max(-.02, Math.min(.09, this.h + this.vh * Math.min(dt, .03))); if (a < .1) this.vh *= .8;
      if (!cart && !board && go < -.78 && a > 6.5 * grip && !this.skid) { this.skid = .01; this.way = this.steer < -.02 ? -1 : this.steer > .02 ? 1 : Math.sin(this.clock * 7) < 0 ? -1 : 1; } if (this.skid) { if (go > -.5 || a < 1.5) this.skid = 0; else this.skid = Math.min(1, this.skid + dt * 5); } this.slide += ((this.skid ? this.way * .24 * this.skid * Math.min(1, a / 6) : 0) - this.slide) * (1 - Math.exp(-dt * 9)); this.wob = other?0:Math.sin(this.clock * 4.7) * .055 * Math.max(0, 1 - Math.abs(a - 1) / 1.6) * (this.pedal ? 1 : .3);
    } this.clock += dt; this.brake += ((go < 0 && v > .1 ? -go : 0) - this.brake) * (1 - Math.exp(-dt * 12)); this.pose(dt);
  }
  collide(R) {
    if(this.onFoot)return 0;
    if(R===undefined && this.vehicle==='carrossa')return collideCart(this);
    R??=this.vehicle==='skateboard'?.32:this.vehicle==='motorbike'?.51:.42; // returns how head-on the contact was, 0 to 1
    let hit = 0; for (let k = 0; k < 2; k++) { let best = null, D = 0; this.city.solid.near(this.x, this.z, 1.6, s => { const c = closest(this.x, this.z, s[0], s[1], s[2], s[3]), p = R + s[4] - c.d; if (p > D) { D = p; best = c; } }); if (!best) break; const nx = (this.x - best.x) / (best.d || 1), nz = (this.z - best.z) / (best.d || 1); this.x += nx * D; this.z += nz * D; hit = Math.max(hit, Math.abs(nx * Math.sin(this.yaw) - nz * Math.cos(this.yaw))); } return hit;
  }
  pose(dt = 0) {
    this.group.position.set(this.x + Math.sin(this.yaw) * .5 - Math.sin(this.yaw + this.slide) * .5, this.h, this.z - Math.cos(this.yaw) * .5 + Math.cos(this.yaw + this.slide) * .5); this.group.rotation.y = -this.yaw - this.slide; this.beam.position.copy(this.group.position); this.beam.rotation.y = -this.yaw - this.steer * 1.15; this.pitch = (this.pitch || 0) * Math.exp(-dt * 19);
    if(this.model) {
      this.body.rotation.x=this.pitch-(this.vehicle==='motorbike'?this.dive*.044:0);
      this.body.rotation.z=-this.lean-(this.impact?.bank||0);
      if(this.vehicle!=='carrossa')this.rider.pose(this,dt);
      this.model.pose(this,dt,this.first);
      return;
    }
    this.body.rotation.x = this.pitch;
    const rock = Math.sin(this.crank) * (this.effort || 0) * (this.sprinting ? .035 : .014);
    const support=this.supportFoot||-1, h=this.impact;
    // Transfer the normal stationary lean to the leg that caught the bike.
    const side=h?.force ? support+(h.from-support)*(1-h.recover) : support;
    this.body.rotation.z = rock - this.lean - this.wob * .7 - (h?.bank||0) - side*(this.plant || 0)*.055; this.front.rotation.y = -(this.steer - this.slide * .7 + this.wob) * 1.15; this.rear.rotation.x = this.rearSpin; this.wheelF.rotation.x = this.spin; this.cranks.rotation.x = this.crank; for (const p of this.pedals) p.rotation.x = -this.crank;
    this.levers.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * -.3 * this.brake; }); this.rider?.pose(this, dt);
  }
}

const LOADS = {
  bread() { const s = new Shape(); s.box(.34, .012, .23, { at: [0, .035, -.27], color: '#e7e0cf', rot: [.03, 0, .02] }); [[-.09, .055, -.27, 0], [.085, .055, -.29, .1], [-.07, .09, -.25, -.1], [.075, .092, -.265, .12], [0, .125, -.27, .08]].forEach(([x, y, z, a], i) => { s.ball(.078, { at: [x, y, z], rot: [a, 0, a], scale: [1, .30, 1], color: ['#c98d45', '#d49a52', '#bd8039'][i % 3] }, 22).ball(.06, { at: [x, y + .008, z], rot: [a, 0, a], scale: [1, .30, 1], color: '#e2b777' }, 18); for (let k = 0; k < 5; k++) s.ball(.004, { at: [x + Math.cos(k * 1.3) * .035, y + .026, z + Math.sin(k * 1.3) * .035], color: '#7d4a1c' }, 5); }); return s; },
  flowers() { const s = new Shape(), C = ['#c81e3a', '#e8657f', '#f3e9e0', '#e9b53a', '#b3204e', '#d96a2c']; for (let i = 0; i < 44; i++) { const a = i * 2.4, r = .15 * Math.sqrt(i / 44), x = Math.cos(a) * r, z = -.27 + Math.sin(a) * r * .7, y = .19 - r * .35 + (i * 7 % 5) * .008; s.cyl(.002, .002, y, 4, { at: [x * .8, y / 2, -.27 + (z + .27) * .8], color: '#4b7a38' }); for (let k = 0; k < 3; k++) s.ball(.021 - k * .005, { at: [x, y + k * .006, z], scale: [1, .75, 1], color: C[i % 6] }, 9); if (i % 2) s.add(new THREE.CircleGeometry(.022, 6), { at: [x * 1.06, y - .025, z], rot: [-1, a, 0], scale: [.6, 1.3, 1], color: '#4f8a3f' }); } return s; },
  radio() { const s = new Shape(); s.box(.30, .17, .11, { at: [0, .075, -.27], rot: [-.12, 0, 0], color: '#8a4b26' }).box(.27, .14, .004, { at: [0, .078, -.215], rot: [-.12, 0, 0], color: '#d9c9a2' }); for (let i = 0; i < 11; i++) s.box(.003, .10, .004, { at: [-.115 + i * .012, .085, -.2125], rot: [-.12, 0, 0], color: '#5d3a1e' }); s.box(.10, .035, .004, { at: [.07, .115, -.209], rot: [-.12, 0, 0], color: '#f2e6b8' }).box(.002, .034, .005, { at: [.085, .115, -.208], rot: [-.12, 0, 0], color: '#c4211d' }); for (const x of [.04, .10]) s.cyl(.015, .015, .02, 16, { at: [x, .055, -.21], rot: [Math.PI / 2 - .12, 0, 0], color: '#3a2413' }); s.tube([[.13, .155, -.29], [.17, .42, -.33]], .0022, { color: '#dfe2e3' }).tube([[-.11, .16, -.27], [-.10, .2, -.27], [.10, .2, -.27], [.11, .16, -.27]], .005, { color: '#3a2413' }, 20); return s; } };
