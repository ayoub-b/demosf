// Street-facing details drawn from the three photo references in README.
// The fronts face local -Z. Positive X runs to the viewer's left.
import * as THREE from 'three';
import { Shape } from './kit.js';
import { arch, rect, slab, strip, move } from './mosque.js';

const ivory = '#eee8d7', white = '#fff9e9', shadow = '#baa98e', bronze = '#735037';
const iron = '#27282a', glass = '#30414a', wood = '#663c21', red = '#a13b29';
const pi = Math.PI;
function builder() {
  const shape = new Shape();
  const box = (color,w,h,d,x,y,z,ry=0) => shape.box(w,h,d,{color,at:[x,y,z],rot:[0,ry,0]});
  return {shape,box};
}

export function frontages({site,mesh,tex,painted,clock,market}) {
  // A single transparent atlas for the lettering, cast shadow and shaded edge.
  const letters = tex(1024,512,(q,w) => {
    q.textBaseline = 'middle';
    q.textAlign = 'center';
    for (const [i,text,ink] of [[0,'R I A L T O',red],[1,'CINÉMA   THÉÂTRE',red],
      [2,'RICK’S  CAFÉ',iron],[3,'السوق المركزي   •   MARCHÉ CENTRAL','#345954']]) {
      q.font = '700 '+[114,88,103,58][i]+'px Alexandria, sans-serif';
      q.shadowColor = '#31180099';
      q.shadowBlur = 4;
      q.shadowOffsetY = 5;
      q.fillStyle = ink;
      q.fillText(text,w/2,i*128+65,w-22);
    }
  });
  const sign = new THREE.MeshStandardMaterial({map:letters,alphaTest:.32,roughness:.7,
    emissiveMap:letters,emissive:'#ffdbac',emissiveIntensity:0});
  function name(g,index,x,y,z,w,h,r=0) {
    const geo = new THREE.PlaneGeometry(w,h,r ? 64 : 1);
    const {position:p,uv} = geo.attributes;
    for (let i=0;i<p.count;i++) {
      uv.setY(i,(3-index+uv.getY(i))*.25);
      if (!r) continue;
      // Wrap over the drum and continue along both tangent walls.
      const a = pi/4+p.getX(i)/r, t = Math.max(0, Math.min(pi/2,a));
      p.setXYZ(i,-r*(Math.sin(t)+(a-t)*Math.cos(t)),p.getY(i),
        -r*(Math.cos(t)-(a-t)*Math.sin(t)));
    }
    if (r) geo.computeVertexNormals();
    mesh(g,geo,sign,x,y,z,r ? 0 : pi);
  }
  const lamp = new THREE.MeshStandardMaterial({color:'#fff1c8',emissive:'#ffb664'});
  const lit = (g,x,y,z,w,h,d) => mesh(g,new THREE.BoxGeometry(w,h,d),lamp,x,y,z);
  {
    // Cinéma Rialto, outside corner of the block on Rue Salah Ben Bouchaib.
    const g = site(508.2,64.6,22.4), {shape,box} = builder();
    const band = (color,y,h,r) => {
      box(color,10,h,r,9,y,4-r/2);
      box(color,r,h,7,4-r/2,y,7.5);
      shape.cyl(r,r,h,48,{color,at:[4,y,4]});
    };
    box(ivory,10,12,7,9,6,7.5);
    band(ivory,6,12,4);
    // Fluted drum, projecting cornices and stepped Art Deco crown.
    for(const [y,h,r,c] of [[.36,.72,4.1,shadow],[3.58,.22,4.3,shadow],[3.94,.55,4.7,white],
      [4.25,.12,4.8,red],[8,.12,4.14,shadow],[9,1.9,4.17,ivory],[10.08,.23,5,shadow],
      [11.02,1.7,5,white],[11.94,.18,5.08,ivory],[12.32,.55,4,ivory]]) band(c,y,h,r);
    for (const [y,r,h] of [[12.8,3.98,1.7],[13.74,4.04,.17],[14.25,3.4,1]]) {
      shape.cyl(r,r,h,48,{at:[4,y,4],color:white});
    }
    shape.add(new THREE.SphereGeometry(3.21,32,12,0,2*pi,0,pi/2),
      {at:[4,14.7,4],scale:[1,.7,1],color:ivory});
    for (let i=0;i<=6;i++) {
      const a=i*pi/12, s=Math.sin(a), c=Math.cos(a);
      const panel = (color,w,h,r,y) => box(color,w,h,.12,4-r*s,y,4-r*c,a);
      panel(i%2 ? red : white,.49,3.55,4.02,6.12);
      panel(bronze,1.04,3.33,4,1.7);
      panel(glass,.91,2.38,4.06,1.83);
      panel('#d89e4a',.046,.6,4.16,1.32);
      panel('#e6bb74',.95,.05,4.15,2.58);
    }
    for (const side of [0,1]) for (let i=0;i<(side?2:3);i++) {
      const t=6.1+i*3;
      const panel = (c,w,h,y,d) => box(c,w,h,.13,side?-d:t,y,side?t:-d,side*pi/2);
      panel(shadow,2.46,3.1,6.16,.025);
      panel('#8b4937',2.21,2.91,6.16,.12);
      for (let j=-3;j<=3;j++) box('#693123',.055,2.91,.05,side?-.21:t+j*.31,6.16,side?t+j*.31:-.21,side*pi/2);
      panel(iron,2.38,3.51,1.8,.01);
      panel(bronze,1.76,2.53,1.82,.1);
      panel('#284950',1.57,2.35,1.82,.18);
      panel('#e2ac6b',1.46,.3,2.43,.27);
      panel(red,1.1,.64,1.62,.27);
    }
    name(g,0,4,9,4,8.4,1.49,4.24);
    name(g,1,4,11.02,4,18,1.45,5.075);
    name(g,0,4,3.94,4,6.6,.59,4.745);
    for(let i=0;i<15;i++) {
      const a = (i+.5)*pi/30;
      lit(g,4-4.46*Math.sin(a),3.62,4-4.46*Math.cos(a),.12,.1,.12);
    }
    mesh(g,shape.build(),painted);
  }
  {
    // Rick's Café. Upper salon overlooking the carved wooden entrance.
    const g=site(-30,-1116,-22), {shape,box}=builder();
    box(white,14,9.28,11,0,4.64,0);
    for(const y of [.42,4.34,8.76,9.29]) box(ivory,14.22,.19,11.25,0,y,0);
    box(white,5.1,6.1,1.2,0,7.42,-5.83);
    box(ivory,5.67,.24,1.62,0,10.43,-5.85);
    for (let i=-31;i<=31;i++) {
      shape.cyl(.116,.116,.42,7,{rot:[pi/2,0,0],at:[i*.225,9.42,-5.55],color:i%3?'#4b5541':'#696f55'});
    }
    // Backlit brass nameplate beside the entrance.
    box(ivory,2.38,.55,.09,0,4.02,-5.75);
    name(g,2,0,4.02,-5.81,2.32,.42);
    box(shadow,3.8,4.12,.14,0,2.07,-5.56);
    box(wood,3.2,3.77,.16,0,1.9,-5.68);
    for (const s of [-1,1]) {
      for (const x of [3.87,5.32]) {
        const path=move(arch(1.02,2.69),x*s,5.16);
        shape.add(slab(path,[],.08),{color:wood,at:[0,0,-5.62]});
        shape.add(strip(path,.15,.13),{color:ivory,at:[0,0,-5.65]});
        box('#291f21',.74,1.99,.1,x*s,6.22,-5.67);
        box(bronze,.065,2.32,.1,x*s,6.39,-5.74);
      }
      box(ivory,2.96,.14,.42,4.59*s,5.09,-5.69);
      box(iron,2.42,2.48,.13,4.78*s,2.08,-5.58);
      box('#795536',2.13,2.22,.13,4.78*s,2.08,-5.68);
      for (let i=-4;i<=4;i++) box(iron,.053,2.28,.07,4.78*s+i*.234,2.08,-5.79);
      for (const y of [1.32,2.08,2.84]) box(iron,2.25,.065,.09,4.78*s,y,-5.79);
      for (const y of [.84,2.49]) {
        box('#9c592b',1.29,1.36,.12,s*.77,y,-5.81);
        box('#754022',1.11,1.18,.08,s*.77,y,-5.91);
      }
      shape.ball(.08,{at:[s*.17,1.42,-6],color:'#d6ae5b'});
      for (const [y,r,h,z] of [[2.03,.22,4,-5.86],[3.93,.36,.33,-5.86],[7.83,.16,3.42,-6.49],[9.21,.31,.3,-6.49]]) {
        shape.cyl(r,r*.96,h,14,{at:[s*(y<5?1.89:2.33),y,z],color:y<5?wood:ivory});
      }
      lit(g,s*2.83,3.05,-5.85,.29,.6,.35);
      for(const y of [2.72,3.4]) box(iron,.47,.12,.48,s*2.83,y,-5.85);
    }
    box(glass,4.34,3.06,.12,0,7.47,-6.5);
    for(let i=-5;i<=5;i++) box(iron,.06,3.09,.12,i*.422,7.47,-6.61);
    for(let j=0;j<=5;j++) box(iron,4.31,.064,.08,0,6+j*.61,-6.62);
    box(shadow,5.76,.46,2.35,0,4.68,-6.44);
    box(white,5.98,.24,2.56,0,4.99,-6.44);
    box(ivory,5.76,.17,.27,0,6.08,-7.48);
    for(let k=-10;k<=10;k++) {
      shape.cyl(.064,.101,.96,8,{at:[k*.268,5.56,-7.48],color:white});
      shape.ball(.112,{at:[k*.268,5.52,-7.48],color:ivory},6);
    }
    lit(g,0,4.44,-6.48,3.6,.04,.32);
    name(g,2,0,9.73,-6.48,4.33,.75);
    mesh(g,shape.build(),painted);
  }
  // Both the rear shopping lane and the boulevard have street fronts.
  // Reuse the gate geometry on the tram side of the market.
  const entrance = new THREE.Group();
  marketGate(entrance,mesh,painted,clock,name,lit);
  const boulevard = entrance.clone();
  boulevard.rotation.y = pi;
  market.add(entrance,boulevard);
  return n => { sign.emissiveIntensity=.08+n*.91; lamp.emissiveIntensity=.19+n*2.1; };
}

