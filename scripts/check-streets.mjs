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

a.edge.signals = [{dir:1,s:102}];
a.dir = 1; a.s = 10;
assert.ok(crossingSpeed(a,b,11,false)<11);
a.edge.signals[0].s=17;
assert.equal(crossingSpeed(a,b,11,false),11);
const leg = gear => drivetrain({gear,v:4.2,clock:0,x:0,yaw:0},.016,1,1);
assert.ok(leg(1).leverage>leg(2).leverage);

import { Walks } from '../src/walks.js';
import { staffShops, errand } from '../src/errands.js';
import { Conversations } from '../src/conversations.js';
import { orders, orderFor } from '../src/orders.js';
const shop={x:0,z:0,dx:1,dz:0,yaw:0,display:true,seed:2,type:1};
const city={shops:[shop],roof:()=>0,clearance:()=>1,open:()=>true};
// A real Walks link at z=-2.5, with a customer joining on the left.
city.walks=new Walks({points:[-150,-25,300,0],links:[0,2],zebra:[],spots:[]});
const life={city,footways:new Map(),on:{people:1},lastX:0,lastZ:0,departures:[]};
const group=[];
staffShops(city,q=>{
  group.push(q);
  return Object.assign(q,{size:1,ph:0,f:[1,2,4,6].includes(q.who)});
});
const [seller,buyer,other]=group;
function advance(t,hour=11) {
  for (const q of group) {
    errand(q,hour,(t-shop.seed)/shop.staff.pace,1/30,life);
    q.X=q.x; q.Z=q.z;
  }
}
advance(3.9);
advance(4);
assert.ok(!buyer.available && !buyer.served && !buyer.walking);
advance(7);
assert.ok(buyer.available && buyer.served && !other.served);
const lines=orderFor(buyer.pair);
const log=[], bubbles=[], talk=new Conversations();
const street={buffers:{neighbours:true,shops:true},c:{currentTime:1},utter:(...a)=>log.push(a)};
const play={h:{audio:{on:true,street},set:{lang:'fr'},G:{
  bike:{x:1,z:-5,yaw:0},sky:{hour:11},life:{pairs:[buyer.pair]}
}},bubble:(...a)=>bubbles.push(a)};
buyer.pair.distance=4;
talk.update(play);
street.c.currentTime=talk.next+.01;
talk.update(play);
assert.deepEqual(log.map(([clip,start,,q])=>[clip,start,q===buyer?'customer':'trader']),
  [['shops',orders[lines[0]][0],'customer'],['shops',orders[lines[1]][0],'trader']]);
assert.equal(log[1][3],seller);
assert.equal(bubbles[1][2],orders[lines[1]][4]);
const second={who:6,f:true,X:-3,Z:-2.3,ph:.5,size:.98,link:0,yaw:1.55};
life.footways.set(-2*65536-2,second);
advance(9);
for(let i=271;i<=30*30;i++) {
  advance(i/30);
  if(i===22*30) assert.ok(buyer.carry && !buyer.served && other.served===false);
  if(i===25*30) assert.ok(other.served && other.available);
  if(buyer.here && other.here) assert.ok(Math.hypot(buyer.x-other.x,buyer.z-other.z)>.65);
}
assert.ok(!buyer.here && buyer.vacant);
assert.equal(life.departures.length,1);
assert.ok(life.departures[0].carry && life.departures[0].dx>0);
life.on.people++;
const passer={who:4,f:true,X:-3,Z:-2.3,ph:.5,size:.98,link:0,yaw:1.55};
life.footways.set(-2*65536-2,passer);
for(let i=901;i<44*30;i++) advance(i/30);
assert.ok(passer.off && life.on.people===0 && buyer.here && buyer.who===4 && buyer.served);
assert.equal(life.departures.length,2);
assert.equal(city.walks.pavement(0,-2.5,1,0,{...city,open:()=>false}),null);
advance(7,2);
assert.ok(group.every(q=>!q.here));
const narrow={...shop,staff:null};
staffShops({...city,shops:[narrow],clearance:()=>.1},()=>assert.fail('sidewalk too narrow'));
console.log('Shop hours, queuing, safe pavement width, Darija turns and translated captions passed');

import { speechMotion } from '../src/soundscape.js';
const samples = new Float32Array(2000);
samples.fill(.45,0,650);
samples.fill(.16,1000,1200);
samples.fill(.5,1500);
const audioTime={currentTime:2};
const jaw=speechMotion({getChannelData:()=>samples,sampleRate:1000},.5,1,audioTime,2);
assert.ok(jaw()>.4);
audioTime.currentTime=2.3;
assert.equal(jaw(),0);
audioTime.currentTime=2.6;
assert.ok(jaw()>.4 && jaw()<.9);
audioTime.currentTime=2.94;
assert.equal(jaw(),0);
audioTime.currentTime=3;
assert.equal(jaw(),0);
console.log('Jaw follows the voice clock, accent, silence, softer vowel and clip boundary');

