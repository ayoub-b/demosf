import * as THREE from 'three';
import { Shape } from './kit.js';
import { Rider } from './rider.js';

// Reuse the rider's skeleton and solve its hands and feet just like the player.
// The frame and wheels use a single mesh. The replay has no physics or audio.
export class PaceRider {
  constructor(scene, person) {
    const body = this.body = new THREE.Group();
    body.name = "Personal best";
    const frame = new Shape();
    const hub = [0,.3,.02], saddle = [0,.98,.2], fork = [0,.9,-.35];
    for (const z of [-.5,.5]) {
      frame.torus(.33,.024,{at:[0,.335,z],rot:[0,Math.PI/2,0]},6,32);
      for (let i=0; i<8; i++) {
        const a = i * Math.PI / 8, y = Math.cos(a)*.32, s = Math.sin(a)*.32;
        frame.tube([[0,.335-y,z-s],[0,.335+y,z+s]],.004,{},1,3);
      }
    }
    const rear = [0,.335,.5];
    for (const [a,b] of [[rear,hub],[rear,saddle],[saddle,hub],[saddle,fork],[hub,fork],[fork,[0,.335,-.5]],
      [fork,[0,1.02,-.39]],[[-.3,1.02,-.39],[.3,1.02,-.39]]]) frame.tube([a,b],.021,{},1,6);
    this.rider = new Rider(person, this);
    const mat = this.mat = new THREE.MeshBasicMaterial({ color: 0x52ffcf, transparent: true, depthWrite: false });
    this.rider.mesh.material.dispose();
    this.rider.mesh.material = mat;
    this.rider.mesh.castShadow = false;
    body.add(new THREE.Mesh(frame.build(), mat));
    body.visible = false;
    scene.add(body);
    this.pose = { crank: 0, clock: 0, steer: 0, brake: 0, plant: 0, lean: 0, v: 0 };
  }
  update(point, bike, dt) {
    const d = point && Math.hypot(point.x - bike.x, point.z - bike.z);
    const body = this.body;
    if (!point || d < 1.8 || d > 65) { body.visible = false; return; }
    const p = this.pose;
    let yaw = point.yaw;
    if (body.visible) {
      const diff = yaw + body.rotation.y;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      yaw = -body.rotation.y + turn * (1 - Math.exp(-dt * 11));
      p.lean = THREE.MathUtils.clamp(turn * .9, -.42, .42);
      p.steer = THREE.MathUtils.clamp(turn * .8, -.38, .38);
    } else p.lean = p.steer = 0;
    body.visible = true;
    body.position.set(point.x, 0, point.z);
    body.rotation.set(0, -yaw, -p.lean, 'YXZ');
    this.mat.opacity = Math.min(.38, (d - 1.8) * .19, (65 - d) * .04);
    p.v = point.speed;
    p.clock += dt;
    p.pedal = p.v > .5;
    p.plant = p.pedal ? 0 : 1;
    p.crank -= dt * p.v * 1.05;
    this.rider.pose(p, dt);
  }
}