function marketGate(g,mesh,painted,clock,name,lit) {
  const {shape,box} = builder();
  const gate = arch(5.36,7.56);
  gate[0].y = gate.at(-1).y = .001;
  shape.add(slab(rect(14,11),[gate],1.68),{at:[0,0,-31.85],color:ivory});
  // Deep, shaded passage behind the gate. The decorative arch is not a shortcut.
  box('#262323',6.9,8,.12,0,4,-30.1);
  for(const s of [-1,1]) {
    box(ivory,3.8,9.3,.19,s*4.86,4.7,-30.16);
    box(shadow,.54,10.96,.6,s*6.79,5.48,-31.85);
    for(const y of [.5,9.8,10.4]) box(ivory,.94,.33,.79,s*6.79,y,-31.98);
    box('#406455',2.24,2.4,.15,s*5.25,1.28,-31.97);
    // Geometric zellige in the spandrels above eye level.
    box('#42705f',2.13,6.98,.16,s*5.25,5.97,-31.99);
    for(let i=0;i<5;i++) for(let j=0;j<16;j++) {
      const col=(i+j)%2 ? '#82906b' : '#c99859';
      shape.box(.245,.245,.045,{at:[s*(4.42+i*.414),2.79+j*.42,-32.09],rot:[0,0,pi/4],color:col});
    }
    box('#836143',.17,7.18,.25,s*4.04,5.97,-32.05);
    box('#795736',.19,7.59,.18,s*2.35,3.78,-30.31);
    lit(g,s*2.2,3.56,-30.39,.14,1.15,.12);
  }
  for(const [w,h,color] of [[7.36,8.85,'#b88352'],[6.84,8.53,'#796048'],[6.4,8.24,'#c8a373'],
    [5.94,7.94,'#946642'],[5.46,7.64,'#d7b884']])
    shape.add(strip(arch(w,h),.24,.23),{at:[0,0,-31.89],color});
  for(const [y,w,h,c] of [[9.33,12.76,.42,'#386250'],[9.58,13,.13,bronze],[10.78,14.4,.24,ivory],[11.03,14.6,.18,white]])
    box(c,w,h,.48,0,y,-31.96);
  name(g,3,0,10.16,-31.96,9.9,.92);
  shape.cyl(.72,.72,.24,32,{at:[0,11.02,-32.41],rot:[pi/2,0,0],color:'#32484b'});
  mesh(g,new THREE.CircleGeometry(.6,32),clock,0,11.02,-32.55,pi);
  // Produce in sloping wooden trays between the tiled piers.
  for(const s of [-1,1]) for(let i=0;i<3;i++) {
    const x=s*(14.05+i*5.62), color=['#486963','#95613b','#416277'][i];
    shape.box(3.76,.1,1.54,{at:[x,3.34,-30.1],rot:[-.21,0,0],color});
    box(color,3.76,.28,.09,x,3.07,-30.85);
    for(const side of [-1,1]) {
      const u=x+side*1.77;
      shape.tube([[u,2.28,-29.47],[u,3.11,-30.78],[u,3.48,-29.44]],.038,{color:iron});
    }
    for(let j=0;j<3;j++) {
      const X=x+(j-1)*.92;
      box(wood,.79,.78,.89,X,.44,-30.02);
      for(const y of [.21,.51,.78]) box('#b38a58',.88,.11,.08,X,y,-30.49);
      for(let k=0;k<12;k++) shape.ball(.127,{at:[X+(k%4-1.5)*.198,.86+(k%3)*.033,-30.24+Math.floor(k/4)*.21],
        color:['#ac3321','#8fa43c','#ed9024'][(i+j)%3]},5);
    }
  }
  mesh(g,shape.build(),painted);
}
