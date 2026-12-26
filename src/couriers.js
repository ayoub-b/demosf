import { cancelStop, offerStop, stopSpeed, nearRider } from './curbside.js';
// Couriers use the same directed road graph and signals as the cars. Distances
// are in metres, with positive offsets to the right of the direction of travel.
import { crossingSpeed, signalSpeed } from './traffic.js';

const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const marker = {}, rail = {}, next = {};
const radius = o => o.model==='bus' ? 1.28 : o.half>1 ? .99 : .4;
const home = e => e.one ? Math.min(e.w*.21,2.4) : Math.min(e.w*.22,3.2);
const pace = (v,space,wet) => Math.min(Math.sqrt(v*v+Math.max(0,space)*(wet?6:9)),v+Math.max(0,space)*1.6);

function point(c,s,out) {
  const edge=c.edge;
  edge.path.at(c.dir>0?s:edge.len-s,out);
  out.dx*=c.dir; out.dz*=c.dir;
  return out;
}

export function startDelivery(c) {
  cancelStop(c);
  c.cooldown=c.look=c.chest=0;
  const p=point(c,c.s,marker);
  c.lane=c.target=home(c.edge);
  c.X=p.x-p.dz*c.lane;
  c.Z=p.z+p.dx*c.lane;
  c.dx=p.dx; c.dz=p.dz;
  c.yaw=Math.atan2(p.dx,-p.dz);
  c.lean=c.think=c.idle=0;
  c.filtering=c.gapTaken=false;
  c.mx=c.dx*c.v; c.mz=c.dz*c.v;
}

// Re-evaluate the whole opening, including the space to return to the
// normal line after a queue. Never choose a slot across oncoming traffic.
function chooseLane(life,c) {
  const e=c.edge, centre=home(e), half=e.w*.5-.72;
  const min=e.one ? -half : .03;
  const reach=Math.min(19,e.len-c.s);
  const road=point(c,c.s,marker);
  const dx=road.dx,dz=road.dz;
  let best=-Infinity, lane=c.lane;
  c.filtering=false; c.obstacle=Infinity;
  const consider=offset=>{
    if(offset<min || offset>half) return;
    let room=reach, queue=false, obstacle=Infinity;
    for(const list of [life.cars,life.mopeds]) for(const o of list) {
      if(o===c || o.off || o.X===undefined) continue;
      const x=o.X-road.x,z=o.Z-road.z;
      const along=x*dx+z*dz;
      if(along < -o.half-3 || along>reach+o.half+2) continue;
      const side=z*dx-x*dz, facing=dx*o.dx+dz*o.dz;
      if(facing<.82) continue;
      if(Math.abs(side-centre)<1.6 && o.v<5.7) queue=true;
      if(Math.abs(side-offset)>=radius(o)+.65) continue;
      // Do not change sides through a car alongside us.
      if(along<o.half+1.25) return;
      room=Math.min(room,along-o.half-1+Math.min(7,o.v));
    }
    for(let d=1;d<room;d+=1.55) {
      const t=point(c,c.s+d,next);
      if(life.city.clearance(t.x-t.dz*offset,t.z+t.dx*offset,.64)<.58) {
        room=obstacle=d-1;
        break;
      }
    }
    const score=room-.65*Math.abs(c.lane-offset)-1.2*Math.abs(centre-offset)
      +(offset===c.target ? .85 : 0);
    if(score>best) {
      best=score; lane=offset;
      c.filtering=queue && Math.abs(offset-centre)>.4;
      c.obstacle=obstacle;
    }
  };
  consider(centre);
  consider(centre+1.85);
  consider(Math.max(min,centre-1.85));
  consider(half);
  if(e.one) consider(-half);
  c.target=lane;
}

// A priority rider sometimes takes a shorter opening across the main road.
// Require clearance behind the rear rack before the other front bumper arrives.
export function priorityGap(c,o,wet) {
  if(wet || c.v<4 || o.v<2 || o.model==='bus' || c.edge.kind<=o.edge.kind) return false;
  if(c.edge.signals?.length || o.edge.signals?.length) return false;
  const det=c.dx*o.dz-c.dz*o.dx;
  if(Math.abs(det)<.87) return false;
  const x=o.X-c.X,z=o.Z-c.Z;
  const a=(x*o.dz-z*o.dx)/det,b=(x*c.dz-z*c.dx)/det;
  if(a<2.5 || a>15 || b<0 || b/o.v>3.1) return false;
  const margin=(b-o.half-.55)/o.v-(a+2.35)/c.v;
  return margin>.58 && margin<1.6;
}

