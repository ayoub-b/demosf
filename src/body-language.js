// Neighbours keep their place when the cyclist passes. Plant one shoe,
// transfer the weight, then bring the trailing foot across.
const limit=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=t=>t*t*(3-2*t);
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));

function startStep(q,x,z,returning) {
  const dx=x-q.ox, dz=z-q.oz;
  const c=Math.cos(q.yaw),s=Math.sin(q.yaw);
  const localX=dx*c+dz*s,localZ=-dx*s+dz*c;
  q.step={x:q.ox,z:q.oz,dx,dz,localX,localZ,
    lead:localX<0?-1:1, time:0, duration:returning ? .74 : .46+.08*(q.wake??.5)};
}

export function giveWay(q,rider,dt,d,city) {
  if(q.sits || q.shop || q.vendor || q.stall) return;
  if(!q.step && !q.ox && !q.oz && d>8) return;
  const fx=Math.sin(rider.yaw),fz=-Math.cos(rider.yaw);
  const dx=q.x-rider.x,dz=q.z-rider.z;
  const along=dx*fx+dz*fz,side=dz*fx-dx*fz;
  if(!q.step) {
    if(q.ox || q.oz) {
      // Let the bicycle clear the original spot before stepping back.
      if(d>3 && (along<0 || d>7 || rider.v<.35)) startStep(q,0,0,true);
    } else if(rider.v>.35 && along>0 && along<Math.min(8,rider.v*1.35+.3) && Math.abs(side)<1) {
      const sign=side<0?-1:1;
      let distance=Math.min(.57,1.08-Math.abs(side));
      const safe=k=>{
        const x=q.x-fz*k,z=q.z+fx*k;
        const partner=q.companion;
        return (!partner?.here || Math.hypot(partner.X-x,partner.Z-z)>.64) &&
          city.clearance(x,z,.42)>.34;
      };
      while(distance>.08 && (!safe(sign*distance) || !safe(sign*distance*.5))) distance*=.62;
      if(distance>.08) {
        startStep(q,-fz*sign*distance,fx*sign*distance,false);
        if(!q.notice && !q.wave) q.notice=1.62;
      }
    }
  }
  const step=q.step;
  if(!step) return;
  const u=Math.min(1,(step.time+=dt)/step.duration);
  const a=ease(Math.min(1,2*u)),b=ease(Math.max(0,2*u-1));
  const centre=(a+b)*.5;
  q.ox=step.x+step.dx*centre;
  q.oz=step.z+step.dz*centre;
  if(u===1) { q.step=null; q.shoes=0; return; }
  // Two signed local offsets and the raised shoe share the fractional bits
  // of the bone texture row. Its integer part stays exact on mobile GPUs.
  const spread=(a-b)*step.lead*.5;
  const width=q.size*(q.build||1), depth=(q.size+width)*.5;
  const sx=limit(Math.round(step.localX*spread*96/width),-31,31)+32;
  const sz=limit(Math.round(step.localZ*spread*96/depth),-31,31)+32;
  const lift=8+Math.round(7*step.lead*Math.sin(u*2*Math.PI));
  q.shoes=(sx+64*sz+4096*lift)/65536;
}

// Turn from the chest. The pelvis and feet keep their stance during a
// greeting. Pauses between stressed syllables let the hand come to rest.
export function converse(q,p,pose,dt,time) {
  const speaking=q.talking>0 || !!q.mouth;
  const listening=q.listener>0 && !speaking;
  const seed=q.wake ?? .5;
  const partner=q.partner && (listening || speaking) ? q.partner : q.companion;
  const address=q.wave>0 || q.notice>0 && q.notice<1.53 ||
    (q.vendor && Math.hypot(q.X-p.x,q.Z-p.z)<6);
  let bearing=0;
  if(address) bearing=angle(Math.atan2(p.x-q.X,q.Z-p.z)-q.yaw);
  else if(partner?.here) bearing=angle(Math.atan2(partner.X-q.X,q.Z-partner.Z)-q.yaw);
  // A listener inclines slightly towards the speaker. One restrained hand
  // beat follows a run of louder syllables, never every individual phoneme.
  const jaw=speaking ? q.mouth?.() ?? .28 : 0;
  const rise=jaw-(q.syllable || 0);
  q.syllable=(q.syllable||0)+rise*(1-Math.exp(-dt*7));
  if(speaking && rise>.18 && time>=(q.nextBeat||0)) {
    q.beat=limit(jaw+.15,.44,1);
    q.nextBeat=time+.48+.42*seed;
  }
  q.beat=(q.beat||0)*Math.exp(-dt*3.1);
  const animated=speaking || listening;
  const twist=limit(bearing*(address ? .56 : .41),-.56,.56)+
    (speaking ? .095*q.beat : listening ? -.04 : 0)+
    (q.sits ? .016 : .024)*Math.sin(time*(1.17+.54*seed)+seed*13);
  q.chest=(q.chest||0)+(twist-(q.chest||0))*(1-Math.exp(-dt*6.8));
  if(q.sits || q.walking || q.carry || q.phone || q.wave || q.collect>.05) {
    q.gesture=undefined;
    return pose;
  }
  const target=speaking ? 3.34+seed*.24+.94*q.beat+.42*q.syllable :
    listening ? 3.08+seed*.15 : pose;
  if(animated || q.gesture!=null) {
    const old=q.gesture??3.1;
    q.gesture=old+(target-old)*(1-Math.exp(-dt*(target>old?9:5)));
    if(!animated && Math.abs(q.gesture-target)<.015) q.gesture=undefined;
  }
  return q.gesture??pose;
}

// During support the sole should move backwards at exactly the walk speed.
// Correct the small variance in the baked MakeHuman gait once, on upload.
// The lower leg follows by a shear around its fixed knee. Blend out before
// toe-off so the existing heel roll and swing are preserved.
export function plantFeet(body,anim,stride) {
  const {frames,bones,joints}=body;
  const row=bones.length*12;
  for(const side of ['L','R']) {
    const foot=bones.indexOf('foot'+side), toe=bones.indexOf('toe'+side);
    const shin=bones.indexOf('lleg'+side);
    const [x,,z]=joints[foot];
    const start=side==='R'?frames/2:0;
    const sole=f=>{
      const o=(start+f)*row+foot*12+8;
      return x*anim[o]+z*anim[o+2]+anim[o+3];
    };
    const anchor=Math.round(frames*.31), origin=sole(anchor);
    for(let i=1;i<frames/2;i++) {
      const t=i/frames, base=(start+i)*row;
      const weight=ease(limit(Math.min((t-.085)/.1,(.5-t)/.10),0,1));
      const delta=weight*(origin+stride*(i-anchor)/frames-sole(i));
      anim[base+foot*12+11]+=delta;
      anim[base+toe*12+11]+=delta;
      const axis=base+shin*12+8;
      const slope=delta/(joints[foot][1]-joints[shin][1]);
      anim[axis+1]+=slope;
      anim[axis+3]-=slope*joints[shin][1];
    }
  }
}
