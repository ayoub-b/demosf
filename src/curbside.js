// A delivery pairs two actors already present in the street. The customer's
// route cursor stays at the original pavement point until they walk back.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const ease=t=>t*t*(3-2*t);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const marker={};

export function nearRider(p,x,z,r) {
  const a=x-p.x,b=z-p.z;
  if(p.vehicle!=='carrossa') return a*a+b*b<r*r;
  const dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw);
  const along=a*dx+b*dz,side=b*dx-a*dz;
  return along> -1.6-r && along<2.7+r && Math.abs(side)<.95+r;
}

function accessible(life,q,x,z) {
  const steps=Math.ceil(Math.hypot(x-q.X,z-q.Z)/.28);
  for(let i=0;i<=steps;i++) {
    const t=i/Math.max(1,steps),a=q.X+(x-q.X)*t,b=q.Z+(z-q.Z)*t;
    if(life.city.clearance(a,b,.41)<.38 || life.city.railed(a,b,2.1)) return false;
  }
  return true;
}

export function offerStop(life,c,p) {
  const e=c.edge;
  if(c.cooldown>0 || c.filtering || life.wet || c.v<3 || e.w<7.5 ||
     e.len-c.s<21 || Math.hypot(c.X-p.x,c.Z-p.z)>76) return;
  // Limit how many riders pull up together in a block.
  if(life.mopeds.some(o=>o!==c && o.drop && !o.off &&
     Math.hypot(o.X-c.X,o.Z-c.Z)<55)) return;
  for(const q of life.people) {
    if(q.off || q.order || q.carry || q.wait>0 || q.wave || q.notice>0 ||
       q.link==null || life.city.walks.over[q.link]) continue;
    const a=q.X-c.X,b=q.Z-c.Z,along=a*c.dx+b*c.dz;
    if(!(along>Math.max(13,c.v*1.52) && along<34) || Math.hypot(q.X-p.x,q.Z-p.z)>55) continue;
    const target=e.path.project(q.X,q.Z), s=c.dir>0?target.s:e.len-target.s;
    if(s<c.s+10 || s>e.len-7 || e.signals?.some(l=>l.dir===c.dir && Math.abs(l.s-s)<12)) continue;
    e.path.at(target.s,marker);
    const dx=marker.dx*c.dir,dz=marker.dz*c.dir;
    const side=(q.Z-target.z)*dx-(q.X-target.x)*dz;
    if(side<e.w*.5+.52 || side>e.w*.5+3.8 || dx*c.dx+dz*c.dz<.97) continue;
    // The scooter stays on asphalt. The customer stays on the pavement.
    const lane=e.w*.5-.59, X=target.x-dz*lane,Z=target.z+dx*lane;
    if(nearRider(p,X,Z,3) || life.city.railed(X,Z,3) ||
       life.city.clearance(X,Z,1.3)<1.07 || !accessible(life,q,X-dz*.84,Z+dx*.84)) continue;
    if(life.cars.some(o=>!o.off && Math.hypot(o.X-X,o.Z-Z)<o.half+2.2)) continue;
    c.drop=q.order={c,q,X,Z,lane,dx,dz,homeX:q.X,homeZ:q.Z,stage:'pullIn',age:0,clock:0};
    c.filtering=false;
    break;
  }
}

export function cancelStop(c) {
  const d=c.drop;
  if(d) {
    if(d.q.order===d) d.q.order=null;
    c.drop=null;
    c.think=c.look=c.chest=0;
    c.cooldown=28;
  }
}

function openGap(life,c,p) {
  const {dx,dz}=c;
  const incoming=(x,z,vx,vz,half,width)=>{
    const a=x-c.X,b=z-c.Z;
    const f=a*dx+b*dz,l=b*dx-a*dz, closing=dx*vx+dz*vz;
    if(l>width || l< -4.1-width || f>half+2) return false;
    return f> -half-2-Math.max(0,closing)*1.6;
  };
  if(incoming(p.x,p.z,p.v*Math.sin(p.yaw),-p.v*Math.cos(p.yaw),p.vehicle==='carrossa'?3:1,1.6)) return false;
  for(const list of [life.cars,life.mopeds]) for(const o of list) {
    if(o!==c && !o.off && incoming(o.X,o.Z,o.v*o.dx,o.v*o.dz,o.half,1.45)) {
      // A following driver already yielding several metres back can let us out.
      if(o.v<.4 && (o.X-c.X)*dx+(o.Z-c.Z)*dz< -o.half-1.6) continue;
      return false;
    }
  }
  return true;
}

