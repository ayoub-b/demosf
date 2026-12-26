// Plan view in metres. [offset ahead of axle origin, half length, half width].
// The donkey is narrower than the fruit cart. Keep a gap beside its shoulders.
const bodies = {
  bicycle: [[.04,.91,.35]],
  motorbike: [[.01,1.02,.42]],
  skateboard: [[0,.45,.3]],
  carrossa: [[-.57,1.19,.79],[1.53,1.16,.46]]
};
// Matches the bodywork in scripts/blender/cars.py and coachShape.
const dimensions = {
  taxi:[2.175,.88], sedan:[2.175,.88], hatch:[2.035,.87],
  box:[1.845,.78], uno:[1.845,.78], grand:[2.25,.88],
  suv:[2.165,.9], van:[2.18,.89], bus:[5.9,1.25]
};
const scooter=[.93,.38], saloon=[2.15,.88];
const shape=c=>dimensions[c.model] || (c.half<1.2?scooter:saloon);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Hide a model only when the lens actually enters it. A circle the length
// of a bus would hide it across most of the adjacent lane.
export function insideTraffic(c,eye) {
  const x=eye.x-c.X,z=eye.z-c.Z;
  if(Math.abs(x)>7 || Math.abs(z)>7 || eye.y>(c.model==='bus'?3.45:2.1)) return false;
  const [l,w]=shape(c),dx=Math.sin(c.yaw),dz=-Math.cos(c.yaw);
  return Math.abs(x*dx+z*dz)<l+.09 && Math.abs(z*dx-x*dz)<w+.09;
}

// Do not layer a near-miss whoosh over a strike. Only count parallel
// passes with a clear air gap beyond both vehicles’ actual sides.
export function closePass(c,p,lateral) {
  const part=(bodies[p.vehicle] || bodies.bicycle)[0];
  const gap=Math.abs(lateral)-shape(c)[1]-part[2];
  return gap>.09 && gap<.82 && !c.hc && !p.impactMotion?.cool;
}

export function clearImpact(p) {
  p.impactMotion=null;
  p.startX=p.x; p.startZ=p.z; p.startYaw=p.yaw;
}

// Integrate the decaying impulse analytically. Bike.update passes the resulting
// displacement through its normal substeps, so a shove still respects walls.
export function beginRide(p,dt,input) {
  p.startX=p.x; p.startZ=p.z; p.startYaw=p.yaw;
  const m=p.impactMotion;
  if(!m)return input;
  if(p.onFoot || p.vehicle!==m.vehicle) { clearImpact(p); return input; }
  const rate=p.wet?4.7:6.4, decay=Math.exp(-rate*dt), turn=Math.exp(-9*dt);
  m.dx=m.x*(1-decay)/rate;
  m.dz=m.z*(1-decay)/rate;
  p.yaw+=m.spin*(1-turn)/9;
  m.x*=decay; m.z*=decay; m.spin*=turn;
  m.cool=Math.max(0,m.cool-dt);
  m.lock=Math.max(0,m.lock-dt);
  if(!m.cool && Math.abs(m.x)+Math.abs(m.z)+Math.abs(m.spin)<.008)p.impactMotion=null;
  // Ease in the power. The rider can steer, brake or back out immediately.
  if(m.lock && input.go>0)return {...input,go:input.go*Math.max(0,1-m.lock/.17),sprint:false};
  return input;
}

export function beginTraffic(c,dt) {
  c.prevX=c.X; c.prevZ=c.Z; c.prevYaw=c.yaw;
  c.prevS=c.s; c.prevEdge=c.edge;
  c.impactBrake=Math.max(0,(c.impactBrake||0)-dt);
  c.hc=Math.max(0,(c.hc||0)-dt);
}

// Swept separating axes. Clip the common time interval against both faces of
// each box axis, interpolating projected support at the two headings. Preserve
// the entering face even if either vehicle travels entirely past it in a step.
function sweep(p,c,part,l,w) {
  const [offset,length,width]=part;
  const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw),gx=Math.sin(c.yaw),gz=-Math.cos(c.yaw);
  const ax=Math.sin(p.startYaw),az=-Math.cos(p.startYaw),bx=Math.sin(c.prevYaw),bz=-Math.cos(c.prevYaw);
  const x0=p.startX+ax*offset-c.prevX,z0=p.startZ+az*offset-c.prevZ;
  const x1=p.x+fx*offset-c.X,z1=p.z+fz*offset-c.Z;
  let enter=0,exit=1,nx=0,nz=0,depth=Infinity,depth0=Infinity;
  function axis(x,z) {
    const start=x*x0+z*z0,end=x*x1+z*z1;
    const r0=length*Math.abs(ax*x+az*z)+width*Math.abs(ax*z-az*x)+
             l*Math.abs(bx*x+bz*z)+w*Math.abs(bx*z-bz*x);
    const r1=length*Math.abs(fx*x+fz*z)+width*Math.abs(fx*z-fz*x)+
             l*Math.abs(gx*x+gz*z)+w*Math.abs(gx*z-gz*x);
    for(let s=-1;s<=1;s+=2) {
      const a=s*start-r0,b=s*end-r1;
      if(a>0 && b>0)return false;
      if(a>0) {
        const t=a/(a-b);
        if(t>enter) { enter=t; nx=x*s; nz=z*s; depth=-b; }
      } else if(b>0) exit=Math.min(exit,a/(a-b));
      else if(!enter && -a<depth0) {
        // Contact already present at the start. Use the nearest initial face
        // rather than swapping sides if the rider keeps pressing forward.
        depth0=-a; nx=x*s; nz=z*s; depth=-b;
      }
    }
    return enter<=exit;
  }
  if(!axis(gx,gz) || !axis(-gz,gx) || !axis(fx,fz) || !axis(-fz,fx))return;
  if(c.yaw!==c.prevYaw && (!axis(bx,bz) || !axis(-bz,bx)))return;
  if(p.yaw!==p.startYaw && (!axis(ax,az) || !axis(-az,ax)))return;
  if(!enter && exit<1 || depth<=0)return;
  return {enter,nx,nz,depth,offset,length,width};
}