// Hold a following driver back while a courier re-enters the stream.
// Use the actual lateral distance so drivers beside a filtering bike can move.
export function followDelivery(c,mopeds,want,wet) {
  for(const bike of mopeds) {
    if(!bike.delivery || bike.off || bike===c || bike.X===undefined) continue;
    const x=bike.X-c.X,z=bike.Z-c.Z,along=x*c.dx+z*c.dz;
    if(along<0 || along>24+c.half) continue;
    const alignment=c.dx*bike.dx+c.dz*bike.dz;
    if(Math.abs(alignment)<.82) want=crossingSpeed(c,bike,want,wet);
    if(Math.abs(z*c.dx-x*c.dz)>radius(c)+.51) continue;
    if(alignment>.65 || Math.abs(alignment)<=.65 && along<c.half+2.4)
      want=Math.min(want,pace(Math.max(0,alignment*bike.v),along-c.half-1.8,wet));
  }
  return want;
}

// Fail safe when a queue leaves a courier stranded on the tramway.
export function tramBlocked(head,mopeds) {
  for(const c of mopeds) {
    if(!c.delivery || c.off || c.v>2.5) continue;
    const x=c.X-head.x,z=c.Z-head.z;
    const ahead=x*head.dx+z*head.dz;
    if(ahead>0 && ahead<22 && Math.abs(z*head.dx-x*head.dz)<2.1) return true;
  }
  return false;
}

function safeSpeed(life,c,p,want) {
  const {dx,dz}=c, wet=life.wet;
  const allowed=want;
  c.gapTaken=false;
  for(const list of [life.cars,life.mopeds]) for(const o of list) {
    if(o===c || o.off || o.X===undefined) continue;
    const x=o.X-c.X,z=o.Z-c.Z;
    if(Math.abs(x)>36 || Math.abs(z)>36) continue;
    const f=x*dx+z*dz, side=Math.abs(z*dx-x*dz);
    const parallel=dx*o.dx+dz*o.dz;
    if(Math.abs(parallel)<.82) {
      want=crossingSpeed(c,o,want,wet);
      // Most riders roll off the throttle early on a side street. A few
      // take a short opening, but none override a predicted conflict.
      if(priorityGap(c,o,wet)) {
        if(c.bold) c.gapTaken=true;
        else want=Math.min(want,c.v*.7);
      }
    } else if(f>0 && side<radius(o)+.54) {
      want=Math.min(want,pace(Math.max(0,o.v*parallel),f-o.half-1.55,wet));
    }
  }
  // Sweep ahead for the player, people crossing, and the tails of trams.
  const yieldTo=(x,z,vx,vz,width,length)=>{
    const f=x*dx+z*dz, side=z*dx-x*dz;
    if(f< -length || f>26+length) return;
    const gap=f-length-1.55;
    const time=clamp(gap/Math.max(3,c.v),0,2.4);
    const after=side+(vz*dx-vx*dz)*time;
    if(side*after>0 && Math.min(Math.abs(side),Math.abs(after))>width) return;
    want=Math.min(want,pace(Math.max(0,vx*dx+vz*dz),gap,wet));
  };
  const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw);
  if(p.vehicle==='carrossa') {
    for(const n of [-1.6,-.52,.55,1.62,2.7])
      yieldTo(p.x+fx*n-c.X,p.z+fz*n-c.Z,p.v*fx,p.v*fz,1.83,.77);
  } else yieldTo(p.x-c.X,p.z-c.Z,p.v*fx,p.v*fz,1.56,1.05);
  for(const walkers of [life.people,life.departures]) for(const q of walkers) {
    if(q.off || !(Math.abs(q.X-c.X)<26 && Math.abs(q.Z-c.Z)<26)) continue;
    const v=q.wait>0 || q.order ? 0 : q.pace||1.55;
    yieldTo(q.X-c.X,q.Z-c.Z,(q.dx||0)*v,(q.dz||0)*v,.99,.38);
  }
  for(const t of life.trams) {
    t.path.at(t.s,rail);
    if(Math.abs(rail.x-c.X)>91 || Math.abs(rail.z-c.Z)>91) continue;
    for(let offset=0;offset<=57;offset+=4) {
      t.path.at(t.s-offset,rail);
      yieldTo(rail.x-c.X,rail.z-c.Z,rail.dx*t.v,rail.dz*t.v,2.45,offset===0?4.7:2.7);
    }
  }
  want=life.yields(c,want);
  const t=life.time.value;
  const normal=signalSpeed(c,t,want,wet);
  // Some couriers start before the light turns. Only the signal is
  // anticipated. All conflict checks above still apply to this opening.
  const early=c.bold && !wet && normal<want ? signalSpeed(c,t+1.6,want,false) : normal;
  c.jumpLight=early>normal;
  want=c.jumpLight ? Math.min(early,3.6) : normal;
  c.halt=+(want<.3 && allowed>.1);
  return want;
}

