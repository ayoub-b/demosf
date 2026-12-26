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
import { beginRide, beginTraffic, clearImpact, insideTraffic, resolveTraffic } from '../src/impact.js';
const rates=[20,30,60,120], modes=['bicycle','motorbike','skateboard','carrossa'];
const fronts=[.95,1.03,.45,2.69], rears=[.87,1.01,.45,1.76], widths=[.35,.42,.3,.79];
const traffic=[['sedan',2.175,.88],['bus',5.9,1.25],['moped',.93,.38]];
function rider(mode='bicycle',v=0,yaw=0) {return Object.assign(vehicleBody(mode),{v,yaw});}
function car(model,X,Z,yaw=0,v=0) {
  return {model,X,Z,yaw,v,half:model==='bus'?5.9:model==='moped'?.9:2.15,s:3};
}
const coast={go:0,turn:0};
function move(p,c,dt,news,input=coast) {
  p.update(dt,input);
  beginTraffic(c,dt);
  c.X+=Math.sin(c.yaw)*c.v*dt;
  c.Z-=Math.cos(c.yaw)*c.v*dt;
  c.s+=c.v*dt;
  resolveTraffic(p,c,dt,news);
}
const near=(a,b,tol=.005)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
for(const [i,mode] of modes.entries())for(const [model,l,w] of traffic) {
  const ranges=[];
  for(const hz of rates) {
    const dt=1/hz, news=[], p=rider(mode,mode==='carrossa'?4.5:8);
    const c=car(model,0,-fronts[i]-l-.36);
    for(let n=0;n<.25*hz;n++) {
      move(p,c,dt,news);
      assert.ok(p.z>=-.36001);
    }
    assert.equal(news.length,1);
    assert.equal(news[0].kind,model==='sedan'?'car':model);
    near(news[0].fore,-1);near(news[0].side,0);near(news[0].Z,c.Z+l);
    near(p.x,0); near(p.v,0); assert.ok(c.impactBrake>0 && c.braking>0);
    for(let n=0;n<2*hz;n++)move(p,c,dt,news);
    assert.equal(p.impactMotion,null);
    ranges.push(p.z);
    // Keep pushing the bumper, then back out. No second crash or side teleport.
    for(let n=0;n<3*hz;n++)move(p,c,dt,news,{go:1,turn:0});
    assert.equal(news.length,1); near(p.x,0); assert.ok(p.z>=-.36001);
    for(let n=0;n<hz;n++)move(p,c,dt,news,{go:-1,turn:0,reverse:true});
    assert.ok(p.z>.04);
    // Rear and side strikes on a stationary player. Traffic stops on contact.
    for(const dir of [-1,0,1]) {
      const victim=rider(mode);
      const carBody=car(model,dir*(widths[i]+l+.35),dir?0:rears[i]+l+.35,-dir*Math.PI/2,9);
      const events=[];
      for(let n=0;n<.24*hz;n++)move(victim,carBody,dt,events);
      assert.equal(events.length,1);
      const e=events[0];
      near(e.v,9); near(e.side,-dir); near(e.pan,dir);
      near(carBody.v,0); near(carBody.s,3.35);
      near(victim.v,0);
      assert.ok(dir ? victim.x*dir<-.02 : victim.z<-.02);
    }
    const free=rider(mode,5), passing=car(model,w+widths[i]+.035,-4,Math.PI,12), by=[];
    for(let n=0;n<hz;n++) move(free,passing,dt,by);
    assert.equal(by.length,0); near(free.x,0); near(passing.v,12);
  }
  assert.ok(Math.max(...ranges)-Math.min(...ranges)<.03,mode+' '+model+' '+ranges);
}
console.log('Front, rear and both side impacts, hold, reverse, near passes and recoil consistency passed across 4 modes × 3 vehicle classes × 20/30/60/120 Hz');
for(const hz of rates) {
  const dt=1/hz, yaw=.32, bus=car('bus',1.25+.95*Math.sin(yaw)+.35*Math.cos(yaw)+.08,0);
  const p=rider('bicycle',11,yaw), news=[];
  for(let n=0;n<.3*hz && !news.length;n++)move(p,bus,dt,news);
  assert.equal(news.length,1);
  assert.ok(news[0].glancing && news[0].side<-.9 && p.v>8.5 && p.impactMotion.spin<0);
  near(news[0].nx,-1);
  clearImpact(p);
  assert.equal(p.impactMotion,null);
  p.x=100;
  const before=p.yaw;
  move(p,bus,dt,news); near(p.yaw,before); assert.equal(news.length,1);
  const slow=rider('motorbike',1),seam=car('van',0,-3.32), no=[];
  for(let n=0;n<hz;n++)move(slow,seam,dt,no);
  assert.equal(no.length,0); assert.ok(slow.z>-.12);
}
console.log('Glancing tangential speed, torque, map reset and gentle bumper contact passed');
{
  // Both ends of the relative sweep are outside. Discrete overlap never
  // triggers here, even though a board and scooter pass through each other.
  const p=rider('skateboard',10),c=car('moped',0,-1.7,Math.PI,10),events=[];
  beginRide(p,.2,coast); beginTraffic(c,.2); p.z=-2;c.Z+=2;c.s+=2;
  const h=resolveTraffic(p,c,.2,events);
  near(h.enter,.08);near(events[0].v,20);near(p.z,-.16);near(c.Z,-1.54);
  assert.ok(p.z-c.Z>=1.38);
}
{
  const c=car('bus',0,0);
  assert.ok(!insideTraffic(c,{x:1.55,y:1.55,z:0}));
  assert.ok(insideTraffic(c,{x:1,y:1.55,z:5}));
  c.yaw=Math.PI/2;
  assert.ok(!insideTraffic(c,{x:0,y:1.55,z:1.55}));
  assert.ok(insideTraffic(c,{x:5,y:1.55,z:1}));
}
{
  const p=rider(),events=[], c=car('bus',6.42,0,-Math.PI/2,12);
  p.city.solid.near=(x,z,r,visit)=>visit([-.55,-10,-.55,10,.05]);
  for(let i=0;i<60;i++)move(p,c,1/60,events);
  assert.equal(events.length,1);
  assert.ok(p.x>=-.081);
}
console.log('Full swept crossing, camera footprint and wall-constrained shove passed');
// The driver sits 36 cm left of centre. On a side impact the head
// follows the original contact even if the player backs out on the other side.
for(const hz of rates) for(const side of [-1,1]) {
  const b=rider(), c=car('sedan',-side*.68,2.7,0,9),events=[];
  for(let i=0;i<.28*hz;i++) move(b,c,1/hz,events);
  assert.equal(events.length,1);
  assert.equal(c.glance,side);
  b.x=-side*5;
  for(let i=0;i<1.3*hz;i++)move(b,c,1/hz,events);
  assert.equal(c.glance,side);
  assert.equal(c.hc,0);
}
console.log('Driver turns to both sides and settles after separation');
const glances=[];
for(const hz of rates) {
  const p=rider('bicycle',11,.32),bus=car('bus',1.96,0),events=[];
  for(let n=0;n<hz;n++)move(p,bus,1/hz,events);
  assert.equal(events.length,1);
  assert.ok(p.v>8 && p.z< -8 && p.yaw<0);
  glances.push(p.v);
}
assert.ok(Math.max(...glances)-Math.min(...glances)<.1);
console.log('Velocity one second after grazing a bus at 11 m/s',glances);

