import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { converse, giveWay, plantFeet } from '../src/body-language.js';

// Reconstruct both shoe positions using the values that reach the GPU.
for(const hz of [24,30,60,120]) for(const side of [-1,1]) for(const yaw of [0,.83,-1.47]) for(const build of [.92,1,1.08]) {
  const q={x:.4*side,z:0,yaw,wake:.6,size:.98,build,ox:0,oz:0};
  const city={clearance:x=>1.15-Math.abs(x)};
  const dt=1/hz;
  let max=0,frames=0;
  for(let i=0;i<4*hz;i++) {
    const p={x:0,z:7-i*5*dt,v:5,yaw:0};
    giveWay(q,p,dt,Math.hypot(q.x+q.ox,p.z),city);
    max=Math.max(max,Math.abs(q.ox));
    assert.ok(city.clearance(q.x+q.ox)>.34);
    if(!q.step)continue;
    ++frames;
    const {lead,x,z,dx,dz}=q.step;
    const w=Math.fround(126+q.shoes);
    assert.equal(Math.floor(w),126);
    const v=Math.floor((w%1)*65536), lift=(v>>12)-8;
    const a=((v&63)-32)*q.size*build/96,b=(((v>>6)&63)-32)*q.size*(1+build)/192;
    const plant=q.step.time<q.step.duration/2?-lead:lead;
    assert.ok(lift*plant<=0);
    const px=q.ox+plant*(Math.cos(yaw)*a-Math.sin(yaw)*b);
    const pz=q.oz+plant*(Math.sin(yaw)*a+Math.cos(yaw)*b);
    const end=plant===lead;
    assert.ok(Math.hypot(px-x-(end?dx:0),pz-z-(end?dz:0))<.008);
  }
  assert.ok(frames>hz && max>.3 && max<.41 && q.ox===0 && q.oz===0 && !q.shoes);
}
console.log('Planted shoe drift below 8 mm during 24, 30, 60 and 120 Hz pavement passes, both sides, three orientations and three builds');
const groups={x:.1,z:0,yaw:0,ox:0,oz:0,companion:{X:.74,Z:0,here:true}};
giveWay(groups,{x:0,z:5,yaw:0,v:5},1/60,5,{clearance:()=>1});
assert.ok(!groups.step);
const rider={x:2,z:0};
for(const hz of [30,60]) {
  const q={X:0,Z:0,wake:.6,partner:{X:1,Z:-2,here:true},yaw:0};
  let peak=0,gap=5;
  for(let i=0;i<3*hz;i++) {
    const t=i/hz;
    q.talking=Math.max(0,1.5-t);
    q.listener=t>1.5?1:0;
    q.mouth=q.talking?()=>t<.14||t>.9&&t<1.04?.95:0:null;
    const pose=converse(q,rider,3,1/hz,t);
    if(t<.5)peak=Math.max(peak,pose);
    if(t>.72&&t<.9)gap=Math.min(gap,pose);
    assert.ok(pose>=3 && pose<5 && Math.abs(q.chest)<.7);
  }
  assert.ok(peak-gap>.32 && q.gesture<3.3);
  assert.equal(converse({...q,sits:true},rider,6,.02,3),6);
}
console.log('Partners make room, hands settle in pauses, listeners and seated poses remain stable');

function packed(name) {
  const b=gunzipSync(readFileSync(new URL('../assets/people/'+name+'.bin',import.meta.url)));
  const from=name==='strides'?0:12;
  const offset=from+4+b.readUInt32LE(from);
  return [JSON.parse(b.toString('utf8',from+4,offset)), b.subarray(offset)];
}
import {registerHooks} from 'node:module';
registerHooks({resolve(s,context,next) {
  if(s==='three') return {shortCircuit:true,url:new URL('../vendor/three.module.js',import.meta.url).href};
  return next(s,context);
}});
globalThis.matchMedia=()=>({matches:false});
const {Crowd}=await import('../src/people.js');
let minReach=Infinity,maxReach=0;
const [rigs,bank]=packed('strides');
let worstBefore=0,worstAfter=0,bodies=0;
for(const [name,[off,len,leg]] of Object.entries(rigs)) {
  const [body,data]=packed(name);
  const [start,,n]=body.arrays.anim;
  const first=new Float32Array(data.buffer,data.byteOffset+start,n);
  const second=Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+off,len),x=>x/8192);
  const crowd=new Crowd({...body,lods:[],anim:first,variant:{anim:second,leg}},1);
  const [grip,hand]=crowd.grips;
  const reach=Math.hypot(...hand.map((v,i)=>v-grip[i]));
  assert.ok(reach>.12 && reach<.29 && hand[0]>grip[0] && hand[1]>grip[1],name+' handoff '+reach);
  minReach=Math.min(minReach,reach);
  maxReach=Math.max(maxReach,reach);
  for(const anim of [first,second]) {
    const stride=body.stride*(anim===first?1:leg);
    const drift=()=>{
      let max=0;
      for(const side of ['L','R']) {
        const f=body.bones.indexOf('foot'+side), [x,,z]=body.joints[f], points=[];
        for(let i=6;i<=12;i++) {
          const o=((i+(side==='R'?16:0))*body.bones.length+f)*12+8;
          points.push(anim[o]*x+anim[o+2]*z+anim[o+3]-stride*i/body.frames);
        }
        max=Math.max(max,Math.max(...points)-Math.min(...points));
      }
      return max;
    };
    worstBefore=Math.max(worstBefore,drift());
    plantFeet(body,anim,stride);
    worstAfter=Math.max(worstAfter,drift());
    assert.ok(anim.every(Number.isFinite));
    bodies++;
  }
}
assert.ok(bodies===16 && worstAfter<.0001);
console.log('Flat stance fore-aft drift on straight paths (mm)',{bodies,before:1000*worstBefore,after:1000*worstAfter});
console.log('Courier wrist displacement across all eight bodies (cm)',minReach*100,maxReach*100);
process.exit(0);