export function resolveTraffic(p,c,dt,news) {
  if(p.onFoot || !dt || c.prevX===undefined || p.startX===undefined)return;
  const reach=c.half+3.1+Math.abs(p.x-p.startX)+Math.abs(p.z-p.startZ)+
    Math.abs(c.X-c.prevX)+Math.abs(c.Z-c.prevZ);
  if(Math.abs(c.X-p.x)>reach || Math.abs(c.Z-p.z)>reach)return;
  const [l,w]=shape(c);
  let hit;
  for(const part of bodies[p.vehicle] || bodies.bicycle) {
    const h=sweep(p,c,part,l,w);
    if(h && (!hit || h.enter<hit.enter || h.enter===hit.enter && h.depth>hit.depth))hit=h;
  }
  if(!hit)return;
  const {nx,nz,enter,depth,offset,length,width}=hit;
  const cx=c.X-c.prevX,cz=c.Z-c.prevZ,px=p.x-p.startX,pz=p.z-p.startZ;
  const relativeX=(cx-px)/dt,relativeZ=(cz-pz)/dt;
  const normal=Math.max(0,relativeX*nx+relativeZ*nz);
  const tangent=Math.abs(relativeX*nz-relativeZ*nx);
  const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw);
  const fore=nx*fx+nz*fz,side=nz*fx-nx*fz;
  const fresh=normal>=2.3 && !c.hc && !p.impactMotion?.cool;
  const kind=c.model==='bus'?'bus':c.half<1.2?'moped':'car';
  // Rewind only the part of traffic movement that caused penetration.
  // Stop a driver pushing into a rider. A car struck from behind can roll on.
  const approach=cx*nx+cz*nz;
  if(approach>.01*dt) {
    const back=Math.min(1-enter,depth/approach);
    c.X-=cx*back; c.Z-=cz*back;
    if(c.edge===c.prevEdge)c.s-=(c.s-c.prevS)*back;
    c.mx=c.mz=c.v=0;
    c.impactBrake=Math.max(c.impactBrake,.3);
  }
  const correction=depth-((c.prevX+cx-c.X)*nx+(c.prevZ+cz-c.Z)*nz);
  // A mode change can start in overlap. Limit its depenetration per second.
  const push=Math.min(correction+.002,Math.hypot(px,pz)+dt*3);
  p.x+=nx*push; p.z+=nz*push;
  p.collide?.();
  const into=p.v*fore;
  const glide=p.v>0 && into<0 && Math.abs(fore)<.62;
  if(into<0) {
    const follow=Math.min(0,approach/dt);
    const block=Math.min(0,into-follow);
    if(glide) {
      // The tyres track along a panel. Only convert wheel speed to its
      // tangent component on first contact, then integrate friction in time.
      // Re-projecting on every tick made high-refresh devices stick to buses.
      if(fresh)p.v*=Math.abs(side)*(1-Math.min(.14,normal*.015));
      else p.v*=Math.exp(-dt*(.25+fore*fore*2));
    } else {
      p.v-=block*fore;
      p.v*=1-Math.min(.22,normal*.016);
    }
  }
  if(fresh) {
    // Limit energy transfer to a playable skid, scaled by the mass of each
    // vehicle. Force through the nose and tail rotates in opposite directions.
    const mass=p.vehicle==='carrossa'?.34:p.vehicle==='motorbike'?.76:1;
    const kick=Math.min(3.35,normal*(approach>0?.31:.15))*mass*(kind==='moped'?.74:1);
    // Use the struck corner on an oblique contact, and the centre of
    // overlapping faces on parallel ones. The bus centre can be metres away.
    const along=offset+(Math.abs(fore)>.01 ? -Math.sign(fore)*length :
      clamp((c.X-p.x)*fx+(c.Z-p.z)*fz-offset,-length,length));
    const across=Math.abs(side)>.01 ? -Math.sign(side)*width :
      clamp((c.Z-p.z)*fx-(c.X-p.x)*fz,-width,width);
    const lever=clamp(along*side-across*fore,-1,1);
    const spin=glide
      ? Math.sign(side)*9*Math.min(.55,Math.asin(-fore)+.035)
      : clamp(lever*normal*.13,-1.26,1.26)*mass;
    p.impactMotion={x:nx*kick,z:nz*kick,spin,lock:Math.min(.43,.11+normal*.026),
      dx:0,dz:0,cool:.55,vehicle:p.vehicle};
    c.impactBrake=Math.min(1.7,.45+normal*.085);
    c.braking=.42; c.cl=3; c.tooted=Math.max(c.tooted||0,1.1);
    news.push({ k:'crash',kind,v:normal,glancing:tangent>normal*1.35,
      nx,nz,side,fore,pan:-side,X:p.x+fx*along-fz*across,Z:p.z+fz*along+fx*across });
    // Look towards the point of contact from the left-hand driving seat.
    // Keep this side as the rider slides away from the bumper.
    const acrossCab=(p.x-c.X)*Math.cos(c.yaw)+(p.z-c.Z)*Math.sin(c.yaw)+.36;
    c.glance=acrossCab>=0?1:-1;
    c.hc=1.1;
  }
  // Keep the lockout alive until bodies separate, even under held throttle.
  if(c.hc>0)c.hc=Math.max(c.hc,.34);
  p.pose?.(0);
  return hit;
}