// Drive the production traffic update on an empty stretch of road. Place the
// eye inside the vehicle to skip mesh submission, leaving all physics intact.
const {Life}=await import('../src/life.js');
const {Path}=await import('../src/city.js');
for(const [model,l] of traffic)for(const hz of rates) {
  const scooter=model==='moped';
  const p=rider('bicycle',8), c=car(model,0,-50), dt=1/hz;
  const edge={path:new Path([0,0,0,-200]),kind:2,w:10,len:200,one:true};
  Object.assign(c,{edge,s:50,dx:0,dz:-1,dir:1,car:true,id:1,impactBrake:.5});
  p.z=c.Z+l+.95+.48;
  const life=Object.assign(Object.create(Life.prototype),{
    news:[],cars:scooter?[]:[c],mopeds:scooter?[c]:[],on:{cars:1,mopeds:1},
    want:{cars:1,mopeds:1},over:[],time:{value:0}
  });
  const step=()=>{
    p.update(dt,coast);
    const eye={x:c.X,z:c.Z,y:1};
    if(scooter)life.moped(c,dt,p,eye,false);
    else life.drive(c,dt,p,eye,false,0,-1);
  };
  for(let n=0;n<.45*hz;n++)step();
  assert.equal(life.news.filter(e=>e.k==='crash').length,1);
  assert.ok(c.impactBrake>0 && c.v===0 && p.v===0);
  p.x=15;
  for(let n=0;n<3*hz;n++)step();
  assert.ok(c.v>1 && c.impactBrake===0);
}
console.log('Production drive and moped loops brake on contact and rejoin traffic at all rates');
process.exit(0);