// Return the upper speed limit while docking. A parked rider does not
// advance the road cursor while waiting for the customer or a traffic gap.
export function stopSpeed(life,c,p,dt) {
  const d=c.drop;
  d.age+=dt;
  c.target=d.lane;
  if(d.stage==='merge') {
    if(!openGap(life,c,p)) return 0;
    cancelStop(c);
    return Infinity;
  }
  if(d.stage!=='pullIn') return 0;
  const x=d.X-c.X,z=d.Z-c.Z,gap=x*d.dx+z*d.dz;
  if(d.age>11 || gap<-.65 || d.q.off || d.q.order!==d) {
    cancelStop(c);
    return Infinity;
  }
  if(gap<.25 && c.v<.45) {
    const dx=Math.sin(c.yaw),dz=-Math.cos(c.yaw);
    d.x=c.X-dz*.83; d.z=c.Z+dx*.83;
    if(Math.abs(z*d.dx-x*d.dz)>.17 || !accessible(life,d.q,d.x,d.z)) {
      cancelStop(c); return Infinity;
    }
    d.stage='meet';
    c.v=c.mx=c.mz=0;
    return 0;
  }
  return Math.min(Math.sqrt(Math.max(0,gap)*7),Math.max(0,gap)*1.6);
}

function clearStep(life,d,p,x,z) {
  if(nearRider(p,x,z,1.15) || life.city.clearance(x,z,.38)<.35) return false;
  for(const list of [life.people,life.departures]) for(const q of list) {
    if(q!==d.q && !q.off && (q.X-x)**2+(q.Z-z)**2<.58**2) return false;
  }
  for(const list of [life.cars,life.mopeds]) for(const o of list) {
    if(o===d.c || o.off) continue;
    const a=x-o.X,b=z-o.Z;
    if(Math.abs(a*o.dx+b*o.dz)<o.half+.48 && Math.abs(b*o.dx-a*o.dz)<(o.half>1?1.7:.84)) return false;
  }
  return true;
}

export function customerStep(life,q,p,dt) {
  const d=q.order,c=d.c;
  if(c.off || c.drop!==d) { q.order=null; return 3; }
  let pose=3, yaw=Math.atan2(c.X-q.X,q.Z-c.Z);
  if(d.stage==='meet' || d.stage==='return') {
    const back=d.stage==='return';
    const x=(back?d.homeX:d.x)-q.X,z=(back?d.homeZ:d.z)-q.Z;
    const length=Math.hypot(x,z);
    if(length<.025) {
      if(back) { d.stage='merge'; q.order=null; }
      else d.stage='pass';
    } else {
      yaw=Math.atan2(x,-z);
      const step=Math.min(length,dt*q.pace*Math.max(0,Math.cos(yaw-q.yaw)));
      const X=q.X+x*step/length,Z=q.Z+z*step/length;
      if(step>0 && clearStep(life,d,p,X,Z)) {
        q.X=X; q.Z=Z; q.ph+=step/life.stride(q);
        d.blocked=0;
        pose=-1;
      } else if((d.blocked=(d.blocked||0)+dt)>2.6) {
        // Someone has stopped between us. Walk back and let the courier
        // signal out. Never teleport a customer or pass a bag through them.
        d.blocked=0;
        if(!back)d.stage='return';
        else { d.stage='merge'; q.order=null; }
      }
    }
  } else if(d.stage==='pass') {
    d.clock+=dt;
    yaw-=.34;
    pose=3+.81*ease(clamp(Math.min(d.clock/.55,(1.75-d.clock)/.55),0,1));
    // Extend, share the handle briefly, then return to the brake lever.
    d.offer=ease(clamp(Math.min((d.clock-.04)/.48,(1.47-d.clock)/.52),0,1));
    d.take=ease(clamp((d.clock-.58)/.29,0,1));
    if(d.clock>=.87) q.carry=true;
    if(d.clock>=1.75) d.stage='return';
  }
  q.yaw+=wrap(yaw-q.yaw)*(1-Math.exp(-dt*8));
  if(d.stage!=='pullIn') {
    const look=d.stage==='return' || d.stage==='merge'?0:1;
    c.look+=((look*.61)-c.look)*(1-Math.exp(-dt*5));
    c.chest+=((look*.1)-c.chest)*(1-Math.exp(-dt*5));
  }
  return pose;
}
