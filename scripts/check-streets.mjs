import assert from 'node:assert/strict';
import {exposure,drivetrain} from '../src/air.js';
import {crossingSpeed,pullAway} from '../src/traffic.js';

const outside = exposure({roof:()=>0},0,0,0), alley = exposure({roof:()=>16},0,0,0);
assert.ok(outside>alley*2);
function coast(yaw,exposure) {
  const bike = {v:8, exposure, x:0, yaw, clock:0};
  for(let i=0;i<60;i++) {
    const {drag} = drivetrain(bike,1/60,0,1);
    bike.v -= drag/60;
    bike.clock+=1/60;
  }
  return bike;
}
const head=coast(-.64,outside), tail=coast(2.5,outside), shade=coast(-.64,alley);
assert.ok(head.v < shade.v && shade.v < tail.v && head.airSpeed>tail.airSpeed);
assert.ok(head.gear===2 && tail.gear===3);
console.log('Coasting m/s after one second',head.v,shade.v,tail.v);
const a = {v:7,X:0,Z:12,dx:0,dz:-1,half:2,edge:{kind:3},id:1};
const b = {...a, X:-12,Z:0,dx:1,dz:0,edge:{kind:1},id:2};
assert.ok(crossingSpeed(a,b,11,false)<11);
assert.equal(crossingSpeed(b,a,11,false),11);
assert.ok(crossingSpeed(a,b,11,true)<crossingSpeed(a,b,11,false));
assert.equal(crossingSpeed(a,{...b,Z:25},11,false),11);
const bus = {...a,model:'bus',v:0};
assert.equal(pullAway(bus,0,.1),0);
for(let i=0;i<4;i++)assert.equal(pullAway(bus,7,.1),0);
assert.equal(pullAway(bus,7,.1),0);
assert.equal(pullAway(bus,7,.1),7);
console.log('Cross-street priority, wet braking and bus pull-away passed');
