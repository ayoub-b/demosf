import * as THREE from 'three';
import {Shape,paint} from './kit.js';

export const bagColors=[null,new THREE.Color('#ffdb22'),new THREE.Color('#ff6418')];
export const jackets=[null,new THREE.Color('#00847c'),new THREE.Color('#ed551a')];

// One draw for both fleets. The lid, zip, piping and reflective tape read at
// street distance. Only the three outer panels carry the local wordmark.
export function deliveryBox() {
  const shape=new Shape(), trim={color:'#00524e'};
  shape.box(.57,.48,.5,{at:[0,1.055,.687],tint:1});
  shape.box(.59,.065,.52,{at:[0,1.34,.687],tint:1});
  shape.box(.59,.025,.52,{at:[0,1.30,.687],...trim});
  shape.box(.58,.065,.51,{at:[0,.83,.687],...trim});
  shape.box(.582,.021,.512,{at:[0,.887,.687],color:'#edf3ec'});
  shape.box(.47,.032,.58,{at:[0,.785,.65],color:'#191d23'});
  for(const s of [-1,1]) {
    shape.tube([[s*.125,.555,.585],[s*.125,.772,.76]],.021,{color:'#252a2d'});
    for(const z of [.44,.934]) shape.box(.023,.475,.024,{at:[s*.28,1.075,z],...trim});
  }
  const g=shape.build(), uv=[];
  for(let i=0;i<shape.p.length;i+=3) {
    const x=shape.p[i],y=shape.p[i+1],z=shape.p[i+2];
    const nx=shape.n[i], nz=shape.n[i+2];
    if(i<108 && (nx || nz>0)) uv.push(.5+(nx?-nx*(z-.687)/.5:x/.57),.5+(y-1.055)/.48);
    else uv.push(.02,.02);
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,256,256);
  ctx.fillStyle='#003e42'; ctx.textAlign='center';
  ctx.font='900 100px sans-serif'; ctx.fillText('دابا',128,112,210);
  ctx.font='italic 900 39px sans-serif'; ctx.fillText('» DABA',125,174,215);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return [g,paint({map,roughness:.72})];
}

// Rotate each part about the same contact patch, including the raised helmet.
export function bank(e,n,angle) {
  if(!angle) return;
  const i=n*16, c=Math.cos(angle), s=Math.sin(angle);
  const sx=Math.hypot(e[i],e[i+2]), sy=e[i+5];
  const dx=e[i]/sx, dz=e[i+2]/sx, y=e[i+13];
  e[i+12]+=dx*y*s; e[i+14]+=dz*y*s; e[i+13]*=c;
  e[i]*=c; e[i+1]=-s*sx; e[i+2]*=c;
  e[i+4]=s*dx*sy; e[i+5]*=c; e[i+6]=s*dz*sy;
}
