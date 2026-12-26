import * as THREE from 'three';
import { Grid, seeded } from './city.js';
import { Scatter, Shape } from './kit.js';

// The tyres sample the very same covers and repairs visible on the road.
export class RoadDetails {
  constructor(scene, city) {
    this.cells = new Grid(10);
    this.front = this.rear = null;
    const rng = seeded(17491), irons = [], patches = [];
    for (const e of city.edges) {
      if (e.kind > 4 || e.rail || e.w < 4.8) continue;
      for (let s = 14 + 31 * rng(); s < e.len - 13; s += 38 + rng() * 38) {
        const p = e.path.at(s), iron = rng() < .61;
        const offset = (rng() - .5) * (e.w - 3);
        const x = p.x - p.dz * offset, z = p.z + p.dx * offset;
        if (city.railed(x,z,2.4) || city.clearance(x,z,1.5) < 1.25) continue;
        const mark = { x, z, yaw: Math.atan2(-p.dx,p.dz), dx: p.dx, dz: p.dz, iron };
        (iron ? irons : patches).push(mark);
        this.cells.addSegment(x,z,x,z,mark);
      }
    }
    const lid = new Shape();
    for (const [radius,y,color] of [[.42,.002,'#353435'],[.382,.006,'#17191c'],[.356,.009,'#494949']]) {
      lid.cyl(radius,radius,.003,32,{ at:[0,y,0], color });
    }
    for (let i=-4; i<=4; i++) {
      const l = 2 * Math.sqrt(.107 - (i*.071)**2);
      lid.box(l,.004,.018,{ at:[0,.013,i*.071],color:'#696863' });
    }
    for (const x of [-.21,.21]) lid.box(.045,.004,.078,{at:[x,.016,0],color:'#17191a'});
    const repair = new Shape();
    // Uneven cut lines, overlapping tar and aggregate.
    for (const [size,y,col] of [[1,.001,'#393938'],[.965,.003,'#575451']]) {
      const poly = new THREE.Shape();
      for (let i=0; i<36; i++) {
        const t=i*Math.PI/18, c=Math.cos(t), s=Math.sin(t);
        const x = Math.sign(c)*Math.pow(Math.abs(c),.29)*size*(1+rng()*.055);
        const z = Math.sign(s)*Math.pow(Math.abs(s),.29)*size*(1.55+rng()*.13);
        if (!i) poly.moveTo(x,z); else poly.lineTo(x,z);
      }
      repair.add(new THREE.ShapeGeometry(poly), { at:[0,y,0], rot:[-Math.PI/2,0,0], color:col });
    }
    const material = this.material = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.74, metalness:.18 });
    this.scatters = [new Scatter(scene, irons, lid.build(), material, { max:84, step:6, cap:64 }),
      new Scatter(scene, patches, repair.build(), material, { max:120, step:8, cap:96 })];
    this.count = irons.length + patches.length;
  }

  update(b, audio, feedback, calm) {
    const speed = Math.abs(b.v);
    if (speed < 1.2) { this.front = this.rear = null; return; }
    const dx = Math.sin(b.yaw), dz = -Math.cos(b.yaw);
    let front = null, rear = null;
    this.cells.near(b.x,b.z,2.6, mark => {
      for (let i=0; i<2; i++) {
        if(b.vehicle==='carrossa' && !i)continue;
        const axle=b.vehicle==='skateboard'?.24:b.vehicle==='motorbike'?.64:b.vehicle==='carrossa'?.76:.5;
        const wheel=i?-axle:axle;
        const x = b.x + wheel * dx - mark.x, z = b.z + wheel * dz - mark.z;
        const inside = mark.iron ? x*x + z*z < .16 :
          Math.abs(x * mark.dx + z * mark.dz) < 1.57 && Math.abs(z * mark.dx - x * mark.dz) < 1;
        if (inside) { if (i) rear = mark; else front = mark; }
      }
    });
    const pass = (now, before, back) => {
      if (now === before || (!now && before?.iron)) return;
      const iron = (now || before).iron;
      const strength = Math.min(1, speed / 8) * (iron ? 1 : .53);
      if (!calm) {
        b.vh += strength * (back ? .68 : .9);
        b.pitch = strength * (back ? -.021 : .021);
      }
      audio.seam(strength, iron, back);
      feedback?.pulse(iron ? (back ? 'ironRear' : 'iron') : 'seam');
    };
    pass(front, this.front, false);
    pass(rear, this.rear, true);
    this.front = front;
    this.rear = rear;
  }
}