// Three overlapping discs protect the front wheel, handlebars and cargo rack.
// A planner can miss a newly occupied slot between two successive scans.
export function clearDelivery(life,c,p,x,z,yaw) {
  const dx=Math.sin(yaw), dz=-Math.cos(yaw);
  for(let n=-1;n<=1;n++) {
    const a=x+dx*n*.58,b=z+dz*n*.58;
    if(life.city.clearance(a,b,.49)<.46 || nearRider(p,a,b,p.vehicle==='carrossa'?.48:1.1)) return false;
  }
  for(const list of [life.cars,life.mopeds]) for(const o of list) {
    if(o===c || o.off || !(Math.abs(o.X-x)<8 && Math.abs(o.Z-z)<8)) continue;
    const ux=Math.sin(o.yaw),uz=-Math.cos(o.yaw);
    for(let n=-1;n<=1;n++) {
      const a=x+dx*n*.58-o.X,b=z+dz*n*.58-o.Z;
      if(Math.abs(a*ux+b*uz)<o.half+.49 && Math.abs(b*ux-a*uz)<radius(o)+.5) return false;
    }
  }
  for(const walkers of [life.people,life.departures]) for(const q of walkers) {
    if(q.off || !(Math.abs(q.X-x)<2 && Math.abs(q.Z-z)<2)) continue;
    const a=q.X-x,b=q.Z-z;
    if(Math.abs(a*dx+b*dz)<1.32 && Math.abs(b*dx-a*dz)<.86) return false;
  }
  for(const t of life.trams) {
    t.path.at(t.s,rail);
    if(Math.abs(rail.x-x)>68 || Math.abs(rail.z-z)>68) continue;
    for(let offset=0;offset<=57;offset+=4) {
      t.path.at(t.s-offset,rail);
      const a=rail.x-x,b=rail.z-z;
      const along=Math.abs(a*rail.dx+b*rail.dz), side=Math.abs(b*rail.dx-a*rail.dz);
      if(along<(offset===0||offset===56?5.7:3.2) && side<2.28) return false;
    }
  }
  return true;
}

export function rideDelivery(life,c,p,dt,main) {
  if(c.X===undefined) {
    startDelivery(c);
    if(!clearDelivery(life,c,p,c.X,c.Z,c.yaw)) { c.off=true; return; }
  }
  c.cooldown-=dt;
  if((c.think-=dt)<=0 && !c.drop) {
    chooseLane(life,c);
    offerStop(life,c,p);
    c.think=.17+c.ph*.08;
  }
  let want=life.approach(c,main,life.wet ? 8.3 : 10.6);
  if(c.drop) {
    want=Math.min(want,stopSpeed(life,c,p,dt));
    if(c.drop && c.drop.stage!=='pullIn') {
      c.v=c.mx=c.mz=c.idle=0;
      c.lean*=Math.exp(-dt*9);
      return;
    }
  }
  if(c.filtering) want=Math.min(want,life.wet ? 4.1 : 5.55);
  if(!c.drop && c.obstacle<Infinity) want=Math.min(want,pace(0,c.obstacle-1.6,life.wet));
  want=safeSpeed(life,c,p,want);
  c.v+=clamp(want-c.v,-dt*(life.wet?6:8.5),dt*3.1);
  const oldX=c.X,oldZ=c.Z,oldS=c.s,oldYaw=c.yaw;
  const shift=dt*Math.min(1.82,c.v*.6);
  const lane=c.lane+clamp((c.target-c.lane)*dt*3,-shift,shift);
  life.step(c,dt,c.v,lane);
  const vx=c.X-oldX,vz=c.Z-oldZ;
  // Face the tangent of the actual diagonal, not just the road's centreline.
  const tangent=vx*vx+vz*vz>1e-8 ? Math.atan2(vx,-vz) : c.yaw;
  const turn=clamp(wrap(tangent-oldYaw)*(1-Math.exp(-7*dt)),-1.7*dt,1.7*dt);
  c.yaw=oldYaw+turn;
  if(!clearDelivery(life,c,p,c.X,c.Z,c.yaw)) {
    c.X=oldX; c.Z=oldZ; c.s=oldS; c.yaw=oldYaw;
    c.mx=c.mz=c.v=c.think=0;
  } else {
    c.lane=lane;
    c.obstacle-=c.s-oldS;
  }
  const bank=clamp(turn*c.v/(9.81*Math.max(dt,.001)),-.26,.26);
  c.lean+=(bank-c.lean)*(1-Math.exp(-8*dt));
  c.idle=c.v<.1 ? c.idle+dt : 0;
  if(c.s>=c.edge.len) {
    life.next(c);
    c.think=0;
  }
}
