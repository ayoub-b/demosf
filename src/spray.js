import * as THREE from 'three';

// One repeating height field, bilinearly sampled by tyres and road material.
// Half a texel places the sampled world origin at the centre of texel zero.
const size = 512, scale = 8, pixels = new Uint8Array(size * size);
let seed = 2612;
for (let i=0; i<pixels.length; i++) {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  pixels[i] = seed >>> 24;
}
const sample = (x,z) => pixels[(z & 511)*size + (x & 511)];
function height(x,z) {
  const i=Math.floor(x), j=Math.floor(z), u=x-i, v=z-j;
  return ((sample(i,j)*(1-u)+sample(i+1,j)*u)*(1-v) + (sample(i,j+1)*(1-u)+sample(i+1,j+1)*u)*v)/255;
}
export const pools = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
pools.wrapS = pools.wrapT = THREE.RepeatWrapping;
pools.minFilter = pools.magFilter = THREE.LinearFilter;
pools.needsUpdate = true;

export function depth(x,z) {
  const h = height(x*.5,z*.5)*.69 + height(x*2,z*2)*.23 + height(x*scale,z*scale)*.08;
  const t = Math.max(0, Math.min(1, (h-.57)/.15));
  return t*t*(3-2*t);
}
export const poolGLSL = `
  float waterHeight(vec2 p){return texture2D(tPool,(p+.5)/512.).r;}
  float depthAt(vec2 w){
    return smoothstep(.57,.72,waterHeight(w*.5)*.69+waterHeight(w*2.)*.23+waterHeight(w*8.)*.08);
  }`;

// Small ballistic arcs in a fixed buffer. Once launched, water stays in world
// coordinates as the vehicle moves on. One draw call for every nearby wheel.
export class Spray {
  constructor(scene, calm) {
    this.max = calm ? 0 : 512;
    this.live = 0;
    this.pos = new Float32Array(Math.max(3,this.max)*3);
    this.vel = new Float32Array(this.max*3);
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos,3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.attr);
    this.mesh = new THREE.Points(geo, new THREE.PointsMaterial({
      color:0xb8deee, size:.031, transparent:true, opacity:.58, depthWrite:false
    }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 83;
    scene.add(this.mesh);
    this.time = this.next = 0;
  }
  wheel(x,z,dx,dz,v,car,d,pan,source,dt,audio) {
    const wet = depth(x,z);
    if (wet < .15 || v < 1.8) return;
    const k = wet * Math.min(v/10,1.3);
    if (k>.24 && this.time > (source.splashAt || 0) && (!car || this.time > this.next)) {
      audio.splash(k * (car ? 1.55 : 1),pan,d);
      source.splashAt = this.time + .22;
      if (car) this.next = this.time + .13;
    }
    const n = Math.floor(dt * k * (car ? 160 : 245) + Math.random());
    for (let i=0; i<n && this.live<this.max; i++) {
      const j = this.live++ * 3, side = (Math.random()-.5)*(car?5:3), along = v*(Math.random()-.32)*.45;
      this.pos[j]=x; this.pos[j+1]=.055; this.pos[j+2]=z;
      this.vel[j]=dx*along-dz*side;
      this.vel[j+1]=(.65+Math.random()*1.45)*Math.sqrt(k);
      this.vel[j+2]=dz*along+dx*side;
    }
  }
  update(dt,b,cars,yaw,audio) {
    if (!b.wet) { this.live=0; this.mesh.visible=false; return; }
    this.time+=dt;
    const p=this.pos, v=this.vel;
    for (let i=this.live-1;i>=0;i--) {
      const j=i*3;
      v[j+1]-=9.81*dt;
      for(let k=j;k<j+3;k++) p[k]+=v[k]*dt;
      if(p[j+1]<.02) {
        const end=(--this.live)*3;
        p.copyWithin(j,end,end+3);
        v.copyWithin(j,end,end+3);
      }
    }
    if (b.surface!=='dirt' && !b.onFoot) {
      const dx=Math.sin(b.yaw), dz=-Math.cos(b.yaw);
      for(const s of [-.5,.5]) this.wheel(b.x+s*dx,b.z+s*dz,dx,dz,b.v,false,0,0,b,dt,audio);
    }
    for (const c of cars) {
      if (c.off || !Number.isFinite(c.X) || c.v<2) continue;
      const x=c.X-b.x,z=c.Z-b.z,d=Math.hypot(x,z);
      if (d>22) continue;
      const pan=(x*Math.cos(yaw)+z*Math.sin(yaw))/(d||1);
      const dx=Math.sin(c.yaw),dz=-Math.cos(c.yaw);
      for (const side of [-.74,.74]) {
        this.wheel(c.X+dx*c.half*.61-dz*side,c.Z+dz*c.half*.61+dx*side,dx,dz,c.v,true,d,pan,c,dt,audio);
      }
    }
    this.mesh.visible = !!this.live;
    if (this.live) {
      this.mesh.geometry.setDrawRange(0,this.live);
      this.attr.clearUpdateRanges();
      this.attr.addUpdateRange(0,this.live*3);
      this.attr.needsUpdate=true;
    }
  }
}
