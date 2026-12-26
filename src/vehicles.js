// Assemble alternate vehicles during menu idle time. Reuse them on later rides.
import * as THREE from 'three';
import {Shape} from './kit.js';
import {assembleCart} from './carrossa.js';

const PI=Math.PI, tyre='#171a20', alloy='#b9c4c6', dark='#262934', paint='#b7251e', stripe='#f4ddaa';
function mesh(shape,parent,x=0,y=0,z=0,metalness=.13) {
  const m=new THREE.Mesh(shape.build(),new THREE.MeshStandardMaterial({vertexColors:true,metalness,roughness:.48}));
  m.position.set(x,y,z);
  m.castShadow=m.receiveShadow=true;
  m.renderOrder=10;
  parent.add(m);
  return m;
}
function groupAt(parent,x,y,z) {
  const g=new THREE.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}

function* motorbike() {
  const group=new THREE.Group(), bars=groupAt(group,0,.92,-.335);
  const ax=[PI/2,0,PI/2], side=[0,PI/2,0];
  const wheel=new Shape(), w={rot:side};
  wheel.torus(.261,.058,{...w,color:tyre},12,52)
    .torus(.208,.018,{...w,color:alloy},8,44)
    .torus(.19,.012,{...w,color:dark},6,44)
    .cyl(.044,.044,.155,16,{rot:ax,color:alloy});
  for(let i=0;i<8;i++) {
    const a=PI*i/4;
    wheel.tube([[0,0,0],[0,.2*Math.sin(a),.2*Math.cos(a)]],.013,{color:dark});
    const p=[.057,.092*Math.sin(a),.092*Math.cos(a)];
    wheel.ball(.007,{at:p,color:dark},5);
  }
  wheel.cyl(.116,.116,.009,30,{at:[.05,0,0],rot:ax,color:'#91979b'});
  const rear=mesh(wheel,group,0,.32,.665),front=rear.clone();
  front.position.set(0,-.6,-.284);
  bars.add(front);
  yield;
  const body=new Shape(),fork=new Shape();
  body.ball(.226,{at:[0,.773,-.108],scale:[.87,.78,1.43],color:paint,rot:[.11,0,0]},30)
    .ball(.206,{at:[0,.762,.385],scale:[.85,.35,1.93],color:'#392a21',rot:[.103,0,0]},24)
    .ball(.181,{at:[0,.678,.48],scale:[.9,.52,1.8],color:paint},22)
    .box(.223,.26,.4,{at:[0,.433,-.025],color:dark})
    .box(.198,.057,.06,{at:[0,.72,.821],color:'#ef3820'})
    .box(.173,.113,.015,{at:[0,.594,.813],color:'#f7efdb',rot:[.27,0,0]})
    .cyl(.056,.05,.024,22,{at:[0,.944,-.121],color:alloy})
    .box(.048,.014,.025,{at:[0,.957,-.12],color:dark});
  for(let i=0;i<9;i++)body.cyl(.161,.16,.017,12,{at:[0,.418+i*.026,-.099],color:i%2?dark:'#7a7e83'});
  for(const s of [-1,1]) {
    yield;
    const x=.122*s;
    body.tube([[x,.324,.68],[x,.32,.03],[x,.68,-.27],[x,.74,.57],[x,.324,.68]],.023,{color:dark},12,9)
      .tube([[x,.391,.49],[x,.67,.67]],.035,{color:alloy})
      .cyl(.035,.035,.23,18,{at:[x,.393,.07],rot:ax,color:'#737678'})
      .tube([[x,.32,.025],[.245*s,.32,.025]],.025,{color:tyre})
      .ball(.103,{at:[x,.43,.01],scale:[.48,1,1],color:'#5d6466'},16)
      .tube([[.076*s,.468,-.177],[x,.25,-.268],[.18*s,.245,.21],[.186*s,.361,.75]],.025,{color:'#afa792'},18,10)
      .tube([[.18*s,.266,.24],[.188*s,.38,.76]],.052,{color:'#717879'})
      .tube([[.189*s,.381,.762],[.189*s,.39,.79]],.034,{color:tyre})
      .tube([[.113*s,.792,.748],[.124*s,.856,.77],[.126*s,.858,.44]],.013,{color:alloy},8)
      .ball(.032,{at:[.161*s,.675,.765],color:'#ff9c12'});
    for(let i=0;i<8;i++)body.torus(.039,.008,{at:[x,.424+.024*i,.511+i*.015],rot:[PI/2+.55,0,0],color:'#d64623'});
    fork.tube([[s*.082,.026,0],[s*.082,-.60,-.284]],.026,{color:alloy})
      .tube([[s*.082,-.352,-.17],[s*.082,-.60,-.284]],.036,{color:dark})
      .tube([[0,.05,.004],[s*.135,.065,.005],[.218*s,.15,-.011],[.344*s,.138,.05]],.014,{color:alloy},12,9)
      .tube([[.215*s,.15,-.012],[s*.349,.138,.05]],.024,{color:tyre})
      .tube([[.194*s,.147,.002],[.215*s,.146,-.071],[.338*s,.132,-.029]],.009,{color:alloy},7)
      .box(.054,.061,.071,{at:[.194*s,.15,-.012],color:dark})
      .box(.022,.012,.022,{at:[.198*s,.169,.022],color:s>0?paint:'#d09635'})
      .tube([[.172*s,.13,-.028],[.207*s,.29,-.084],[.344*s,.38,-.068]],.008,{color:dark},9)
      .ball(.075,{at:[.37*s,.387,-.063],scale:[1.23,.83,.31],color:tyre},16)
      .ball(.068,{at:[.37*s,.39,-.051],scale:[1.24,.81,.24],color:'#94abb6'},16)
      .ball(.038,{at:[s*.17,-.011,-.176],color:'#ff9b27'});
  }
  for(const s of [-1,1]) {
    const path=[];
    for(let i=0;i<=24;i++) {
      const a=i/24*2.35-.89;
      path.push([s*.034,-.60+.337*Math.cos(a),-.284+.337*Math.sin(a)]);
    }
    fork.tube(path,.038,{color:paint},26);
  }
  fork.ball(.132,{at:[0,-.046,-.153],color:dark,scale:[1,1,1.28]},18)
    .ball(.113,{at:[0,-.046,-.263],color:'#fff1cd',scale:[1,1,.65]},16);
  mesh(body,group);mesh(fork,bars);
  yield;
  const dial=groupAt(bars,0,.144,-.056);
  dial.rotation.x=.83;
  const face=new Shape();
  for(const [r,y,col] of [[.094,0,tyre],[.089,.015,alloy],[.082,.022,'#102133']])
    face.cyl(r,r,.017,42,{at:[0,y,0],color:col});
  for(let i=0;i<=30;i++) {
    const a=(i/30-.5)*4.65;
    face.box(i%3?.002:.004,.002,i%3?.008:.015,{at:[.068*Math.sin(a),.032,-.068*Math.cos(a)],rot:[0,-a,0],color:i>24?'#ed5a39':stripe});
  }
  face.cyl(.01,.01,.016,16,{at:[0,.034,0],color:alloy});
  face.box(.049,.003,.014,{at:[0,.032,.038],color:'#a7c7af'});
  for(let i=-2;i<=2;i++)face.box(.004,.002,.008,{at:[i*.008,.035,.038],color:dark});
  mesh(face,dial);
  const needle=mesh(new Shape().box(.004,.003,.074,{at:[0,0,-.024],color:'#ff4d21'}),dial,0,.037,0);
  const cap=new Shape().ball(.154,{color:'#f3ede1',scale:[1,1.12,1.19]},24)
    .ball(.158,{at:[0,.003,0],scale:[.18,1.12,1.19],color:paint},18)
    .ball(.15,{at:[0,-.019,-.05],scale:[1.015,.71,1.14],color:'#213141'},20)
    .torus(.13,.018,{at:[0,-.092,0],rot:[PI/2,0,0],color:tyre});
  const helmet=mesh(cap,group);
  return {group,pose(b,dt,first) {
    bars.rotation.y=-b.steer*1.15;
    rear.rotation.x=front.rotation.x=-b.dist/.32;
    needle.rotation.y=2.32-Math.min(4.65,Math.abs(b.v)*.219);
    helmet.visible=!first;
    const r=b.rider;
    if(r) {
      helmet.position.copy(r.P[r.ix.head]);
      helmet.position.y+=.092;
      helmet.position.z-=.016;
      helmet.quaternion.copy(r.R[r.ix.head]);
    }
  }};
}

