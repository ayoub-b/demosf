import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {Path} from '../src/city.js';
import {rideDelivery,startDelivery,clearDelivery,followDelivery,tramBlocked} from '../src/couriers.js';

// Use the browser import map's local Three build. No WebGL context is needed.
registerHooks({resolve(s,context,next) {
  if(s==='three') return {shortCircuit:true,url:new URL('../vendor/three.module.js',import.meta.url).href};
  return next(s,context);
}});
globalThis.matchMedia=()=>({matches:false});
const {Life}=await import('../src/life.js');
const {bank,deliveryBox}=await import('../src/delivery-box.js');
const {place}=await import('../src/kit.js');
const p={x:100,z:100,v:0,yaw:0};
function fixture() {
  const edge={path:new Path([0,0,0,-200]),kind:2,w:10,len:200};
  const c={edge,s:0,car:true,dir:1,v:7,half:.9,delivery:1,bold:true,ph:.15};
  const life=Object.assign(Object.create(Life.prototype),{
    cars:[],people:[],departures:[],mopeds:[c],over:[],trams:[],
    city:{clearance:(x,z,r)=>r},wet:false,time:{value:0}
  });
  startDelivery(c);
  const car=(x,d)=>({X:x,Z:-d,yaw:0,dx:0,dz:-1,v:0,half:2.15,edge});
  return {c,life,car};
}

for(const hz of [20,30,60]) {
  const {c,life,car}=fixture();
  life.cars=[car(2.2,14),car(2.2,21),car(2.2,28),car(-1.6,20)];
  let lean=0,passed=false;
  for(let i=0;i<9*hz;i++) {
    const yaw=c.yaw;
    rideDelivery(life,c,p,1/hz);
    assert.ok(clearDelivery(life,c,p,c.X,c.Z,c.yaw));
    assert.ok(Math.abs(c.yaw-yaw)<=1.71/hz);
    lean=Math.max(lean,Math.abs(c.lean));
    if(c.filtering && c.Z< -15) passed=true;
  }
  assert.ok(passed && c.Z< -38 && Math.abs(c.X-2.2)<.3,JSON.stringify(c));
  assert.ok(lean>.03 && lean<=.26);
}

for(const hazard of ['wall','pedestrian','tram','player','red']) {
  const {c,life}=fixture(), player={...p};
  if(hazard==='wall') life.city.clearance=(x,z,r)=>Math.min(r,14+z);
  if(hazard==='pedestrian') life.people.push({X:2.2,Z:-14,wait:2});
  if(hazard==='tram') life.trams.push({path:new Path([-100,-14,100,-14]),s:145,v:0});
  if(hazard==='player') Object.assign(player,{x:2.2,z:-14});
  if(hazard==='red') c.edge.signals=[{dir:1,s:14,cross:true}];
  for(let i=0;i<180;i++) rideDelivery(life,c,player,1/30);
  assert.ok(c.Z> -13.1 && c.Z< -4 && c.v<.1,hazard+JSON.stringify(c));
}

for(const [bold,wet] of [[true,false],[false,false],[true,true]]) {
  const {life,c}=fixture();
  c.bold=bold; life.wet=wet;
  life.cars=[{X:-20,Z:-8,dx:1,dz:0,yaw:Math.PI/2,half:2.15,v:8,edge:{kind:1}}];
  rideDelivery(life,c,p,1/30);
  assert.equal(c.gapTaken,bold && !wet);
  if(!bold) assert.ok(c.v<7);
}
{
  const {life,c,car}=fixture();
  c.v=0;
  assert.equal(followDelivery(car(2.2,-3),life.mopeds,10,false),0);
  assert.equal(followDelivery(car(.3,-3),life.mopeds,10,false),10);
}
{
  const {c,life}=fixture();
  const turn={path:new Path([0,-25,180,-25]),len:180,w:10,kind:2,a:1,b:2};
  c.edge.len=25; c.edge.b=1; life.city.adj=[[],[turn]];
  life.r=()=>.5;
  let bank=0;
  for(let i=0;i<300;i++) {
    const yaw=c.yaw;
    rideDelivery(life,c,p,1/30,()=>true);
    assert.ok(Math.abs(c.yaw-yaw)<.057);
    bank=Math.max(bank,c.lean);
  }
  assert.ok(c.X>25 && Math.abs(c.yaw-Math.PI/2)<.01 && bank>.12, JSON.stringify(c));
  c.v=0;
  assert.ok(tramBlocked({x:c.X-16,z:c.Z,dx:1,dz:0},life.mopeds));
  assert.ok(!tramBlocked({x:c.X+16,z:c.Z,dx:1,dz:0},life.mopeds));
}
{
  // Exercise the real procedural mesh without creating a graphics context.
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
  const [geo]=deliveryBox();
  assert.equal(geo.attributes.uv.count,geo.attributes.position.count);
  assert.ok(geo.attributes.uv.array.every(v=>Number.isFinite(v) && v>=-.001 && v<1.001));
  const chassis=new Float32Array(16), helmet=new Float32Array(16);
  for(let yaw=-Math.PI;yaw<Math.PI;yaw+=.15) for(let lean=-.26;lean<.26;lean+=.02) {
    place(chassis,0,9,0,12,yaw); place(helmet,0,9,1.58,12,yaw);
    bank(chassis,0,lean); bank(helmet,0,lean);
    for(let i=0;i<3;i++) assert.ok(Math.abs(chassis[12+i]+chassis[4+i]*1.58-helmet[12+i])<1e-5);
  }
}
// The impatient rider rolls ahead of a green while the other one waits.
for(const [bold,wet] of [[true,false],[false,false],[true,true]]) {
  const {life,c}=fixture();
  life.time.value=31;
  life.wet=wet; c.bold=bold; c.v=0;
  c.edge.signals=[{dir:1,s:1.55,cross:false}];
  rideDelivery(life,c,p,1/30);
  assert.equal(c.v>0,bold && !wet);
}
console.log('Courier queue, lean, pedestrian, player, tram, wall, signal and priority checks passed.');
// kit.js opens a MessageChannel for browser frame scheduling.
process.exit(0);
