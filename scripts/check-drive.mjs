import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({resolve(s,context,next) {
  if(s==='three') return {shortCircuit:true,url:new URL('../vendor/three.module.js',import.meta.url).href};
  return next(s,context);
}});
globalThis.matchMedia=()=>({matches:false});
const {Bike}=await import('../src/bike.js');

function vehicleBody(vehicle) {
  return Object.assign(Object.create(Bike.prototype),{
    vehicle,city:{solid:{near(){}},bounds:[-1e4,-1e4,1e4,1e4]},pose(){},
    x:0,z:0,yaw:0,v:0,steer:0,lean:0,spin:0,rearSpin:0,crank:0,bump:0,h:0,vh:0,rough:.1,
    slide:0,skid:0,wob:0,dist:0,brake:0,clock:0,throttle:0,kick:0,kickWeight:0
  });
}
for(const name of ['bicycle','motorbike','skateboard','carrossa']) {
  const limits=[];
  for(const hz of [20,30,60,120]) {
    const b=vehicleBody(name);
    function move(s,go,turn=0,sprint=false) {
      for(let i=0;i<Math.round(s*hz);i++)b.update(1/hz,{go,turn,sprint});
      assert.ok([b.x,b.z,b.v,b.yaw,b.lean,b.steer,b.h,b.vh].every(Number.isFinite));
    }
    move(10,1);
    const ordinary=b.v;
    assert.ok(ordinary>2 && b.z< -15 && b.x===0);
    move(6,1,0,true);
    assert.ok(b.v>ordinary+.65,name+' higher speed '+b.v+' vs '+ordinary);
    limits.push(b.v);
    move(.5,0,.7);
    assert.ok(b.v>0 && b.yaw>0 && b.lean>0);
    move(6,-1);
    assert.equal(b.v,0);
    move(.15,0);
    move(.6,-1);
    assert.ok(b.v<0);
    const wall=vehicleBody(name);
    wall.city.solid.near=(x,z,r,visit)=>visit([-50,-10,50,-10,.05]);
    for(let i=0;i<6*hz;i++) {
      wall.update(1/hz,{go:1,turn:0,sprint:true});
      assert.ok(wall.z>=(name==='carrossa'?-7.31:-9.7),name+' clipped wall '+wall.z);
    }
  }
  assert.ok(Math.max(...limits)-Math.min(...limits)<.4,name+' inconsistent pacing '+limits);
  console.log(name,'steering, boost, braking, reverse and collision at 20–120 Hz passed',limits.map(v=>v.toFixed(2)));
}
// Exercise the exact same preparation code when idle and when interrupted
// by an immediate selection, without a WebGL renderer.
const {changeVehicle,prepareRides}=await import('../src/vehicles.js');
const {Group}=await import('three');
const queue=[];
globalThis.requestIdleCallback=f=>queue.push(f);
const panel=new EventTarget();
const menu={isConnected:true,querySelector:()=>panel};
const b=vehicleBody('bicycle');
b.rider={group:new Group()};
b.body=new Group();
const frame=new Group();
b.body.add(frame,b.rider.group);
prepareRides(b,menu);
queue.shift()();
assert.ok(b.pending.motorbike);
changeVehicle(b,'motorbike');
const motorbike=b.model;
assert.ok(!b.pending.motorbike && !frame.visible);
while(queue.length)queue.shift()();
assert.ok(b.vehicles.skateboard && !b.vehicles.carrossa && !b.pending.carrossa);
panel.open=true;
panel.dispatchEvent(new Event('toggle'));
while(queue.length)queue.shift()();
assert.ok(b.vehicles.carrossa);
for(const k of ['skateboard','carrossa','motorbike','bicycle','motorbike']) {
  changeVehicle(b,k);
  assert.equal(frame.visible,k==='bicycle');
  assert.equal(b.rider.group.visible,k!=='carrossa');
  assert.equal(b.body.children.filter(p=>p.visible).length,k==='carrossa'?1:2);
}
assert.equal(b.model,motorbike);
console.log('Idle preparation, immediate selection, cart disclosure and cached model reuse passed');
process.exit(0);
