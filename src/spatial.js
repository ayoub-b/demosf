// The audio listener stays at the origin looking down -Z. Rotate source
// positions into the camera frame, independent of the direction of travel.
export function relative(x,z,yaw) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  return [x*c+z*s, z*c-x*s];
}

// Keep the expensive headphone processing for moving foreground sounds.
// Levels, occlusion and air absorption already depend on distance upstream.
export class Spatial {
  constructor(context,limit=3) {
    this.c=context;
    this.limit=limit;
    this.used=0;
  }
  channel(x,z,height,focus) {
    const c=this.c;
    let node,hrtf=false;
    if(focus && this.used<this.limit && c.createPanner) {
      try {
        node=c.createPanner();
        if(node.positionX) {
          node.panningModel='HRTF';
          node.rolloffFactor=0;
          hrtf=true;
          this.used++;
        }
      } catch { /* Older WebViews still have the stereo path below. */ }
    }
    if(!hrtf) node=c.createStereoPanner();
    const steer=(x,z,yaw,initial=false)=>{
      if(!Number.isFinite(x+z+yaw)) return;
      const [right,back]=relative(x,z,yaw);
      const move=(param,value)=>{
        if(initial) param.value=value;
        else param.setTargetAtTime(value,c.currentTime,.029);
      };
      if(hrtf) {
        move(node.positionX,right);
        move(node.positionY,height);
        move(node.positionZ,back);
      } else move(node.pan,right/Math.max(1.7,Math.hypot(right,back)));
    };
    steer(x,z,0,true);
    let closed=false;
    const close=()=>{
      if(closed)return;
      closed=true;
      node.disconnect();
      if(hrtf)this.used--;
    };
    return {node,hrtf,steer,close};
  }
}

// Find the first solid façade along each of eight bearings. Unlike one
// fixed echo, a narrow alley and a wide boulevard have different delays.
export function wallsAt(city,rider) {
  const walls=[];
  for(let i=0;i<8;i++) {
    const dx=Math.cos(i*Math.PI/4),dz=Math.sin(i*Math.PI/4);
    for(let d=2;d<=20;d+=1.5) {
      if(city.roof(rider.x+dx*d,rider.z+dz*d)<=1.6) continue;
      walls.push({dx,dz,d});
      break;
    }
  }
  return walls;
}

// Mirror a source in the closest plausible wall. Use only visible façades
// with source and listener on the same side of the plane.
export function reflection(walls,x,z,yaw) {
  let nearest=Infinity,wall,offset;
  for(const w of walls||[]) {
    const gap=w.d-x*w.dx-z*w.dz;
    if(gap<.5)continue;
    const detour=w.d*gap;
    if(detour<nearest) {nearest=detour;wall=w;offset=2*gap}
  }
  if(!wall) return null;
  const [rx,rz]=relative(x+offset*wall.dx,z+offset*wall.dz,yaw);
  const d=Math.hypot(rx,rz);
  return {pan:rx/d,delay:Math.max(.006,Math.min(.11,(d-Math.hypot(x,z))/343)),
    gain:.23/(1+d*.062)};
}

// Sample the existing metre-scale roof map, skipping both endpoints at doorways.
export function obstructed(city, rider, dx, dz) {
  if (!city || !rider) return false;
  const n = Math.ceil(Math.hypot(dx, dz) / 1.5);
  for (let i = 1; i < n; i++) {
    if (city.roof(rider.x + dx * i / n, rider.z + dz * i / n) > 1.6) return true;
  }
  return false;
}