function* skateboard() {
  const group=new THREE.Group(), deck=new Shape();
  // Bent nose and tail, laminated edge, grip tape, trucks and bushings.
  for(let i=-11;i<=11;i++) {
    const a=Math.abs(i), z=i*.037, h=Math.max(0,a-7), y=.089+.003*h*h;
    const w=.221-.006*Math.max(0,a-7)**2;
    const rot=[-.158*h*Math.sign(i),0,0];
    deck.box(w,.015,.047,{at:[0,y,z],rot,color:'#c58a53'});
    deck.box(w-.004,.003,.046,{at:[0,y+.008,z],rot,color:i===-6?'#eb6426':tyre});
    deck.box(w-.005,.003,.045,{at:[0,y-.008,z],rot,color:a===4?stripe:'#106c76'});
  }
  for(const s of [-1,1]) {
    yield;
    deck.box(.11,.035,.08,{at:[0,.065,s*.24],color:alloy});
    deck.cyl(.011,.011,.245,10,{at:[0,.035,s*.24],rot:[0,0,PI/2],color:alloy});
    for(const d of [-1,1]) {
      deck.cyl(.035,.035,.033,18,{at:[d*.092,.035,s*.24],rot:[0,0,PI/2],color:stripe});
      deck.cyl(.018,.018,.036,10,{at:[d*.092,.035,s*.24],rot:[0,0,PI/2],color:'#ec5523'});
      for(const q of [-1,1])deck.ball(.005,{at:[d*.04,.097,s*.24+.024*q],color:alloy},6);
    }
  }
  mesh(deck,group);
  return {group,pose(){}};
}

