// Run from the repository root. All distances use the game's x,z metres.
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { City } from '../src/city.js';
import { PAL } from '../src/palette.js';
import { tone } from '../src/villas.js';
const city=new City(JSON.parse(readFileSync('data/city.json')));
const [x0,z0,x1,z1]=city.bounds;
const w=Math.ceil((x1-x0)/8), h=Math.ceil((z1-z0)/8);
const input=[w+' '+h];
for(const b of city.buildings) {
  if(b.skip || b.h<1.6)continue;
  const pal=PAL[b.style]||PAL[1];
  const hex=b.style===5?tone(b.seed):b.color||pal[Math.floor(b.seed*97)%pal.length];
  const rgb=hex.slice(1).match(/../g).map(x=>((parseInt(x,16)/255+.055)/1.055)**2.4);
  // Windows and dark shop openings occupy part of each elevation.
  const plaster=[.7,.62,.56,.35,.41,.69][b.style]??.57;
  const face=[b.h,...rgb.map(c=>(plaster*c).toFixed(4))].join(' ');
  for(const ring of b.rings) {
    for(let i=0,k=ring.length-2;i<ring.length;k=i,i+=2) {
      const wall=[ring[k]-x0,ring[k+1]-z0,ring[i]-x0,ring[i+1]-z0];
      input.push(face+' '+wall.map(x=>x.toFixed(2)).join(' '));
    }
  }
}
const work=mkdtempSync(join(tmpdir(),'casa-light-'));
try {
  const valid=Buffer.alloc(w*h*4);
  let i=0;
  for(let z=0;z<h;z++)for(let x=0;x<w;x++)
    for(const dz of [2,6])for(const dx of [2,6])
      valid[i++]=+(city.roof(x0+x*8+dx,z0+z*8+dz)<1.55);
  console.log(w,h,input.length-1,'wall segments');
  execFileSync('g++',['-O3','-std=c++17','-fopenmp','scripts/daylight.cpp','-o',join(work,'trace')]);
  // An isolated street, first with a red east-facing wall, then its
  // blue mirror image. A taller building can cut off the whole beam.
  const test=segments=>{
    writeFileSync(join(work,'segments'),'5 5\n'+segments);
    writeFileSync(join(work,'probes'),Buffer.alloc(100,1));
    execFileSync('./trace',[],{cwd:work});
    const ppm=readFileSync(join(work,'light.ppm')).subarray(-15*5*3);
    return [32,37,42].map(i=>Array.from(ppm.subarray(3*i,3*i+3)));
  };
  const red='12 .8 .25 .09 11 0 11 40\n';
  const blue='12 .09 .25 .8 29 0 29 40\n';
  const zero=[0,0,0], morning=test(red), evening=test(blue);
  assert.deepEqual(test(''),[zero,zero,zero]);
  assert.ok(morning[0][0]>morning[0][1] && morning[0][1]>morning[0][2]);
  assert.deepEqual(morning[2],zero);
  assert.deepEqual(evening[0],zero);
  assert.deepEqual(evening[2],morning[0].slice().reverse());
  assert.deepEqual(test(red+'36 .12 .13 .13 28 0 28 48\n')[0],zero);
  console.log('Reflection colour, time and obstruction checks passed');
  writeFileSync(join(work,'segments'),input.join('\n'));
  writeFileSync(join(work,'probes'),valid);
  execFileSync('./trace',[],{cwd:work,stdio:'inherit'});
  execFileSync('convert',[join(work,'light.ppm'),'-quality','90','assets/daylight.webp']);
} finally {
  rmSync(work,{force:true,recursive:true});
}