// Identical level, different spectra. Shaping lips must be independent of jaw amplitude.
const clip=new Float32Array(16000);
for(let i=0;i<clip.length;i++) clip[i]=.4*Math.sin(i*Math.PI*2*(i<8000?240:2600)/16000);
const clock={currentTime:.15};
const speech=speechMotion({getChannelData:()=>clip,sampleRate:16000},0,1,clock,0);
assert.ok(speech.width()<-.3 && speech()>.75);
clock.currentTime=.72;
assert.ok(speech.width()>.3 && speech()<.85);
clock.currentTime=1;
assert.equal(speech.width(),0);

const groupAt=(X,f)=>Object.assign([0,1].map(i=>({X:X+i,Z:-2,f,here:true,sits:true})),{distance:Math.abs(X)});
const near=groupAt(-3,false), far=groupAt(8,true);
const voices=[], captions=[];
const cafe=new Conversations();
const scene={h:{...play.h,G:{sky:{hour:16},life:{pairs:[near,far]},bike:{x:0,z:0,yaw:0}}},
  bubble:person=>captions.push(person)};
street.utter=(name,start,length,person,pan,distance,behind)=>{
  voices.push({person,pan,behind});
  if(!behind) street.nextVoice=street.c.currentTime+length+.12;
};
street.c.currentTime=1;
cafe.update(scene);
street.c.currentTime=cafe.other.next+.01;
assert.ok(street.c.currentTime<street.nextVoice);
cafe.update(scene);
assert.ok(voices.length===2 && !voices[0].behind && voices[1].behind);
assert.ok(voices[0].pan<0 && voices[1].pan>0 && captions.length===1);
assert.ok(near[0].partner===near[1] && far[1].partner===far[0]);
street.c.currentTime=cafe.next+.01;
cafe.update(scene);
assert.ok(captions[1]===near[1]);
console.log('Lip shaping, two simultaneous street conversations, speaker positions and captions passed');

import {contact} from '../src/foley.js';
for(const fps of [20,30,60,120]) {
  const walker={ph:0}, sounds=[];
  for(let i=0;i<fps*4;i++) {
    walker.ph=i/fps;
    const id=contact(walker,-1);
    if(id>=0)sounds.push(id);
  }
  assert.deepEqual(sounds,[0,1,2,3,4,5,6,7]);
  contact(walker,3);
  walker.ph=12;
  assert.equal(contact(walker,-1),-1);
}
const drinker={sits:true};
assert.equal(contact(drinker,7),-1);
assert.ok(contact(drinker,6.35)>=8);
assert.equal(contact(drinker,6.32),-1);
console.log('Eight heel contacts at 20–120 Hz, no footstep on spawn and one cup set-down passed');

// A reply begins while the first speaker is still finishing the question.
// A very close pair should not start a second conversation with itself.
const friendsAt=groupAt(3,true);
for(const q of friendsAt)q.sits=false;
const friendsScene=new Conversations(), said=[];
const fresh={...street,buffers:{neighbours:true,friends:true},nextVoice:0,c:{currentTime:0},
  utter(name,start,len,person,pan,far,behind){
    said.push([name,start,person,behind]);
    this.voice={person};
    this.nextVoice=this.c.currentTime+len+.12;
  }};
const walk={h:{...scene.h,audio:{on:true,street:fresh},G:{...scene.h.G,life:{pairs:[friendsAt]}}},bubble(){}};
friendsScene.update(walk);
assert.equal(said[0][0],'friends');
fresh.c.currentTime=friendsScene.next+.01;
assert.ok(fresh.c.currentTime<2.25);
friendsScene.update(walk);
assert.equal(said.length,2);
assert.notEqual(said[0][2],said[1][2]);
fresh.c.currentTime=friendsScene.next+.01;
walk.h.G.bike.x=90;
friendsScene.update(walk);
assert.equal(said.length,2);
assert.equal(friendsScene.scene,null);
console.log('Friends overlap a reply and drop the last line when the rider leaves');

import {refill} from '../src/locations.js';
for(const [zone,n] of Object.entries({balcony:5,avenue:5,market:5,alley:5,surf:2,terrace:3})) {
  let prev;
  for(let i=0;i<40;i++) {
    const order=refill(zone,prev);
    assert.equal(new Set(order).size,n);
    assert.notEqual(order.at(-1),prev);
    prev=order[0];
  }
}
console.log('Every location uses its entire bank before repeating a recording');

// A background group must not use up the Rialto couple's exchange before arrival.
const rialto=new Conversations(), movie=groupAt(8,true), bystanders=groupAt(10,false);
movie[1].f=false;
bystanders[0].f=true;
for(const q of movie.concat(bystanders)) {
  q.cinema=movie.includes(q);
  q.X+=506; q.Z+=60; q.sits=false;
}
const arrival={...walk,chat:4,h:{...walk.h,G:{sky:{hour:16},life:{pairs:[bystanders,movie]},bike:{x:506,z:57,yaw:0}}}};
fresh.c.currentTime=20;
rialto.update(arrival);
assert.equal(movie.until,undefined);
assert.equal(rialto.recent.has('cinema'),false);
arrival.chat=0;
fresh.c.currentTime=21;
rialto.update(arrival);
assert.equal(rialto.scene.topic,'cinema');
assert.ok(movie.includes(fresh.voice.person));
console.log('Rialto dialogue remains available after the arrival cooldown');