const constructors={motorbike,skateboard,carrossa:assembleCart};

function buildPart(b,kind) {
  b.vehicles??={};
  if(b.vehicles[kind])return true;
  b.pending??={};
  const task=b.pending[kind]??=constructors[kind]();
  const step=task.next();
  if(step.done) {
    b.vehicles[kind]=step.value;
    delete b.pending[kind];
  }
  return step.done;
}

// Prepare one section at a time, without adding meshes to the scene.
// If an option is selected early, finish its existing build on demand.
export function prepareRides(b,menu) {
  const panel=menu.querySelector('details');
  const schedule=globalThis.requestIdleCallback || (fn=>setTimeout(fn,24));
  function prepare() {
    if(!menu.isConnected)return;
    for(const kind of ['motorbike','skateboard','carrossa']) {
      if(kind==='carrossa' && !panel.open)return;
      if(!buildPart(b,kind)) { schedule(prepare); return; }
    }
  }
  schedule(prepare);
  panel.addEventListener('toggle',()=>{ if(panel.open)schedule(prepare); });
}

export function changeVehicle(b,kind) {
  if(kind===b.vehicle || (kind!=='bicycle' && !Object.hasOwn(constructors,kind)))return;
  b.originalParts??=b.body.children.filter(o=>o!==b.rider.group);
  b.vehicles??={};
  if(b.model)b.model.group.visible=false;
  b.model=null;
  if(kind!=='bicycle') {
    while(!buildPart(b,kind)) { /* finish a pending selection */ }
    b.model=b.vehicles[kind];
    if(!b.model.group.parent)b.body.add(b.model.group);
    b.model.group.visible=true;
  }
  for(const part of b.originalParts)part.visible=kind==='bicycle';
  b.rider.group.visible=kind!=='carrossa';
  Object.assign(b,{vehicle:kind,steer:0,v:0,lean:0,slide:0,skid:0,pressure:0,wob:0,throttle:0,rpm:.81,boosting:false,kick:0,kickCount:0,
    kickWeight:0,pedal:false,effort:0,brake:0,holdBrake:false,plant:0,gear:1,shift:0,cadence:0,
    transfer:0,dive:0,pitch:0,sprinting:false,h:0,vh:0});
  b.pose();
}
