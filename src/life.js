import { customerStep, cancelStop } from './curbside.js';
import { rideDelivery, followDelivery, tramBlocked } from './couriers.js';
import { bagColors, jackets, deliveryBox, bank } from './delivery-box.js';
import { staffShops, errand, followExit } from './errands.js';
import { converse, giveWay } from './body-language.js';
import { contact } from './foley.js';
import { obstructed } from './soundscape.js';
import { signalSpeed, bendSpeed, crossingSpeed, pullAway } from './traffic.js';
// Everything that moves on its own: traffic, trams, people, pigeons, gulls and the fountain.
import * as THREE from 'three';
import { Shape, paint, place } from './kit.js';
import { FLEET, pick, mopedShape, mopedMat, helmet, MOPEDS } from './props.js';
import { carShape, coachShape, carMat, underShade } from './cars.js';
import { men, women } from './faces.js';
import { Crowd } from './people.js';
import { Grid, seeded } from './city.js';
import { much, awake, VILLA, AVENUE, SHOPS, MEDINA } from './mood.js';
const cloth0 = ['#cfc7b4', '#2f4a70', '#26282e', '#6d2f24', '#4c6446', '#7f97a8'].map(c => new THREE.Color(c));
const NONE = [];
const fabric = ['#b43327','#254272','#28635b','#483749','#c89642','#273036'].map(hex => new THREE.Color(hex));
function paperBag() {
  const shape=new Shape();
  shape.box(.124,.255,.268,{at:[0,-.26,0],color:'#c48f58'});
  shape.box(.131,.027,.275,{at:[0,-.145,0],color:'#e4bb83'});
  for(const s of [-1,1]) {
    shape.tube([[s*.05,-.14,-.07],[0,-.042,0],[s*.05,-.14,.07]],.007,{color:'#76573f'},8,4);
    shape.box(.004,.052,.25,{at:[s*.063,-.29,0],color:'#7a3526'});
  }
  return shape.build();
}
function canopy() {
  const shape = new Shape();
  const rib = {color:'#35383c'};
  // Local origin is the grip. The shallow canopy tilts back over the shoulders.
  shape.tube([[0,-.08,0],[0,.02,0],[-.11,.87,.17]],.012,rib,6,5);
  shape.ball(.023,{...rib,at:[0,-.08,0]},6);
  const peak=[-.11,.84,.17];
  for(let i=0;i<10;i++) {
    const at = (j,d,y) => [peak[0]+Math.sin(j*Math.PI/5)*d,y,peak[2]+Math.cos(j*Math.PI/5)*d];
    const a=at(i,.34,.765), b=at(i+1,.34,.765), c=at(i,.57,.60), d=at(i+1,.57,.60);
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position',new THREE.Float32BufferAttribute([...peak,...a,...b,...a,...c,...d,...a,...d,...b],3));
    cloth.computeVertexNormals();
    shape.add(cloth,{color:i%2?'#eeeeee':'#ffffff',tint:1});
    shape.tube([peak,a,c],.005,rib,2,3);
  }
  return shape.build();
}
function upload(attribute, count) {
  if (!count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
const road = e => !e.rail && e.kind <= 3 && e.w > 5.2 && e.len > 3, main = e => road(e) && e.w > 6.2, line = e => main(e) && e.kind <= 2 && e.w > 7 && e.mood !== VILLA; // where cars go, mopeds, the city's buses
/** Free road between the nose of car c and a point ahead of it in its lane (r to either side). */
const gap = (c, x, z, r) => { const X = x - c.X, Z = z - c.Z, f = X * c.dx + Z * c.dz, s = Math.abs(X * -c.dz + Z * c.dx); return f > 0 && f < 10 + c.v * 1.6 && s < r ? f - c.half - 2.1 : 99; };
export class Life {
  constructor(scene, city, time, night, marks, cast, cafes = [], guards = [], carts = [], n = { cars: 66, people: 170 }) {
    Object.assign(this, { scene, city, time, night, marks }); this.r = seeded(Date.now() & 0xffff); const add = (g, m, c) => { const q = new THREE.InstancedMesh(g, m, c); q.frustumCulled = false; q.castShadow = true; q.receiveShadow = true; q.renderOrder = 10; q.count = 0; scene.add(q); return q; };
    this.cars = Array.from({ length: n.cars }, (_, i) => ({ off: true, ...(i % 14 === 5 ? { model: 'bus', color: BUS } : pick(this.r, this.r() < .42)), v: 0, spin: 0, id: 1 + this.r() * 9 })); for (const c of this.cars) c.half = c.model === 'bus' ? 5.9 : 2.15;
    const kinds = [...FLEET.map(([k, shape, tx]) => [k, [0, 1, 2].map(i => carShape(shape, i, tx)), {}]), ['bus', [0, 1, 1].map(i => coachShape({ L: 11.8, W: 2.5, H: 3.1, nose: .22, tail: .08, bogies: [-3.5, 3.2], R: .48, kind: 1, roof: [[-3.4, 2.6, .26], [1.4, 2.4, .2]], cover: '#3b3f42' }, i)), { ends: 1, front: 1 }]];
    this.headlamps = { value:0 };
    this.fleet = Object.fromEntries(kinds.map(([k, g, o]) => [k, g.map((q, i) => { const c = this.cars.filter(c => c.model === k).length + 1, m = add(q, carMat(q, this.headlamps, !i, o), c); m.spin = new THREE.InstancedBufferAttribute(new Float32Array(c * 3), 3).setUsage(THREE.DynamicDrawUsage); q.setAttribute('aSpin', m.spin); m.setColorAt(0, BUS); return m; })]));
    this.shade = add(...underShade(1.75, 4.2), n.cars); this.shade.castShadow = this.shade.receiveShadow = false; this.shade.renderOrder = 9;
    this.shiny = Object.values(this.fleet).flat().flatMap(m => m.material);
    const beam = new THREE.PlaneGeometry(4.6, 13).rotateX(-Math.PI / 2).translate(0, .06, -8.6); this.beam = add(beam, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: this.headlamps }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uNight;void main(){float a=(1.-v.y)*smoothstep(0.,.1,v.y)*(1.-abs(v.x*2.-1.));gl_FragColor=vec4(vec3(1.,.9,.68)*a*.6*uNight,1.);}' }), n.cars); this.beam.castShadow = false; this.beam.renderOrder = 12;
    this.mopeds = Array.from({ length: Math.round(n.cars / 4) }, (_, i) => ({ off: true, v: 0, half: .9, who: [0, 2, 4, 6][i % 4], ph: this.r(), size: 1, color: MOPEDS[i % MOPEDS.length] })); const mm = mopedMat(); this.mped = [0, 1].map(l => { const m = add(mopedShape(l), mm, this.mopeds.length + 1); m.setColorAt(0, MOPEDS[0]); return m; }); this.hat = add(helmet(), paint({ roughness: .28, side: THREE.DoubleSide }), this.mopeds.length + 1); this.hat.setColorAt(0, MOPEDS[0]);
    this.cargo=add(...deliveryBox(), this.mopeds.length+1);
    this.cargo.setColorAt(0,bagColors[1]);
    this.mopeds.forEach((c,i)=>{
      c.delivery=[1,0,2,0,0][i%5];
      c.id=this.cars.length+i;
      if(c.delivery) {
        c.bold=i%3===0;
        c.shirt=jackets[c.delivery];
        c.color=c.delivery===1 ? jackets[1] : MOPEDS[0];
      }
    });
    const cloth = ['#cfc7b4', '#6d2f24', '#2f4a70', '#b08a34', '#4c6446', '#26282e', '#8c4656', '#e2dccf', '#59487a', '#9a5530', '#7f97a8', '#38605c', '#efece4', '#1a1b1e', '#a5382c', '#d2a679', '#e6e9ec', '#31543a'].map(c => new THREE.Color(c)); this.cast = []; this.N = 8; this.news = []; for (const p of cast) this.join(p);
    this.bags = add(paperBag(),paint(),36);
    this.bags.castShadow = false;
    this.cover = add(canopy(),paint({side:THREE.DoubleSide}),n.people);
    this.cover.castShadow = false;
    this.cover.setColorAt(0,fabric[0]);
    this.people = Array.from({ length: n.people }, (_, i) => ({ umbrella:i%5 < 3 ? fabric[i%fabric.length] : null, off: true, who: i % this.N, color: cloth[Math.floor(this.r() * cloth.length)], pace: 1.05 + this.r() * .45, size: .95 + this.r() * .09, ph: this.r() })); for (const q of this.people) q.f = WOMEN.includes(q.who); this.settle(cafes, cloth, guards, carts);
    this.dress(); this.blob = add(...underShade(.12, .06), n.people + 160); this.blob.castShadow = this.blob.receiveShadow = false; this.blob.renderOrder = 9;
    // trams run to the end of the line and come back on the other track
    const L = city.trams.filter(t => t.length > 500); this.trams = []; L.forEach((path, i) => { for (let k = 0; k < Math.max(1, Math.round(path.length / 1600)); k++) this.trams.push({ path, s: (k + .5) * path.length / Math.max(1, Math.round(path.length / 1600)) * (.8 + i * .03), v: 0, wait: 0, i }); }); const T0 = this.trams.length * 4 + 1, te = i => coachShape({ L: 8.6, H: 3.35, nose: 1.15, bogies: [.6], roof: [[1.5, 3.4, .3]] }, i), tm = i => coachShape({ L: 7.6, H: 3.35, bogies: [0], roof: [[-2.2, 2, .32], [2.4, 1.8, .28]], pan: .1 }, i); this.mEnd = [0, 1].map(i => { const g = te(i); return add(g, carMat(g, night, !i, { ends: 1, front: 1 }), T0); }); this.mMid = [0, 1].map(i => { const g = tm(i); return add(g, carMat(g, night, !i), T0); }); for (const m of [...this.mEnd, ...this.mMid]) m.setColorAt(0, LEAD);
    for (const m of [...this.mEnd, ...this.mMid]) m.layers.enable(1);  this.shiny.push(...[...this.mEnd, ...this.mMid].map(m => m.material)); this.moving = Object.values(this.fleet).flat();
    const bird = c => { const s = new Shape().ball(.1, { scale: [.7, .65, 1.8], color: c }).ball(.055, { at: [0, .05, -.2], color: c }, 6).cone(.02, .07, 5, { at: [0, .04, -.27], rot: [-Math.PI / 2, 0, 0], color: '#d58a2a' }); for (const k of [-1, 1]) s.box(.42, .012, .17, { at: [.26 * k, .04, 0], color: c, move: 1 }); return s.build(); }, fly = paint({ uniforms: { uT: time }, move: 'if(aMove>0.){float f=sin(uT*mix(4.,17.,step(instanceMatrix[1][1],1.2))+float(gl_InstanceID)*2.)*step(.35,instanceMatrix[3].y);transformed.y+=abs(position.x)*f*.8;if(instanceMatrix[3].y<.35){transformed.x*=.35;}}' });
    this.mGull = add(bird('#f2f3f1'), fly, 16); this.mPig = add(bird('#747d88'), fly, 90); const [fx, fz] = marks.fountain; this.pigeons = Array.from({ length: 90 }, () => { const a = this.r() * 6.28, d = 14 + this.r() * 13, x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d; return { x, z, hx: x, hz: z, y: .1, a: this.r() * 6.28, t: 0 }; });
    const N = 700, p = new Float32Array(N * 3), se = new Float32Array(N); for (let i = 0; i < N; i++) se[i] = i / N; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(se, 1));
    this.jet = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, uNight: night }, vertexShader: `attribute float seed;uniform float uT;varying float a;void main(){float t=fract(uT*.55+seed*37.7),ring=step(.35,seed),an=seed*911.;vec3 p=ring>.5?vec3(cos(floor(seed*160.)*.3927)*(10.5-t*6.),.9+t*(1.-t)*13.,sin(floor(seed*160.)*.3927)*(10.5-t*6.)):vec3(cos(an)*t*1.6,3.4+t*(1.-t)*22.-t*t*2.5,sin(an)*t*1.6);a=(1.-t)*.7;vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=min(26.,150./-m.z);gl_Position=projectionMatrix*m;}`, fragmentShader: 'varying float a;uniform float uNight;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(.93,.97,1.)*(1.-.45*uNight),a*(1.-d*2.)*.8);}' })); this.jet.position.set(fx, 0, fz); this.jet.frustumCulled = false; this.jet.renderOrder = 20; scene.add(this.jet);
  }
  /** One more kind of person; the first two are here from the start, the others arrive while riding. */
  // Spread portraits across streets before reusing them. Prefer age-matched
  // outfits but rotate through other bodies as well, even in reduced memory mode.
  dress() {
    const next=new Uint16Array(8), groups=[0,3,0,1,2,3,1,2];
    const last=new Map();
    const assign=q=>{
      const n=next[q.who]++, rank=groups[q.who];
      q.face=n%7===6 ? 0 : 1+6*((rank+Math.floor(n/7))%4)+(n%7+rank*3)%6;
      // Keep neighbouring groups distinct even at a cell boundary.
      if(Number.isFinite(q.x)){
        const x=Math.floor(q.x/22), z=Math.floor(q.z/22);
        let taken=0;
        for(let i=x-1;i<=x+1;i++) for(let j=z-1;j<=z+1;j++){
          for(const prev of last.get(i*65536+j)||NONE) {
            if(q.f===prev.f && (prev.x-q.x)**2+(prev.z-q.z)**2<=22**2)
              taken|=1<<(prev.face||25+groups[prev.who]);
          }
        }
        for(let i=0;i<24 && (taken & (1<<(q.face||25+rank)));i++) q.face=1+(q.face+4)%24;
        const key=x*65536+z;
        if(!last.has(key)) last.set(key,[]);
        last.get(key).push(q);
      }
      q.build=q.face ? (WOMEN.includes(q.who)?women:men)[q.face-1][6] : 1;
    };
    for(const people of this.cell.values()) for(const q of people) assign(q);
    for(const people of this.cell.values()) for(const q of people) {
      const mate=q.pair?.[1];
      if(mate && q.f===mate.f && q.face===mate.face && (q.face || q.who===mate.who)){
        q.face=q.face%24+1;
        q.build=(q.f?women:men)[q.face-1][6];
      }
    }
    next.fill(0);
    for(const q of this.people) assign(q);
    for(const q of this.mopeds) assign(q);
    for(const q of this.pitch?.team||[]) assign(q);
  }
  join(p) { const c = new Crowd(p, 90); this.cast.push(c); for (const m of c.meshes) this.scene.add(m); }
  /** People who stay where they are: at the café tables, chatting on the pavement, looking at a phone; and a football game in the park. */
  settle(cafes, cloth, guards, carts) { // where people sit, stand and wait
    const r = seeded(41), c = this.city, cell = this.cell = new Map(), N = this.N, put = o => { const k = Math.floor(o.x / 60) * 4096 + Math.floor(o.z / 60); o.who ??= Math.floor(r() * N); o.f = WOMEN.includes(o.who); o.color = cloth[Math.floor(r() * cloth.length)]; o.size = .95 + r() * .09; o.ph = r(); o.wake = r(); o.X = o.x; o.Z = o.z; o.ox = o.oz = o.wave = o.hop = 0; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(o); return o; };
    this.pairs = [];
    this.departures = [];
    for (const t of cafes) {
      const pair = [], ux = Math.cos(t.yaw), uz = Math.sin(t.yaw);
      for (const s of [-1,1]) if (r() < .72) pair.push(put({
        x: t.x + ux*s*.70, z: t.z + uz*s*.70, yaw: Math.atan2(-ux*s,uz*s), sits: true
      }));
      if (pair.length === 2) pair[0].pair = pair;
    }
    for (const g of guards) put({ ...g, who: [0, 3, 7][Math.floor(r() * 3)] % N, sits: true, guard: true }); // a guard before a villa
    const W = c.walks.spots;
    for (let i = 0; i < W.length; i += 2) {
      const x = W[i], z = W[i+1], n = r() < .3 ? 1 : r() < .7 ? 2 : 3, a = r()*6.28, pair = [];
      // The pavement group beside the market gate belongs to the stall.
      // Keep the customer and fishmonger together during opening hours.
      const gate=Math.abs(x-740)<.1 && Math.abs(z+19.8)<.1;
      if (n < 2 && !gate) put({ x, z, yaw: a, phone: true });
      else for (let k = 0; k < Math.max(n,2); k++) {
        const b = a + k/Math.max(n,2)*6.28, R = n > 2 ? .62 : .48;
        const person = put({ x: x+Math.cos(b)*R, z: z+Math.sin(b)*R, yaw: Math.atan2(-Math.cos(b),Math.sin(b)) });
        if (gate && k<2) {
          person.market=true;
          person.stall=true;
          person.who=k ? 3 : 1;
          person.f=!k;
        }
        if (k < 2) pair.push(person);
      }
      if (pair.length) pair[0].pair = pair;
    }
    // Shoppers by the two stalls flanking the clock, clear of the tramway.
    for (const side of [-1,1]) {
      const x = 757.4 + side * 16.4, z = -17.5 + side * 3.8;
      if (c.clearance(x,z,2) < 1.5 ||
          cell.get(Math.floor(x/60)*4096+Math.floor(z/60))?.some(q => Math.hypot(x-q.x,z-q.z)<1.9)) continue;
      const pair = [-1,1].map(s => put({ x: x+s*.61, z: z+s*.14, yaw: s>0 ? -1.35 : 1.79,
        who: s>0 ? 3 : side>0 ? 1 : 7, market: true }));
      pair[0].pair = pair;
    }
    // Two friends outside the café, beside the eastern palm.
    const patrons = [-1,1].map(s => put({ x:-27.4+s*.53, z:-1125.58-s*.21,
      yaw: s>0 ? -1.95 : 1.19, who:s>0 ? 1 : 6, terrace:true }));
    patrons[0].pair = patrons;
    // A couple checking the time outside Cinéma Rialto.
    if (c.clearance(506,65,2) > 1.4) {
      const pair = [-1,1].map(s => put({ x: 506+s*.46, z: 65-s*.46, yaw: s>0 ? -2.35 : .79,
        who: s>0 ? 0 : 4, cinema: true }));
      pair[0].pair = pair;
    }
    // Keep vendors at the counter and leave space on the pavement for the rider.
    for (const cart of carts) {
      const fx = Math.sin(cart.yaw), fz = -Math.cos(cart.yaw);
      for (const offset of [0, -.62, .62]) {
        const x = cart.x - fx * 1.03 - fz * offset, z = cart.z - fz * 1.03 + fx * offset;
        if (c.clearance(x, z, .6) < .32 || !c.open(x, z, x, z, .22)) continue;
        cart.vendor = { x, z, yaw: cart.yaw, vendor: cart.kind ? 'bread' : 'juice' };
        put(cart.vendor);
        break;
      }
    }
    // Link both members even between voiced lines. Keep their idle gaze and
    // side-step direction aware of the other person's actual position.
    for(const people of cell.values()) for(const q of people) if(q.pair) {
      q.companion=q.pair[1];
      q.companion.companion=q;
    }
    staffShops(c,put);
    let spot = null; for (let i = 0; i < 1500 && !spot; i++) { const x = -424 + (r() - .5) * 260, z = 640 + (r() - .5) * 300; if (c.clearance(x, z, 10) >= 10 && !c.nearestStreet(x, z, e => e.kind <= 4, 14)) spot = { x, z }; }
    if (spot) { this.pitch = { ...spot, b: { x: spot.x, z: spot.z, vx: 2, vz: 1, h: .11, vy: 0 }, team: Array.from({ length: 8 }, (_, i) => ({ X: spot.x + Math.cos(i * .785) * 6, Z: spot.z + Math.sin(i * .785) * 6, yaw: 0, who: [0, 3, 0, 7, 3, 0, 7, 3][i] % N, color: cloth[i % 2 ? 2 : 1], size: .84, ph: r(), v: 0, a: i })) }; const g = new Shape().ball(.11, { color: '#f4f2ec' }, 14); for (let i = 0; i < 8; i++) g.ball(.045, { at: [Math.sin(i * 2.4) * .078, .078 * Math.cos(i * 1.1), Math.cos(i * 2.4) * .078 * Math.sin(i * 1.1 + 1)], color: '#1b1b1b' }, 6); this.ball = new THREE.Mesh(g.build(), paint()); this.ball.castShadow = true; this.ball.renderOrder = 10; this.scene.add(this.ball); }
  }
  /** Where the camera looks: things behind it are not drawn, unless near enough to throw a shadow into the picture. */
  sees(yaw, half) { this.sx = Math.sin(yaw); this.sz = -Math.cos(yaw); this.sc = Math.cos(Math.min(3.1, half + .2)); }
  unseen(x, z, d, near) { return d > near && this.sc !== undefined && x * this.sx + z * this.sz < d * this.sc - 3; }
  stride(q) {
    const p=(this.cast[q.who] || this.cast[+!!q.f]).p;
    return p.stride*q.size*(1+(q.build||1))*.5*(p.variant && q.face%2===1 ? p.variant.leg : 1);
  }
  /** Draws one person; pose < 0 walks. */
  show(q, eye, yaw, pose, y = 0) { const de = Math.hypot(q.X - eye.x, q.Z - eye.z), k = this.fine || 1; const w = this.cast[q.who] || this.cast[+!!q.f]; if(de<11 && pose!==9) {
      const id=contact(q,pose);
      if(id>=0) {
        const key=id<8?'stepSound':'cupSound';
        const prev=this[key];
        if(!prev || de<prev.d || this.time.value-prev.at>.08)
          this[key]={x:q.X,z:q.Z,d:de,id,at:this.time.value,size:q.size};
      }
    }
    if (de < (this.room || .7) || de > 55 + 65 * k || this.unseen(q.X - eye.x, q.Z - eye.z, de, 13)) return; const covered = this.wet && q.umbrella && de<65;
    const sx=q.size*(q.build||1), sz=(q.size+sx)*.5;
    const order=q.order;
    const receiving=order && (order.stage==='pass' || order.stage==='meet');
    if ((q.carry || receiving) && de<30 && this.bags.count<this.bags.instanceMatrix.count) {
      const n=w.p.frames, f=pose<0 ? q.ph%1*n : n+pose;
      const a=Math.floor(f), b=pose<0 ? (a+1)%n : Math.ceil(f);
      const wrist=w.alternate(q)?w.otherWrist:w.wrist;
      const hand = axis => (wrist[3*a+axis]*(1-f+a)+wrist[3*b+axis]*(f-a))*(axis===0?sx:axis===2?sz:q.size);
      const x=hand(0)+.028*w.handSide, z=hand(2)-.018;
      let X=q.X+Math.cos(yaw)*x-Math.sin(yaw)*z,Y=y+hand(1),Z=q.Z+Math.sin(yaw)*x+Math.cos(yaw)*z;
      let angle=yaw;
      if(receiving) {
        // Follow the same two solved wrist poses the courier shader blends.
        // The seat is 14 cm behind the moped centre and 33 cm above ground.
        const c=order.c,u=order.take||0,dx=Math.sin(c.yaw),dz=-Math.cos(c.yaw);
        const [start,end]=(this.cast[c.who]||this.cast[0]).grips;
        const offer=order.offer||0;
        const side=start[0]+(end[0]-start[0])*offer+.026;
        const height=start[1]+(end[1]-start[1])*offer+.33;
        const fwd=-(start[2]+(end[2]-start[2])*offer)-.12;
        X=u*X+(1-u)*(c.X-dz*side+dx*fwd);
        Y=u*Y+(1-u)*height;
        Z=u*Z+(1-u)*(c.Z+dx*side+dz*fwd);
        angle=c.yaw+Math.atan2(Math.sin(yaw-c.yaw),Math.cos(yaw-c.yaw))*u;
      }
      place(this.bags.instanceMatrix.array,this.bags.count++,X,Y,Z,angle,q.size);
    }
    if (covered) {
      const i=this.cover.count++, side=w.handSide;
      const x=.19*side*sx, z=-.23*sz;
      place(this.cover.instanceMatrix.array,i,q.X+Math.cos(yaw)*x-Math.sin(yaw)*z,
        y+1.27*q.size,q.Z+Math.sin(yaw)*x+Math.cos(yaw)*z,yaw,q.size*side,q.size,q.size);
      this.cover.setColorAt(i,q.umbrella);
    }
    place(ONE, 0, q.X, y, q.Z, yaw, sx, q.size, sz);
    if(pose===9 && q.delivery) bank(ONE,0,q.lean);
    w.add(de < (k < 1 ? 5 : 11) * k ? 0 : de < 26 * k ? 1 : de < 50 * k ? 2 : 3, ONEM, q.ph, pose < 0 ? 0 : 1, q.color, Math.max(0, pose), covered, q, this.time.value); if (this.blobs < this.blob.instanceMatrix.count) place(this.blob.instanceMatrix.array, this.blobs++, q.X, 0, q.Z, yaw, q.sits ? 1.5 : 1); }
  // One decision at the leading edge of a bell. Give priority to a walker
  // actually in the bike's path, then the nearest visible neighbour.
  ring(p) {
    const fx=Math.sin(p.yaw), fz=-Math.cos(p.yaw);
    let target, score=Infinity;
    const see=q=>{
      const x=q.X-p.x,z=q.Z-p.z,d=Math.hypot(x,z);
      if(d>16 || q.off || q.wave || d<.2) return;
      const front=x*fx+z*fz, side=z*fx-x*fz;
      const path=front>0 && Math.abs(side)<1.55 && q.link!=null;
      const rank=d+(front<0?6:0)+(q.sits?3:0)-(path?6:0);
      if(rank>=score || obstructed(this.city,p,x,z))return;
      score=rank;
      target=q;
    };
    for(const q of this.people) see(q);
    for(const q of this.departures||NONE) see(q);
    const I=Math.floor(p.x/60),J=Math.floor(p.z/60);
    for(let i=I-1;i<=I+1;i++) for(let j=J-1;j<=J+1;j++)
      for(const q of this.cell.get(i*4096+j)||NONE) if(q.here) see(q);
    this.noticed=target;
  }
  react(q, p, dt, d, bell) {
    if (bell && q===this.noticed && !this.waved) {
      this.noticed=null;
      this.waved=2.7;
      q.notice=1.84;
      const x=q.X-p.x, z=q.Z-p.z;
      const side=x*Math.cos(p.yaw)+z*Math.sin(p.yaw);
      // Commit to one side throughout the pass, even if the rider steers.
      q.makeRoom=(side<0?-1:1)*((q.dx||0)*Math.sin(p.yaw)-(q.dz||0)*Math.cos(p.yaw));
      if(!q.sits && !(q.talking>0) && !q.mouth && !(q.listener>0) && !q.committed) {
        if(p.v<2.1 && q.link==null && !q.shop && !q.phone) q.wave=2.6;
        this.news.push({k:'greet',person:q,say:q.vendor,X:q.X,Z:q.Z,f:q.f,who:q.who});
      }
    }
    if(q.notice>0) q.notice=Math.max(0,q.notice-dt);
    if(q.notice>0 || q.listener>0 || q.talking>0 || q.look || q.gaze || q.wait>0 || q.companion && d<15) {
      const partner=q.listener>0 || q.talking>0 ? q.partner : q.companion;
      const pair=partner?.here;
      const scan=q.wait>0 && !q.notice ? .75*Math.sin(q.wait*3.1) : 0;
      const glance=q.notice>0 && q.notice<1.68;
      const dx=glance?p.x-q.X:pair?partner.X-q.X:0;
      const dz=glance?p.z-q.Z:pair?partner.Z-q.Z:0;
      const delta=Math.atan2(dx,-dz)-(q.yaw||0);
      const limit=glance?.88:.41;
      const bearing=glance || pair ? Math.atan2(Math.sin(delta),Math.cos(delta))-(q.chest||0) : scan;
      let aim=Math.max(-limit,Math.min(limit,bearing));
      if(q.wave) aim*=.72;
      if(glance) aim*=Math.min(1,q.notice*2);
      if(pair && !glance) aim+=.065*Math.sin((this.time?.value||0)*2.7+(q.face||0));
      const focus=glance || pair || scan ? Math.max(-6,Math.min(6,(bearing-(q.look||0))*14)) : 0;
      q.gaze=(q.gaze||0)+(focus-(q.gaze||0))*Math.min(1,dt*22);
      q.look=(q.look||0)+(aim-(q.look||0))*Math.min(1,dt*(glance?8:5));
      if(!aim && Math.abs(q.look)<.001) q.look=0;
      if(!focus && Math.abs(q.gaze)<.001) q.gaze=0;
    }
    // Only startle someone still in the path. Do not trigger a jump as a
    // rider passes safely alongside or pulls away.
    const threat=d<1.9 && Math.abs(p.v)>4.2 && !q.sits &&
      (q.X-p.x)*Math.sin(p.yaw)-(q.Z-p.z)*Math.cos(p.yaw)>0 &&
      Math.abs((q.X-p.x)*Math.cos(p.yaw)+(q.Z-p.z)*Math.sin(p.yaw))<.57;
    if (threat && !q.step && !q.hop) { q.hop = .45; if (!(this.scared > 0)) { this.scared = 3.5; this.news.push({ k: 'scare', person: q, X: q.X, Z: q.Z, f: q.f, who: q.who }); } } if (q.hop > 0) q.hop = Math.max(0, q.hop - dt); if (q.wave > 0) { q.wave = Math.max(0, q.wave - dt); const u = Math.min(1, (2.6 - q.wave) * 4, q.wave * 4); return u < 1 ? u : 1.5 + .5 * Math.sin(this.time.value * 11); } return -1;
  }
  stay(p, dt, bell, eye) {
    this.pairs.length = 0;
    const T = this.time.value, I = Math.floor(eye.x / 60), J = Math.floor(eye.z / 60); this.waved = Math.max(0, (this.waved || 0) - dt); this.scared = (this.scared || 0) - dt; this.cafe=null; this.around = 0; this.groupX = this.groupZ = 0;
    for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (const q of this.cell.get(i * 4096 + j) || NONE) {
      if (q.shop) errand(q,this.hour ?? 16,T,dt,this);
      else if(q.market) q.here=this.hour>6 && this.hour<20;
      else if (q.here === undefined || Math.hypot(q.x - eye.x, q.z - eye.z) > 34) { if (q.mood === undefined) { const s = this.city.nearestStreet(q.x, q.z, () => true, 40); q.mood = s ? s.edge.mood : 1; } q.here = q.terrace ? this.hour > 10 && this.hour < 23 : q.cinema ? this.hour > 11 && this.hour < 23 : q.vendor ? true : q.guard ? this.hour > 6.5 && this.hour < 23.5 : q.wake < awake(q.mood, this.hour ?? 16) * (q.sits ? q.mood ? 1.25 : .5 : q.mood ? .95 : .16); } if (!q.here) { q.X = 1e6; continue; }
      const dx = q.X - p.x, dz = q.Z - p.z, d = Math.hypot(dx, dz); if (d < 20) {
        this.around++;
        if((q.terrace || q.sits && !q.guard || q.shop?.type===5 && !q.visit) &&
            (!this.cafe || d<this.cafe.d) && !obstructed(this.city,p,dx,dz))
          this.cafe={x:dx,z:dz,d};
        if (q.pair && (!q.shop || q.available) && d < 20 && !obstructed(this.city,p,dx,dz)) {
          q.pair.distance = d;
          this.pairs.push(q.pair);
        }
        this.groupX += dx / Math.max(2, d);
        this.groupZ += dz / Math.max(2, d);
      }
      if(d<9 || q.step || q.ox || q.oz) giveWay(q,p,dt,d,this.city);
      q.X=q.x+q.ox;
      q.Z=q.z+q.oz;
      const w=this.react(q,p,dt,d,bell);
      // Vary the pause between sips and the length of a gesture. A listener
      // puts down their drink before replying and a guard stays seated.
      const clock=T*(.83+.33*q.wake)+q.ph*38;
      const sip=q.sits && !q.guard && !(q.listener>0 || q.talking>0)
        ? Math.max(0,Math.min(1,(Math.sin(clock*.34)-.82)*8)) : 0;
      if(q.sits) q.drink=(q.drink||0)+Math.max(-dt*1.95,Math.min(dt*1.95,sip-(q.drink||0)));
      let pose=q.sits ? 6+q.drink : q.phone ? 8 :
        3+Math.max(0,Math.sin(clock*.36))*(1+.85*Math.sin(clock*2.15));
      if (q.vendor && d < 8) pose=3.45+.32*Math.sin(clock*2.15);
      if (q.shop) {
        if (q.walking) pose = -1;
        else if (q.served || !q.visit) {
          const listening=q.visit ? q.shop.staff.seller.talking>0 : q.shop.staff.customer?.talking>0;
          pose=3.12+.11*Math.sin(T*1.6+q.ph*6)+(listening?.22:0)+1.44*(q.collect||0);
        }
        else pose = q.visit===2 ? 8 : 3;
      }
      if(d<21 || q.talking>0 || q.listener>0)
        pose=converse(q,p,pose,dt,T);
      else if(q.chest) {q.chest=0; q.gesture=undefined;}
      if(q.listener>0) q.listener-=dt;
      if(q.talking>0) q.talking-=dt;
      this.show(q,eye,q.yaw,w>=0?w:pose,q.sits ? .03 : q.hop ? Math.sin(q.hop/.45*Math.PI)*.16 : 0);
    }
    const f = this.pitch; if (f && Math.hypot(f.x - p.x, f.z - p.z) < 170) this.football(f, p, dt, eye); if (this.ball) this.ball.visible = !!f && Math.hypot(f.x - p.x, f.z - p.z) < 170;
  }
  football(f, p, dt, eye) {
    const b = f.b, k = Math.exp(-dt * .55); b.x += b.vx * dt; b.z += b.vz * dt; b.vx *= k; b.vz *= k; b.vy -= 9.8 * dt; b.h += b.vy * dt; if (b.h < .11) { b.h = .11; b.vy = b.vy < -1 ? -b.vy * .5 : 0; } const o = Math.hypot(b.x - f.x, b.z - f.z); if (o > 9.4) { b.vx -= (b.x - f.x) / o * 14 * dt; b.vz -= (b.z - f.z) / o * 14 * dt; }
    const pd = Math.hypot(b.x - p.x, b.z - p.z); if (pd < .8 && Math.abs(p.v) > 1) { b.vx = Math.sin(p.yaw) * p.v * 1.5; b.vz = -Math.cos(p.yaw) * p.v * 1.5; b.vy = 2.5; this.kicked(b, p); }
    let near = null, D = 1e9; for (const q of f.team) { const d = Math.hypot(b.x + b.vx * .4 - q.X, b.z + b.vz * .4 - q.Z); q.d = d; if (d < D && f.last !== q) { D = d; near = q; } }
    for (const q of f.team) { const go = q === near, a = q.a * .785 + this.time.value * .05, tx = go ? b.x + b.vx * .25 : f.x + Math.cos(a) * 6 + (b.x - f.x) * .35, tz = go ? b.z + b.vz * .25 : f.z + Math.sin(a) * 6 + (b.z - f.z) * .35, dx = tx - q.X, dz = tz - q.Z, d = Math.hypot(dx, dz), v = go ? 3.9 : d > .8 ? 1.9 : 0; q.v += (v - q.v) * Math.min(1, dt * 5); if (d > .05) { q.X += dx / d * Math.min(d, q.v * dt); q.Z += dz / d * Math.min(d, q.v * dt); } const want = v ? Math.atan2(dx, -dz) : Math.atan2(b.x - q.X, -(b.z - q.Z)); q.yaw += Math.atan2(Math.sin(want - q.yaw), Math.cos(want - q.yaw)) * Math.min(1, dt * 7);
      if (go && Math.hypot(b.x - q.X, b.z - q.Z) < .75) { const m = f.team[(q.a + 2 + Math.floor(this.r() * 5)) % 8], x = m.X - b.x, z = m.Z - b.z, l = Math.hypot(x, z) || 1, s = 4.5 + l * .55; b.vx = x / l * s; b.vz = z / l * s; b.vy = 1 + this.r() * 3; f.last = q; this.kicked(b, p); }
      q.ph += q.v * dt / (this.stride(q)*1.15); this.show(q, eye, q.yaw, q.v > .3 ? -1 : 3); }
    this.ball.position.set(b.x, b.h, b.z); this.ball.rotation.x -= Math.hypot(b.vx, b.vz) * dt * 4;
  }
  kicked(b, p) { const x = b.x - p.x, z = b.z - p.z, d = Math.hypot(x, z); if (d < 60) this.news.push({ k: 'kick', pan: (x * Math.cos(p.yaw) + z * Math.sin(p.yaw)) / Math.max(3, d), far: d / 70 }); }
  /** The nearest person ahead who could say something. */
  someone(p) { const I = Math.floor(p.x / 60), J = Math.floor(p.z / 60), fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = null, D = 11; const see = q => { const x = q.X - p.x, z = q.Z - p.z, d = Math.hypot(x, z); if (d < D && x * fx + z * fz > d * .45 && !obstructed(this.city,p,x,z)) { D = d; best = q; } }; for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (const q of this.cell.get(i * 4096 + j) || NONE) if (q.here) see(q); for (const q of this.people) if (!q.off) see(q); return best; }
  /** How many cars, mopeds and walkers belong here at this hour: what the streets around ask for, each by its kind. */
  pulse(p) {
    const h = this.hour ?? 16, q = this.want ||= { cars: 0, mopeds: 0, people: 0 }, tab = [0, 1, 2].map(w => [0, 1, 2, 3, 4, 5, 6, 7].map(m => much(m, w, h))), L = this.near4 ||= [[], [], []]; let a = 0, b = 0, c = 0, top = 0; for (const k in this.on) this.on[k] = this[k].reduce((n, o) => n + !o.off, 0); for (const l of L) l.length = 0;
    if (!this.trafficCells) {
      this.trafficCells = new Grid(150);
      for (const e of this.city.edges) this.trafficCells.addSegment(e.mx, e.mz, e.mx, e.mz, e);
    }
    // More foot traffic where shops are open. Quiet residential blocks
    // retain the original hour-by-hour population.
    if(h>=8 && h<20.5) {
      tab[2][SHOPS]*=1.28;
      tab[2][MEDINA]*=1.22;
      tab[2][AVENUE]*=1.10;
    }
    this.trafficCells.near(p.x, p.z, 215, e => { const x = e.mx - p.x, z = e.mz - p.z; if (x > 225 || x < -225 || z > 225 || z < -225) return; const d = Math.hypot(x, z), k = e.len / 100 * e.busy; if (d < 215 && road(e)) { const w = tab[0][e.mood] * k; a += w; L[0].push(e, w); if (main(e)) { const u = tab[1][e.mood] * k; b += u; L[1].push(e, u); } if (line(e)) L[2].push(e, w); } if (d < 105) { c += tab[2][e.mood] * k; top = Math.max(top, tab[2][e.mood]); } });
    const some = v => v < 1 ? this.r() < v ? 1 : 0 : Math.round(v); q.cars = Math.min(this.cars.length, a * 1.15); q.mopeds = Math.min(this.mopeds.length, some(b * 1.2)); q.people = Math.min(this.people.length, some(c)); q.cars = some(q.cars); this.top = top || 1; this.sum = L.map(l => { let s = 0; for (let i = 1; i < l.length; i += 2) s += l[i]; return s; }); this.level = tab; this.calm = Math.max(0, 1 - c / 45);
  }
  /** Is there one too many of them, and this one where nobody looks? Then it goes. */
  spare(o, n, want, p, near) { if (n <= want) return false; const x = o.X - p.x, z = o.Z - p.z, d = Math.hypot(x, z); return d > near || d > near * .4 && x * Math.sin(p.yaw) - z * Math.cos(p.yaw) < -d * .2; }
  /** Puts a car on a street some way off, a busy one more likely than a quiet one. */
  spawn(o, p, near, far, ok, first) {
    const which = ok === line ? 2 : ok === main ? 1 : 0, l = this.near4[which], all = this.sum[which]; if (!(all > 0)) return false; for (let k = 0; k < 6; k++) { let u = this.r() * all, i = 0; while (i < l.length - 2 && (u -= l[i + 1]) > 0) i += 2; const e = l[i]; if (o.taxi && e.mood === VILLA && this.r() > .12) continue; const S = this.r() * e.len, g = e.path.at(S), s = { x: g.x, z: g.z, s: S }, D = Math.hypot(s.x - p.x, s.z - p.z); if (D < (first ? (p.starting ? 36 : 15) : near) || D > far + 15) continue;
      if (first && k < 4 && D > 85 && this.r() < .82) continue;
      if(o.car && this.mopeds.some(c=>c!==o && c.delivery && !c.off && Math.hypot(c.X-s.x,c.Z-s.z)<8)) continue;
      if (o.car && this.cars.some(c => c !== o && !c.off && c.X !== undefined && Math.hypot(c.X - s.x, c.Z - s.z) < 9.5)) continue; o.edge = e; o.dir = e.one || this.r() < .5 ? 1 : -1; o.s = o.dir > 0 ? s.s : e.len - s.s; o.off = false; o.X = undefined;
      o.dodge = o.dg = o.ghost = o.wait = o.stuck = o.long = o.hc = o.tooted = o.braking = 0;
      o.plan = null; o.reaction = 0; o.py = undefined; return true; } return false;
  }
  approach(o, ok, free) {
    const e = o.edge, distance = e.len - o.s;
    if (distance > 42) return free;
    if (!o.plan) {
      const n = o.dir > 0 ? e.b : e.a;
      const end = e.path.at(o.dir > 0 ? e.len : 0, P);
      let best = -Infinity;
      for (const q of this.city.adj[n]) {
        if (q === e || !ok(q) || (q.one && q.b === n)) continue;
        const dir = q.a === n ? 1 : -1;
        const g = q.path.at(dir > 0 ? 1 : q.len - 1, P2);
        const cosine = (g.dx * end.dx + g.dz * end.dz) * dir * o.dir;
        const rank = this.r() + cosine * .7 + (q.mood === VILLA ? -.5 : q.mood === AVENUE ? .25 : 0) + (q.mood === e.mood ? .1 : 0);
        if (rank > best) { best = rank; o.plan = { edge: q, dir, cosine }; }
      }
      o.plan ||= { edge: e, dir: -o.dir, cosine: -1, exit: !!e.one };
    }
    return bendSpeed(distance, o.plan.cosine, free, this.wet, o.model === 'bus');
  }
  next(o) {
    const plan = o.plan;
    o.plan = null;
    if (plan.exit) { o.off = true; return; }
    o.edge = plan.edge;
    o.dir = plan.dir;
    o.s = 0;
  }
  step(o, dt, v, off) { const e = o.edge, p = e.path.at(o.dir > 0 ? o.s : e.len - o.s, P); if (o.car && o.X !== undefined) { const lag = Math.hypot(p.x - p.dz * o.dir * off - o.X, p.z + p.dx * o.dir * off - o.Z); o.s += v * dt * Math.max(0, Math.min(1, 1.5 - lag / 5)); } else o.s += v * dt; o.dx = p.dx * o.dir; o.dz = p.dz * o.dir; const x = p.x - o.dz * off, z = p.z + o.dx * off; if (o.X === undefined) { o.X = x; o.Z = z; o.yaw = Math.atan2(o.dx, -o.dz); } const k = 1 - Math.exp(-dt * 5 * (o.car ? Math.min(1, v / 1.6) : 1)), X0 = o.X, Z0 = o.Z; { let ex = (x - o.X) * k, ez = (z - o.Z) * k; if (o.car) { const m = Math.hypot(ex, ez), M = (v * 1.35 + .05) * dt; if (m > M) { ex *= M / m; ez *= M / m; } } o.X += ex; o.Z += ez; } if (o.car && dt > .001) { o.mx = (o.X - X0) / dt; o.mz = (o.Z - Z0) / dt; } let d = Math.atan2(o.dx, -o.dz) - o.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.yaw += d * (1 - Math.exp(-dt * 4)); }
  /** Speed c may keep behind the cars ahead of it. */
  behind(c, want) { const l = this.cars, x = c.X, z = c.Z, R = 14 + c.v * (this.wet ? 2.2 : 1.6); for (let i = 0; i < l.length; i++) { const o = l[i]; if (o === c || o.off || o.X === undefined) continue; const X = o.X - x, Z = o.Z - z; if (X > R || X < -R || Z > R || Z < -R) continue;
    const alignment = o.dx*c.dx+o.dz*c.dz;
    if (Math.abs(alignment)<.83) {
      want = crossingSpeed(c,o,want,this.wet);
      continue;
    }
    if (alignment < 0) continue; if (o.id > c.id && -(X * o.dx + Z * o.dz) > 0 && Math.abs(X * -o.dz + Z * o.dx) < 1.6) continue; /* each before the other: one of them goes first */ const w = Math.max(0, (gap(c, o.X, o.Z, 1.6) - (this.wet ? 3.2 : 2.2) - (o.half - 2.1)) * (this.wet ? .65 : .9)); if (w < want) want = w; } return want; }
  slip(c, want) { const l = this.cars; for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.off || o.X === undefined) continue; const x = o.X - c.X, z = o.Z - c.Z; if (x > 13 || x < -13 || z > 13 || z < -13) continue; const f = x * c.dx + z * c.dz; if (f > 0 && f < 6 + o.half && Math.abs(x * -c.dz + z * c.dx) < 1.35) want = Math.min(want, Math.max(0, (f - o.half - 1.4) * 1.5)); } return want; }
  drive(c, dt, p, eye, first, fx, fz) {
      c.car = true; const way = c.model === 'bus' ? line : road; if (!c.off && this.spare(c, this.on.cars, this.want.cars, p, 95)) { c.off = true; this.on.cars--; return; } if (c.off || Math.hypot(c.X - p.x, c.Z - p.z) > 235) { if (!c.off) { c.off = true; this.on.cars--; } if (this.on.cars >= this.want.cars || way === line && (this.hour < 5.5 || this.hour > 23.2)) return; if (!this.spawn(c, p, 95, 215, way, first)) return; this.on.cars++; c.v = 7; }
      let want = c.edge.mood === VILLA ? 6.8 : [13, 11, 9, 6.5][c.edge.kind];
      if (this.wet) want *= .84;
      if (c.X !== undefined) { const g = gap(c, p.x, p.z, 1.55), X = p.x - c.X, Z = p.z - c.Z, l = X * c.dx + Z * c.dz, s = X * -c.dz + Z * c.dx, vl = p.v * (fx * c.dx + fz * c.dz), vs = p.v * (fz * c.dx - fx * c.dz);
        // the rider matters while near: give room, follow or pass, and brake for what will happen in the next three seconds
        if (c.ghost > 0) { c.ghost -= dt; want = Math.min(want, 2.4); } else {
          const by = l > -c.half - 1 && l < 26 + c.v && Math.abs(s) < 1.95 && Math.abs(vs) < 2.6; if (by) { const lane = c.edge.one ? 0 : Math.min(c.edge.w * .22, 3.2), most = c.edge.w / 2 - 1; c.dodge = Math.max(-most - lane, Math.min(most - lane, (c.dg || 0) + (s >= 0 ? s - 1.95 : s + 1.95))); } else if (c.dodge && (l < -5 || l > 34)) c.dodge = 0;
          want = Math.min(want, Math.max(0, (g - (this.wet ? 2.35 : 1.6)) * (this.wet ? .87 : 1.1) + Math.max(0, vl) * .8)); if (l > -1 && l < 45 && vl < c.v) for (let t = .25; t < 3.1; t += .25) if (Math.abs(s + vs * t) < 1.6 && Math.abs(l + (vl - c.v) * t) < c.half + 1.4) { want = Math.min(want, vl > 1 ? vl * .8 : t < 2.2 ? 0 : 3); break; } }
        { const yx = Math.sin(c.yaw), yz = -Math.cos(c.yaw), a = X * yx + Z * yz, b = Math.abs(X * -yz + Z * yx); let hit = a > -.5 && a < c.half + 1.3 + c.v * (this.wet ? .83 : .55) && b < 1.45 + Math.min(.5, c.v * .06); const rx = p.v * fx - (c.mx || 0), rz = p.v * fz - (c.mz || 0); for (let t = .1; t < 1.3 && !hit; t += .15) { const u = X + rx * t, w = Z + rz * t; hit = Math.abs(u * yx + w * yz) < c.half + .7 && Math.abs(u * -yz + w * yx) < 1.5; } if (hit) { want = 0; if (c.v > 2) c.v = Math.max(want, c.v - 7 * dt); } }
        if (g < 6 && c.v < 1) { if (!c.tooted) { c.tooted = 8; this.horn = { pan: -(X * -fz + Z * fx) / Math.max(4, Math.hypot(X, Z)) }; this.news.push({ k: 'wait', X: c.X, Z: c.Z }); } if ((c.wait = (c.wait || 0) + dt) > 2) { c.wait = 0; c.ghost = 4.5; c.dodge = s > 0 ? -2 : 2; } } else c.wait = 0;
        if (Math.abs(s) > 1.3 && Math.abs(s) < 2.05 && Math.abs(l) < c.half && !(c.cl > 0) && Math.hypot(c.dx * c.v - fx * p.v, c.dz * c.v - fz * p.v) > 6) { c.cl = 5; this.news.push({ k: 'close', pan: Math.sign(X * -fz + Z * fx) * -.8 }); } c.cl -= dt; c.hc -= dt; want = this.behind(c, want); c.halt = 0; want = this.yields(c, want); }
      if(c.X!==undefined) want=followDelivery(c,this.mopeds,want,this.wet);
      want = this.approach(c, way, want);
      const limit = signalSpeed(c, this.time.value, want, this.wet);
      if (limit < want) { c.long = c.stuck = 0; c.halt = 1; want = limit; }
      if (c.tooted > 0) c.tooted -= dt; else c.tooted = 0; c.stuck = c.v < .2 ? (c.stuck || 0) + dt : 0; c.long = c.v < .2 ? (c.long || 0) + dt : Math.max(0, (c.long || 0) - dt * 2); if (c.long > 8) { const X = c.X - p.x, Z = c.Z - p.z, d = Math.hypot(X, Z); if (d > 55 || d > 16 && X * fx + Z * fz < -d * .5) { c.off = true; this.on.cars--; c.stuck = c.long = 0; return; } }
      want = pullAway(c,want,dt);
      // Limit acceleration on pull-away and hold the brake lights through short stops.
      c.braking = want < c.v - .35 || want < .35 ? .36 : Math.max(0, (c.braking || 0) - dt);
      const accel = c.model === 'bus' ? 1.4 : 2.2 + c.id * .1;
      c.v += Math.max((this.wet ? -6.8 : -9) * dt, Math.min(accel * dt, want - c.v)); this.step(c, dt, c.v, (c.edge.one ? 0 : Math.min(c.edge.w * .22, 3.2)) + (c.dg = (c.dg || 0) + ((c.dodge || 0) - (c.dg || 0)) * Math.min(1, dt * 1.6))); if (c.s >= c.edge.len) { this.next(c); if (c.off) { this.on.cars--; return; } } this.hitCar(c, p); if (Math.hypot(c.X - eye.x, c.Z - eye.z) < c.half + .75 && eye.y < 5) return; const D = Math.hypot(c.X - eye.x, c.Z - eye.z), far = D > (this.near || 40) * 2 ? 2 : D > (this.near || 40) ? 1 : 0, m = this.fleet[c.model][far]; if (this.unseen(c.X - eye.x, c.Z - eye.z, D, 24)) { c.py = c.yaw; return; } const i = m.count++; const oy = c.py ?? c.yaw; c.py = c.yaw; const w = Math.atan2(Math.sin(c.yaw - oy), Math.cos(c.yaw - oy)) / Math.max(dt, .001) * 2.6 / Math.max(2, c.v); c.st = (c.st || 0) + (Math.max(-.5, Math.min(.5, w)) - (c.st || 0)) * Math.min(1, dt * 8); c.spin = (c.spin + c.v * dt / .31) % 6.2832; place(m.instanceMatrix.array, i, c.X, 0, c.Z, c.yaw); m.setColorAt(i, c.color); m.spin.setXYZ(i, c.spin, c.st, c.braking > 0 ? -c.id : c.id); place(this.shade.instanceMatrix.array, this.na, c.X, 0, c.Z, c.yaw, c.half > 3 ? 1.4 : 1, 1, c.half / 2.15); place(this.beam.instanceMatrix.array, this.na++, c.X + Math.sin(c.yaw) * (c.half - 2.1), 0, c.Z - Math.cos(c.yaw) * (c.half - 2.1), c.yaw);
  }
  /** They keep to the right and slip past. */
  moped(c, dt, p, eye, first) {
      if(c.drop && Math.hypot(c.X-p.x,c.Z-p.z)>90) cancelStop(c);
      c.car = true; if (!c.drop && !c.off && this.spare(c, this.on.mopeds, this.want.mopeds, p, 85)) { c.off = true; this.on.mopeds--; return; } if (c.off || Math.hypot(c.X - p.x, c.Z - p.z) > 240) { if (!c.off) { c.off = true; this.on.mopeds--; } if (this.on.mopeds >= this.want.mopeds || !this.spawn(c, p, 90, 200, main, first)) return; this.on.mopeds++; c.v = 8; c.shirt ||= cloth0[Math.floor(this.r() * cloth0.length)]; }
      if(c.delivery) {
        rideDelivery(this,c,p,dt,main);
        if(c.off || (c.idle>8 && Math.hypot(c.X-p.x,c.Z-p.z)>80)) {
          c.off=true; this.on.mopeds--; return;
        }
        c.hc-=dt;
      } else {
        let want = this.wet ? 7.8 : 9.5, side = 0; if (c.X !== undefined) { const X = p.x - c.X, Z = p.z - c.Z, l = X * c.dx + Z * c.dz, s = X * -c.dz + Z * c.dx; if (l > -1.5 && l < 22 && Math.abs(s) < 1.65) side = s > .3 ? -1.7 : s < -.3 ? 1.2 : -1.7; const vx = Math.sin(p.yaw) * p.v - c.dx * c.v, vz = -Math.cos(p.yaw) * p.v - c.dz * c.v; c.hc -= dt; for (let t = 0; t < 1.9 && l > -1; t += .15) if (Math.hypot(X + vx * t, Z + vz * t) < 1.35) { want = 0; if (c.v > want) c.v = Math.max(want, c.v - 6 * dt); break; } want = this.yields(c, this.slip(c, want)); }
        if(c.X!==undefined) want=followDelivery(c,this.mopeds,want,this.wet);
        want = this.approach(c, main, want);
        want = signalSpeed(c, this.time.value, want, this.wet);
        c.v += Math.max((this.wet ? -6.8 : -9) * dt, Math.min(3.4 * dt, want - c.v)); c.dg = (c.dg || 0) + (side - (c.dg || 0)) * Math.min(1, dt * 2); this.step(c, dt, c.v, Math.max(1, c.edge.w * (c.edge.one ? .32 : .5) - 1) + c.dg); if (c.s >= c.edge.len) { this.next(c); if (c.off) { this.on.mopeds--; return; } }
      }
      if (Math.hypot(c.X - p.x, c.Z - p.z) < .95) this.hitCar(c, p); if (Math.hypot(c.X - eye.x, c.Z - eye.z) < .9) return;
      const far = Math.hypot(c.X - eye.x, c.Z - eye.z); if (far > 54 + 65 * (this.fine || 1) || this.unseen(c.X - eye.x, c.Z - eye.z, far, 13)) return; const bike = this.mped[far < 13 ? 0 : 1]; place(bike.instanceMatrix.array, bike.count, c.X, 0, c.Z, c.yaw);
      if(c.delivery) {
        bank(bike.instanceMatrix.array,bike.count,c.lean);
        const n=this.cargo.count++, m=this.cargo.instanceMatrix.array;
        place(m,n,c.X,0,c.Z,c.yaw); bank(m,n,c.lean);
        this.cargo.setColorAt(n,bagColors[c.delivery]);
      }
      bike.setColorAt(bike.count++, c.color); const x = c.X, z = c.Z; c.X -= Math.sin(c.yaw) * .14; c.Z += Math.cos(c.yaw) * .14; const body = c.color; c.color = c.shirt; this.show(c, eye, c.yaw, 9, .33); if (c.delivery || c.ph < .75) { const k = (this.cast[c.who] || this.cast[0]).skull, b = k[1] - .02; place(this.hat.instanceMatrix.array, this.hats, c.X - Math.sin(c.yaw) * b, .33 + k[0] + .075, c.Z + Math.cos(c.yaw) * b, c.yaw+(c.look||0)); if(c.delivery) bank(this.hat.instanceMatrix.array,this.hats,c.lean);
        this.hat.setColorAt(this.hats++, c.delivery ? bagColors[c.delivery] : MOPEDS[Math.floor(c.ph * 97) % MOPEDS.length]); } c.color = body; c.X = x; c.Z = z;
  }
  /** People keep to the pavement; at a crossing they wait for a gap, then go over. */
  walk(q, dt, p, eye, bell, first, fx, fz) {
    if(q.order) {
      const pose=customerStep(this,q,p,dt);
      this.show(q,eye,q.yaw,pose);
      return;
    }
    const W = this.city.walks; if (!q.paid && !q.off && this.spare(q, this.on.people, this.want.people, p, 45)) { q.off = true; this.on.people--; return; } if (q.off || Math.hypot(q.X - p.x, q.Z - p.z) > 105) { if (!q.off) { q.off = true; this.on.people--; } if (this.on.people >= this.want.people) return; const a = this.r() * 6.28, l = first ? 8 : 42, d = l + this.r() * (95 - l), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, i = W.pick(x, z, () => this.r()); if (i < 0 || this.level[2][this.kind(i)] < this.top * this.r()) return; W.put(q, i, () => this.r()); const g = W.pts, X = g[q.from * 2] + q.dx * q.s, Z = g[q.from * 2 + 1] + q.dz * q.s, D = Math.hypot(X - p.x, Z - p.z); if (D > 100 || D < (first ? 5 : 38)) return; q.off = false; q.carry=false; q.notice=q.gaze=q.look=q.avoid=0; q.voice = null; this.on.people++; q.keep = .12 + this.r() * .3; q.X = X - q.dz * q.keep; q.Z = Z + q.dx * q.keep; q.yaw = Math.atan2(q.dx, -q.dz); }
    const dx = q.X - p.x, dz = q.Z - p.z, d = Math.hypot(dx, dz), w = this.react(q, p, dt, d, bell), over = W.over[q.link], g = W.pts; let pose = w;
    if (over && q.wait > 0) { q.wait += dt; q.ask = (q.ask || 0) - dt; if (q.ask <= 0) { q.ask = .3; if (q.wait > .6 && this.gap(q, p, fx, fz)) q.wait = 0; else if (q.wait > 14) { q.tired = true; const t = q.from; q.from = q.to; q.to = t; q.dx *= -1; q.dz *= -1; W.next(q, () => this.r()); } } }
    let pace = this.wet && !q.umbrella ? 1.24 : 1, stepAside = 0;
    if (d < 50) {
      const key = Math.floor(q.X / 2) * 65536 + Math.floor(q.Z / 2);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (let other = this.footways.get(key + i * 65536 + j); other; other = other.behind) {
          if (other === q || other.off) continue;
          const x = other.X - q.X, z = other.Z - q.Z;
          const front = x * q.dx + z * q.dz, lateral = z * q.dx - x * q.dz;
          if (front < -.65 || front > 1.65 || Math.abs(lateral) > .76) continue;
          const together = other.dx * q.dx + other.dz * q.dz > .6;
          if (together && front > 0 && Math.abs(lateral) < .57) {
            const follow = other.wait > 0 || other.order ? 0 : other.pace / q.pace;
            pace = Math.min(pace, Math.max(0, follow + (front - 1.08) * 1.8));
          }
          // Oncoming walkers pass on the right, a queue fans out at the kerb.
          const side = together && lateral > 0 ? -1 : 1;
          stepAside += side * (.76 - Math.abs(lateral)) * (1 - Math.abs(front) / 1.7);
        }
      }
    }
    const hold=q.wait>0, moving=w<0 && !hold;
    const advance=moving ? (over?Math.max(1.55,q.pace*1.15):q.pace*pace)*dt : 0;
    if(moving) {
      q.s+=advance;
      if(q.s>=q.len) {
        const s=q.s-q.len;
        W.next(q,()=>this.r());
        q.s=s;
      }
      if(over) this.over.push(q);
    }
    // Scan both lanes before crossing. Yield early to the path of a moving bike.
    const ahead = dx * fx + dz * fz, lateral = -dx * fz + dz * fx;
    const pass = !over && p.v > 2 && ahead > 0 && ahead < p.v * 1.35 && Math.abs(lateral) < 1.55;
    const room=!over && q.notice>0 && q.notice<1.63 && d<11 && Math.abs(lateral)<2.1;
    const yieldSide = room ? q.makeRoom*.70*Math.min(1,q.notice*3) : pass ? (lateral < 0 ? -1 : 1) * (fx * q.dx + fz * q.dz) * .46 : 0;
    // Take a shorter step if a full one would hit a wall or a stall.
    let desired=yieldSide+Math.max(-.4,Math.min(.4,stepAside));
    if(!over && d<12 && Math.abs(desired)>.05) {
      const along=Math.min(q.len,q.s+.26);
      const x=g[q.from*2]+q.dx*along-q.dz*q.keep;
      const z=g[q.from*2+1]+q.dz*along+q.dx*q.keep;
      while(Math.abs(desired)>.05 &&
            this.city.clearance(x-q.dz*desired,z+q.dx*desired,.34)<.32)
        desired*=.5;
      if(Math.abs(desired)<=.05) desired=0;
    }
    // Change lateral direction over the next planted step.
    const contactPhase=Math.abs(Math.sin((q.ph-.16)*Math.PI*2));
    q.avoid ??= 0;
    q.avoid+=(desired-q.avoid)*Math.min(1,dt*(3.25+contactPhase*2.8));
    const k=1-Math.exp(-dt*4), s=Math.min(q.s,q.len);
    const offset=over && !hold ? q.keep*2.2 : q.keep+q.avoid;
    const mx=(g[q.from*2]+q.dx*s-q.dz*offset-q.X)*k;
    const mz=(g[q.from*2+1]+q.dz*s+q.dx*offset-q.Z)*k;
    let stepX=mx, stepZ=mz;
    if(d<1.6 && d>.01 && moving) {
      // Limit the emergency step to a walking pace. Keep forward motion
      // along the pavement when the extra sideways movement is blocked.
      const push=Math.min(1.3,(1.6-d)*8)*dt/d;
      if(this.city.clearance(q.X+mx+dx*push,q.Z+mz+dz*push,.34)>=.32) {
        stepX+=dx*push;
        stepZ+=dz*push;
      }
    }
    if(!over && d<12 && Math.abs(q.avoid)>.001 &&
        this.city.clearance(q.X+stepX,q.Z+stepZ,.34)<.32) {
      const along=q.dx*mx+q.dz*mz;
      stepX=q.dx*along;
      stepZ=q.dz*along;
      q.avoid=0;
    }
    q.X+=stepX;
    q.Z+=stepZ;
    const across=moving && !over ? q.dx*stepZ-q.dz*stepX : 0;
    const forward=q.dx*stepX+q.dz*stepZ;
    const distance=Math.hypot(stepX,stepZ);
    if(w<0 && distance>dt*.12) {
      q.ph+=distance/this.stride(q);
      pose=-1;
    } else if(w<0) pose=3;
    const angle=Math.max(-.69,Math.min(.69,Math.atan2(across,Math.max(forward,.001))));
    const turn=Math.atan2(q.dx,-q.dz)-q.yaw+angle;
    q.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*7));
    this.show(q,eye,w<0?q.yaw:Math.atan2(-dx,dz),pose,q.hop?Math.sin(q.hop/.45*Math.PI)*.16:0);
  }
  /** What kind of street a piece of pavement belongs to. */
  kind(i) { const W = this.city.walks, K = this.kinds ||= new Uint8Array(W.over.length).fill(9); if (K[i] === 9) { const a = W.a[i] * 2, b = W.b[i] * 2, s = this.city.nearestStreet((W.pts[a] + W.pts[b]) / 2, (W.pts[a + 1] + W.pts[b + 1]) / 2, () => true, 40); K[i] = s ? s.edge.mood : 1; } return K[i]; }
  /** Is there time to cross before the next car, moped, tram or bicycle? */
  gap(q, p, fx, fz) {
    const mx = q.X + q.dx * q.len / 2, mz = q.Z + q.dz * q.len / 2, need = q.len / 1.55 + .8, half = q.len / 2; const soon = (x, z, dx, dz, v, long) => { const X = mx - x, Z = mz - z, f = X * dx + Z * dz, s = Math.abs(X * -dz + Z * dx); return s < half + 1 && f > -long - 1 && f < long + 3 + v * Math.min(need, 5); };
    for (const l of [this.cars, this.mopeds]) for (const c of l) if (!c.off && c.X !== undefined && Math.abs(c.X - mx) < 70 && Math.abs(c.Z - mz) < 70 && soon(c.X, c.Z, c.dx, c.dz, c.v < .3 && c.halt > 0 ? 0 : Math.max(c.v, 2), c.half || 1)) return false;
    for (const t of this.trams) { t.path.at(t.s, P2); if (Math.hypot(P2.x - mx, P2.z - mz) < 48 && t.v > .5) return false; } return !soon(p.x, p.z, fx, fz, Math.max(0, p.v), 1);
  }
  /** Speed at which a driver still gives way to everyone on the crossing ahead. */
  yields(c, want) { for (const q of this.over) { const X = q.X - c.X, Z = q.Z - c.Z; if (X > 26 || X < -26 || Z > 26 || Z < -26) continue; const l = X * c.dx + Z * c.dz, h = c.half || 1; if (l < h - .3 || l > h + 3 + c.v * 1.5) continue; const s = X * -c.dz + Z * c.dx, u = (q.dx * -c.dz + q.dz * c.dx) * 1.6, t = Math.min(3, (l - h) / Math.max(1.5, c.v)); if (Math.min(Math.abs(s), Math.abs(s + u * t)) < 1.75 || s * (s + u * t) < 0) { c.halt = 1; want = Math.min(want, Math.max(0, (l - h - 2.2) * .8)); } } return want; }
  train(t, dt, p, eye) {
    const L = t.path.length, k = P2; t.path.at(t.s, k); const dx = p.x - k.x, dz = p.z - k.z, f = dx * k.dx + dz * k.dz, s = Math.abs(dx * -k.dz + dz * k.dx); this.tram = Math.min(this.tram, Math.hypot(dx, dz)); let want = 9; if ((f > 0 && f < 34 && s < 2.1) || tramBlocked(k,this.mopeds)) { want = 0; if (!t.rang) { t.rang = 5; this.ding = true; } } if (t.wait > 0) { t.wait -= dt; want = 0; } else if (Math.floor(t.s / 520) !== Math.floor((t.s - t.v * dt) / 520) && t.v > 5) t.wait = 9; t.rang = Math.max(0, (t.rang || 0) - dt); t.hc -= dt; t.v += Math.max(-4 * dt, Math.min(1.2 * dt, want - t.v)); t.s += t.v * dt; if (t.s > L - 6) t.s = 72; if (t.s < 72) t.s = 72; const fade = Math.min(1, (t.s - 70) / 14, (L - t.s) / 14); if (fade <= .02) return;
      for (const [o, end, flip] of SET) { const u = t.path.at(Math.max(.1, t.s + o + 4), P), x0 = u.x, z0 = u.z, w = t.path.at(Math.max(0, t.s + o - 4), P3), yaw = Math.atan2(x0 - w.x, -(z0 - w.z)), away = Math.hypot((x0 + w.x) / 2 - eye.x, (z0 + w.z) / 2 - eye.z), m = (end ? this.mEnd : this.mMid)[away > 45 ? 1 : 0]; if (away > 900) continue;
        // Outside the camera cone retain nearby cars for shadows and keep
        // all tram movement, warnings and collision checks in the simulation.
        if (this.fine<1 && (away>450 || this.unseen((x0+w.x)/2-eye.x,(z0+w.z)/2-eye.z,away,48))) continue; m.setColorAt(m.count, o > -1 ? LEAD : REAR); place(m.instanceMatrix.array, m.count++, (x0 + w.x) / 2, 0, (z0 + w.z) / 2, yaw + flip * Math.PI, 1, Math.max(.05, fade), 1); const X = p.x - (x0 + w.x) / 2, Z = p.z - (z0 + w.z) / 2, sx = Math.sin(yaw), sz = -Math.cos(yaw), al = X * sx + Z * sz, ac = X * -sz + Z * sx; if (Math.abs(al) < 4.9 && Math.abs(ac) < 1.7) { const pu = (1.7 - Math.abs(ac)) * (Math.sign(ac) || 1); p.x += -sz * pu; p.z += sx * pu; if (p.v > 2.5 && !(t.hc > 0)) { t.hc = 2; this.news.push({ k: 'crash', v: p.v, pan: 0, X: p.x, Z: p.z }); p.v *= .3; } p.v *= .9; } }
  }
  update(dt, p, coast, bell, eye) {
    this.wet = !!p.wet;
    this.headlamps.value = Math.max(this.wet ? .47 : 0,this.night.value);
    // A map jump needs the same close population as a fresh start.
    const first = !this.started || Math.hypot(p.x - this.lastX, p.z - this.lastZ) > 60;
    if(first) for(const c of this.mopeds) if(c.drop) cancelStop(c);
    this.lastX = p.x; this.lastZ = p.z; this.started = true; if (first) this.on = { cars: 0, mopeds: 0, people: 0 }; if (first || (this.beat -= dt) <= 0 || Math.hypot(p.x - this.bx, p.z - this.bz) > 60) { this.beat = 1.4; this.bx = p.x; this.bz = p.z; this.pulse(p); } this.over ||= []; this.room = Math.hypot(eye.x - p.x, eye.z - p.z) > 2 ? 1.7 : .7; /* nobody fills the picture by walking past the camera */ let a = 0, b = 0; const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw); this.horn = 0;
    for (const k in this.fleet) for (const m of this.fleet[k]) m.count = 0;
    this.na = 0; for (const c of this.cars) this.drive(c, dt, p, eye, first, fx, fz); a = this.na;
    for (const k in this.fleet) for (const m of this.fleet[k]) { this.fin(m, m.count); upload(m.spin, m.count); m.visible = m.count > 0; } this.fin(this.shade, a); this.fin(this.beam, this.headlamps.value > .02 ? a : 0); a = b = 0; this.blobs = 0; for (const c of this.cast) c.begin();
    this.cargo.count=0; this.hats = 0; for (const m of this.mped) m.count = 0; for (const c of this.mopeds) this.moped(c, dt, p, eye, first);
    for (const m of this.mped) { this.fin(m, m.count); m.visible = m.count > 0; } this.fin(this.hat, this.hats); this.hat.visible = this.hats > 0;
    this.fin(this.cargo,this.cargo.count); this.cargo.visible=this.cargo.count>0;
    // Reuse a local grid of linked lists for pedestrians sharing the same pavement.
    const cells = this.footways ||= new Map();
    cells.clear();
    for (const q of this.people) if (!q.off) {
      const key = Math.floor(q.X / 2) * 65536 + Math.floor(q.Z / 2);
      q.behind = cells.get(key);
      cells.set(key, q);
    }
    if(bell && !this.ringing && !this.waved) this.ring(p);
    this.ringing=bell;
    this.bags.count=0; this.cover.count = 0; this.over.length = 0; for (const q of this.people) this.walk(q, dt, p, eye, bell, first, fx, fz);
    this.fin(this.cover,this.cover.count);
    this.cover.visible = this.cover.count>0;
    // A paying customer joins the regular walkway and crossing simulation.
    // Keep their bag until they leave the populated area.
    if (first) this.departures.length=0;
    for(let i=this.departures.length-1;i>=0;i--) {
      const q=this.departures[i];
      if(Math.hypot(q.X-p.x,q.Z-p.z)>85) this.departures.splice(i,1);
      else if (q.points) {
        const x=q.X-p.x,z=q.Z-p.z,d=Math.hypot(x,z);
        const wave=q.committed ? -1 : this.react(q,p,dt,d,bell);
        // Hold at the side of the rider's predicted path. Never stop halfway
        // across the street or nudge a loaded bag through a shop window.
        const along=x*fx+z*fz, side=z*fx-x*fz;
        const yieldBike=!q.committed && p.v>1 && along>0 && along<p.v*1.35 &&
          Math.abs(side)<1.9 && Math.abs(side+(q.dz*fx-q.dx*fz)*q.pace*along/p.v)<1.15;
        const moving=wave<0 && !yieldBike && followExit(q,this,p,dt,fx,fz);
        this.show(q,eye,wave<0?q.yaw:Math.atan2(-x,z),wave>=0?wave:moving?-1:3,
          q.hop?Math.sin(q.hop/.45*Math.PI)*.16:0);
      } else this.walk(q,dt,p,eye,bell,false,fx,fz);
    }
    this.stay(p, dt, bell, eye);
    this.fin(this.bags,this.bags.count);
    this.bags.visible = this.bags.count>0;
    for (const c of this.cast) c.end(); this.fin(this.blob, this.blobs); a = b = 0; this.tram = 999; for (const m of this.mTram ||= [...this.mEnd, ...this.mMid]) m.count = 0;
    for (const t of this.trams) this.train(t, dt, p, eye);
    for (const m of this.mTram) { this.fin(m, m.count); m.visible = m.count > 0; } 
    const T = this.time.value, G = this.mGull; let n = 0; if (coast < 500) for (let i = 0; i < 16; i++) { const w = T * .16 + i * 1.7, R = 18 + i * 5; place(G.instanceMatrix.array, n++, p.x + Math.cos(w) * R + 20, 15 + Math.sin(T * .4 + i) * 4 + i, p.z - 30 + Math.sin(w) * R, w + Math.PI, 2.4); } this.fin(G, n);
    n = 0; const [jx, jz] = this.marks.fountain, D = Math.hypot(p.x - jx, p.z - jz); this.jet.visible = D < 260; if (D < 220) for (const q of this.pigeons) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (q.t <= 0 && d < (bell ? 16 : 5.5)) { q.t = 7 + this.r() * 5; q.T = q.t; q.w = this.r() * 6.28; this.flutter = true; } if (q.t > 0) { q.t -= dt; const u = Math.min(1, (q.T - q.t) / 1.4), e = Math.min(1, q.t / 2.2), h = Math.min(u, e); q.w += dt * .9; const R = 13 + (q.hx * 7 % 9); const tx = jx + Math.cos(q.w) * R, tz = jz + Math.sin(q.w) * R, ox = q.x, oz = q.z; q.x = q.hx + (tx - q.hx) * h * h; q.z = q.hz + (tz - q.hz) * h * h; q.y = .1 + h * (6 + q.hz * 5 % 4); q.a = Math.atan2(q.x - ox, -(q.z - oz)); } else { q.y = .1; if (this.r() < .02) q.a += (this.r() - .5) * 2; } place(this.mPig.instanceMatrix.array, n++, q.x, q.y, q.z, q.a); } this.fin(this.mPig, n);
  }
  /** What the rider can hear: nearby vehicles, the nearest tram, how many people are about. pan: -1 left, 1 right. */
  hear(p, yaw = p.yaw) {
    this.listenerYaw = yaw;
    const rx = Math.cos(yaw), rz = Math.sin(yaw), H = this.heard ||= { cars: [], tram: { d: 999, pan: 0, v: 0 }, crowd: 0 }, n = H.cars; n.length = 0;
    const vx=Math.sin(p.yaw)*p.v, vz=-Math.cos(p.yaw)*p.v;
    for(const c of [...this.cars,...this.mopeds]) {
      if(c.off || c.X===undefined) continue;
      const x=c.X-p.x, z=c.Z-p.z, d=Math.hypot(x,z);
      if(d>=48) continue;
      const h=c.ear ||= {};
      h.kind=c.model || 'scooter';
      h.d=d;
      h.pan=(x*rx+z*rz)/Math.max(2.2,d);
      h.v=c.v;
      h.vx=c.dx*c.v-vx;
      h.vz=c.dz*c.v-vz;
      h.close=-(x*h.vx+z*h.vz)/Math.max(1,d);
      h.x=x; h.z=z;
      n.push(h);
    }
    n.sort((a,b)=>a.d-b.d);
    // Find the nearest carriage for continuous wheel noise. Retain the
    // leading carriage separately for the approach and its warning gong.
    const tr=H.tram;
    tr.d=tr.front=999;
    tr.v=tr.pan=0;
    for(const t of this.trams) {
      t.path.at(t.s,P2);
      const x=P2.x-p.x,z=P2.z-p.z,front=Math.hypot(x,z);
      if(front<tr.front) {
        tr.front=front; tr.x=x; tr.z=z; tr.train=t;
        tr.vx=P2.dx*t.v-vx; tr.vz=P2.dz*t.v-vz;
        tr.frontPan=(x*rx+z*rz)/Math.max(3,front);
        tr.frontSpeed=t.v;
      }
      if(front>124) continue;
      for(const [offset] of SET) {
        t.path.at(Math.max(.1,t.s+offset),P2);
        const dx=P2.x-p.x,dz=P2.z-p.z,d=Math.hypot(dx,dz);
        if(d>=tr.d) continue;
        tr.d=d;
        tr.pan=(dx*rx+dz*rz)/Math.max(4,d);
        tr.v=t.v;
        tr.ax=dx; tr.az=dz;
      }
    }
    H.cafe=this.cafe;
    if(H.cafe) H.cafe.pan=(H.cafe.x*rx+H.cafe.z*rz)/Math.max(3,H.cafe.d);
    H.step=this.stepSound && this.time.value-this.stepSound.at<.15 ? this.stepSound : null;
    H.cup=this.cupSound && this.time.value-this.cupSound.at<.15 ? this.cupSound : null;
    this.stepSound=this.cupSound=null;
    let k = this.around || 0, side = (this.groupX || 0) * rx + (this.groupZ || 0) * rz;
    for (const q of this.people) if (!q.off) {
      const x = q.X - p.x, z = q.Z - p.z, d = Math.hypot(x, z);
      if (d < 20) { k++; side += (x * rx + z * rz) / Math.max(2, d); }
    }
    H.crowdPan = side / Math.max(1, k); H.calm = this.calm || 0; H.crowd += (Math.min(1, k / 9) - H.crowd) * .1; return H;
  }
  /** Seconds until someone riding straight on at speed v would touch a car, a moped or a person; 9 if nobody is in the way. */
  ahead(p, yaw, v) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw); let T = 9; const see = (X, Z, vx, vz, r, h, cx, cz) => { const x = X - p.x, z = Z - p.z; if (x * fx + z * fz < -2.5) return; for (let t = .2; t < Math.min(T, 3.2); t += .2) { const a = x + (vx - fx * v) * t, b = z + (vz - fz * v) * t; if (Math.abs(a * cx + b * cz) < h && Math.abs(b * cx - a * cz) < r) { T = t; return; } } };
    for (const l of [this.cars, this.mopeds]) for (const c of l) if (!c.off && c.X !== undefined && Math.abs(c.X - p.x) < 42 && Math.abs(c.Z - p.z) < 42) see(c.X, c.Z, c.dx * c.v, c.dz * c.v, l === this.cars ? 1.6 : 1, c.half + 1.1, c.dx, c.dz);
    for (const q of this.people) if (!q.off && q.X !== undefined && Math.abs(q.X - p.x) < 17 && Math.abs(q.Z - p.z) < 17) see(q.X, q.Z, (q.dx || 0) * q.pace, (q.dz || 0) * q.pace, .85, .85, fx, fz); return T;
  }
  /** Is there a vehicle within arm's reach? */
  crowded(p) { return [this.cars, this.mopeds].some(l => l.some(c => !c.off && c.X !== undefined && Math.abs((p.x - c.X) * c.dx + (p.z - c.Z) * c.dz) < c.half + .9 && Math.abs((p.x - c.X) * -c.dz + (p.z - c.Z) * c.dx) < 1.6)); }
  hitCar(c, p) { if (p.onFoot) return; const X = p.x - c.X, Z = p.z - c.Z, l = X * c.dx + Z * c.dz, s = X * -c.dz + Z * c.dx; if (Math.abs(l) < c.half + .35 && Math.abs(s) < 1.3) { const k = (1.3 - Math.abs(s)) * (Math.sign(s) || 1); p.x += -c.dz * k; p.z += c.dx * k; const rel = Math.hypot(c.dx * c.v - Math.sin(p.yaw) * p.v, c.dz * c.v + Math.cos(p.yaw) * p.v); if (rel > 3.2 && !(c.hc > 0)) { this.news.push({ k: 'crash', v: rel, pan: Math.max(-1, Math.min(1, -(X * Math.cos(p.yaw) + Z * Math.sin(p.yaw)) / 3)), X: c.X, Z: c.Z }); p.v *= .3; c.v = 0; } c.hc = 1.2; p.v *= .93; } }
  fin(m, n) { m.count = n; upload(m.instanceMatrix, n); if (m.instanceColor) upload(m.instanceColor, n); }
}
const WOMEN = [1, 2, 4, 6]; // places in the cast
const P = {}, P2 = {}, P3 = {};
const BUS = new THREE.Color('#8f1216'), LEAD = new THREE.Color(0, 0, 0), REAR = new THREE.Color(1, 0, 0), SET = [[0, 1, 0], [-8.15, 0, 0], [-15.8, 0, 0], [-23.95, 1, 1], [-32.9, 1, 0], [-41.05, 0, 0], [-48.7, 0, 0], [-56.85, 1, 1]] /* two trams of four cars, coupled */, ONEM = new THREE.Matrix4(), ONE = ONEM.elements;
