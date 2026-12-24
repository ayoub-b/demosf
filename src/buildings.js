// 12,500 buildings. The walls are plain rectangles; the windows, shutters, shopfronts and balconies are worked out per pixel from the size of each wall.
// Balconies and awnings close to the rider are real shapes, placed by the same rules (see bays() and the shader).
import * as THREE from 'three';
import { seeded } from './city.js';
import { Shape, Scatter, paint } from './kit.js';

const PAL = [
  ['#f3efe6', '#ece4d4', '#f6f3ec', '#e4d9c6', '#e9dfd0', '#dfe4e4'],  // medina: lime wash
  ['#f4f0e7', '#efe8da', '#f7f5ef', '#e9dfcb', '#ede6dc', '#e6ddcf'],  // centre: the white city
  ['#efe6d6', '#e5d2b8', '#dcc0a0', '#f1ece3', '#d9b596', '#e8dccb', '#cfd3cf'],
  ['#a9b7bf', '#c9c2b4', '#8fa3b0', '#b7b9b5'], ['#b9bdbd', '#a7b2b8', '#c4b8a4', '#9fb0ae'], ['#f4efe6', '#efe3cf', '#e9d3b9', '#f5f2ec']];
const BAY = [3.9, 3.2, 3.4, 1.6, 6, 4], GROUND = [3.2, 4.4, 3.9, 4.5, 3.2, 3.2];
export const bays = (style, len) => Math.floor(len / BAY[style]);

const FRAG = `
varying vec2 vF;flat varying vec4 vI;uniform float uNight;
float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
float bx(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}
vec3 paintOf(float s){return s<.2?vec3(.05,.19,.40):s<.4?vec3(.07,.27,.19):s<.6?vec3(.30,.16,.08):s<.8?vec3(.34,.42,.42):vec3(.46,.11,.08);}
vec3 facEmit;float facRough;
void facade(inout vec3 c){
  facEmit=vec3(0.);facRough=.88;float H=vI.x,sd=vI.y,st=floor(vI.z+.5),L=vI.w,u=vF.x,v=vF.y;
  if(st>6.5){c*=.78+.24*hn(vF*.35)+.08*hn(vF*2.);return;}
  vec3 base=c;float fu=fwidth(u),fv=fwidth(v),w=max(fu,.004)*.8,wv=max(fv,.004)*.8;
  c*=.9+.12*hn(vF*.22+sd*50.);c*=1.-.13*smoothstep(.5,.9,hn(vec2(u*1.6+sd*90.,v*.09)))*smoothstep(H-7.,H,v);
  c*=mix(.74,1.,smoothstep(0.,2.6,v+.8*hn(vec2(u*.6,sd*30.))));
  if(st>5.5){return;}
  if(st>3.5&&st<4.5){c*=.86+.16*sin(u*14.)*(1.-smoothstep(.1,.5,fu));float n=max(1.,floor(L/6.)),cw=L/n,x=fract(u/cw)*cw-cw*.5;float d=bx(x,-1.8,1.8,w)*bx(v,-1.,4.,wv)*step(.6,hh(vec2(floor(u/cw),sd*99.)));c=mix(c,vec3(.24,.32,.36)*(.85+.2*step(.5,fract(v*4.))),d);return;}
  bool medina=st<.5,deco=st>.5&&st<1.5,flats=st>1.5&&st<2.5,glass=st>2.5&&st<3.5;
  float bw=medina?3.9:deco?3.2:flats?3.4:glass?1.6:4.,g=deco?4.4:flats?3.9:glass?4.5:3.2;
  float n=floor(L/bw);float top=floor((H-g)/3.2+.1);
  float fl=v<g?0.:1.+floor((v-g)/3.2),y=v<g?v:mod(v-g,3.2),fh=v<g?g:3.2;
  // cornice and parapet
  float cor=bx(v,H-.55,H-.2,wv);c*=1.+.05*cor;c*=1.-.28*bx(v,H-.85,H-.55,wv);
  if(deco){float bandy=bx(y,0.,.16,wv)*step(.5,fl);c=mix(c,base*1.04,bandy*.8);c*=1.-.2*bx(y,3.02,3.2,wv)*step(.5,fl);}
  if(n<1.||fl>top)return;
  float cw=L/n,co=floor(u/cw),x=(fract(u/cw)-.5)*cw,r=hh(vec2(co+sd*311.,fl+sd*77.)),lod=smoothstep(.35,1.3,max(fu,fv*.8));
  vec3 wood=paintOf(fract(sd*13.7));vec3 night=mix(vec3(1.,.62,.28),vec3(1.,.82,.58),fract(r*7.));float lit=step(1.-.42,fract(r*3.7+.13))*uNight;
  vec3 gl=mix(vec3(.05,.075,.10),vec3(.16,.19,.21),hn(vec2(u*.7+co,v*.5)));vec3 q=c;vec3 em=vec3(0.);float ro=.88;
  if(glass){float mu=bx(abs(x),cw*.5-.06,cw,w),sp=bx(y,0.,.75,wv);gl=mix(vec3(.07,.13,.18),vec3(.16,.24,.30),r);q=mix(gl,base*.75,max(mu,sp));ro=mix(.06,.6,max(mu,sp));em=night*lit*(1.-max(mu,sp))*.55;}
  else if(fl<.5){
    bool shop=(deco||flats)&&fract(sd*7.)>.35&&L>6.;
    if(shop){float in1=bx(x,-cw*.5+.28,cw*.5-.28,w),op=in1*bx(y,-1.,g-1.25,wv),sg=in1*bx(y,g-1.05,g-.4,wv);float shut=step(.62,r);
      vec3 sh=mix(paintOf(fract(r*5.3)),vec3(.5),.35)*(.78+.3*step(.5,fract(y*7.))*(1.-smoothstep(.03,.12,fv)));
      float sy=fract(y/.55),it=floor(u/.17),rw=floor(y/.55);float hs=hh(vec2(it+sd*50.,rw+co*3.));vec3 goods=.5+.42*cos(6.283*(hs+vec3(.02,.36,.62)));goods=mix(goods,vec3(.74,.55,.32),.45);
      float gd=step(.12,sy)*step(sy,.35+.5*fract(hs*9.))*bx(fract(u/.17),.08,.92,w*6.)*step(.25,y)*step(y,2.5);vec3 inside=mix(vec3(.13,.095,.07),goods*.42,gd*(1.-smoothstep(.05,.2,fu)*.6));inside=mix(inside,vec3(.30,.20,.12),step(sy,.1)*step(y,2.6));
      float dw=step(abs(x-cw*.18),.48)*step(y,2.3);inside=mix(inside,vec3(.055,.045,.04),dw);inside*=.6+.5*smoothstep(0.,g,y);
      vec3 o=mix(inside,sh,shut);q=mix(q,o,op);q*=1.-.45*op*smoothstep(g-2.,g-1.25,y);vec3 sc=mix(paintOf(fract(r*9.1)),vec3(.8,.76,.68),step(.55,fract(r*3.1)));
      float ink=step(.45,hn(vec2(u*5.+co*7.,3.)))*bx(y,g-.9,g-.56,wv)*bx(x,-cw*.3,cw*.3,w);q=mix(q,mix(sc,vec3(1.)-sc,ink*.75),sg);
      em=uNight*(night*op*(1.-shut)*.9*inside*4.+sc*sg*.5);ro=mix(.88,.35,op*(1.-shut));}
    else{bool dr=mod(co,3.)<.5;float hw=dr?.62:.48,s=dr?-1.:1.1,t=dr?2.45:2.35;
      float ar=medina&&dr?t-hw+sqrt(max(0.,hw*hw-x*x)):t;float d=bx(x,-hw,hw,w)*bx(y,s,ar,wv),fr=bx(x,-hw-.14,hw+.14,w)*bx(y,s-.1,ar+.16,wv);
      q=mix(q,base*1.05,fr*.8);vec3 dc=dr?wood*(.8+.35*step(.08,abs(x))):gl;q=mix(q,dc,d);float gr=dr?0.:(1.-step(.05,abs(mod(x+.09,.18)-.09)))*(1.-smoothstep(.02,.08,fu));q=mix(q,vec3(.06),d*gr);em=dr?vec3(0.):night*lit*d*.5;ro=mix(.88,dr?.5:.2,d);
      if(medina){float dado=bx(v,-1.,1.15,wv)*step(.5,fract(sd*5.));q=mix(q,q*vec3(.62,.78,.95),dado*(1.-d));}}
  }else{
    bool bal=(deco||flats)&&abs(mod(co+floor(sd*3.),3.)-1.)<.5;
    float hw=medina?.42:deco?.62:flats?.7:.6;if(deco&&fract(sd*11.)>.6)hw=cw*.36;if(bal)hw=max(hw,.8);
    float s=bal?.08:medina?1.15:.95,t=2.45;bool blank=medina&&r<.45;
    if(!blank){float d=bx(x,-hw,hw,w)*bx(y,s,t,wv),fr=bx(x,-hw-.1,hw+.1,w)*bx(y,s-.12,t+.1,wv);
      q=mix(q,base*1.06,fr*.85);q*=1.-.35*bx(x,-hw-.05,hw+.05,w)*bx(y,s-.34,s-.12,wv)*(bal?0.:1.);
      float bar=bx(abs(x),-.03,.03,w)+bx(abs(x),hw-.06,hw,w);vec3 o=mix(gl,base*.9,clamp(bar,0.,1.));
      float cl=step(.62,fract(r*5.1))*step(t-(t-s)*fract(r*17.),y);vec3 slat=mix(wood,vec3(.72,.70,.64),step(.45,fract(sd*3.3)))*(.75+.3*step(.5,fract(y*9.))*(1.-smoothstep(.03,.1,fv)));o=mix(o,slat,cl);
      q=mix(q,o,d);q*=1.-.5*d*smoothstep(t-.35,t,y);em=night*lit*d*(1.-cl)*(1.-clamp(bar,0.,1.))*.75;ro=mix(.88,.12,d*(1.-cl));
      if(!bal&&!deco&&fract(sd*17.)>.45){float sh=bx(abs(x),hw+.03,hw+.46,w)*bx(y,s,t,wv);q=mix(q,wood*(.75+.35*step(.5,fract(y*8.))*(1.-smoothstep(.03,.1,fv))),sh);}
      if(bal){float rl=bx(x,-cw*.5+.12,cw*.5-.12,w);float solid=step(.5,fract(sd*23.));float p=solid*rl*bx(y,0.,.95,wv);q=mix(q,base*.97,p);em*=1.-p;q*=1.-.3*rl*bx(y,2.7,3.2,wv);}}
  }
  c=mix(q,mix(base*.80,q,.35),lod);facEmit=em*mix(1.,.7,lod);facRough=mix(ro,.8,lod);
}`;

export function buildBuildings(scene, city, night) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  mat.onBeforeCompile = s => {
    s.uniforms.uNight = night;
    s.vertexShader = 'attribute vec2 aF;attribute vec4 aI;varying vec2 vF;flat varying vec4 vI;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF;vI=aI;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfacade(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=facRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=facEmit*1.6;');
  };
  const tiles = new Map(), T = 380, col = new THREE.Color(), bal = [], awn = [], rnd = seeded(7);
  const awnCols = ['#b5362c', '#1f5fa8', '#2f7a55', '#d9a441', '#e9e2d2', '#8a2f3c'].map(c => new THREE.Color(c));
  const tileAt = (x, z) => { const k = Math.floor(x / T) + ',' + Math.floor(z / T); let t = tiles.get(k); if (!t) tiles.set(k, t = { p: [], n: [], c: [], f: [], i4: [], i: [] }); return t; };
  const wall = (t, x1, z1, x2, z2, y0, y1, H, seed, st, c) => {
    const l = Math.hypot(x2 - x1, z2 - z1); if (l < .05) return; const nx = (z2 - z1) / l, nz = -(x2 - x1) / l, b = t.p.length / 3;
    t.p.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y1, z1); for (let k = 0; k < 4; k++) { t.n.push(nx, 0, nz); t.c.push(c.r, c.g, c.b); t.i4.push(H, seed, st, l); } t.f.push(0, y0, l, y0, l, y1, 0, y1); t.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const roof = (t, rings, y, c, seed) => {
    const v = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }), b = t.p.length / 3; if (THREE.ShapeUtils.isClockWise(v[0])) v[0].reverse(); for (const h of v.slice(1)) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    for (const r of v) for (const q of r) { t.p.push(q.x, y, q.y); t.n.push(0, 1, 0); t.c.push(c.r, c.g, c.b); t.f.push(q.x, q.y); t.i4.push(y, seed, 7, 1); }
    for (const f of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) t.i.push(b + f[0], b + f[2], b + f[1]);
  };
  const area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
  for (const b of city.buildings) {
    const r0 = b.rings[0], t = tileAt(r0[0], r0[1]), pal = PAL[b.style]; col.set(pal[Math.floor(b.seed * 97) % pal.length]); const H = b.h, par = b.style === 4 ? .2 : .9;
    b.rings.forEach((r, ri) => {
      const ccw = area(r) > 0; // walls always face away from the building
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        let [x1, z1, x2, z2] = [r[j], r[j + 1], r[i], r[i + 1]]; if (ccw === (ri > 0)) [x1, z1, x2, z2] = [x2, z2, x1, z1];
        wall(t, x1, z1, x2, z2, 0, H + par, H + .5, b.seed, b.style, col);
        const len = Math.hypot(x2 - x1, z2 - z1), n = b.style < 4 && b.style !== 3 ? bays(b.style, len) : 0; if (n < 1 || ri) continue;
        const cw = len / n, dx = (x2 - x1) / len, dz = (z2 - z1) / len, nx = dz, nz = -dx, yaw = Math.atan2(nx, -nz);
        if (b.style === 1 || b.style === 2) {
          const g = GROUND[b.style], top = Math.floor((H + .5 - g) / 3.2 + .1), solid = (b.seed * 23) % 1 >= .5;
          for (let c = 0; c < n; c++) {
            const u = (c + .5) * cw, x = x1 + dx * u, z = z1 + dz * u;
            if (Math.abs((c + Math.floor(b.seed * 3)) % 3 - 1) < .5) for (let f = 1; f <= top; f++) bal.push({ x, z, y: g + (f - 1) * 3.2, yaw, s: cw - .24, sy: 1, sz: 1, color: solid ? col.clone() : IRON, solid });
            if ((b.seed * 7) % 1 > .35 && len > 6 && rnd() < .5) awn.push({ x, z, y: g - 1.15, yaw, s: cw - .5, sy: 1, sz: 1, color: awnCols[Math.floor(rnd() * awnCols.length)] });
          }
        }
      }
    });
    roof(t, b.rings, H, col.clone().multiplyScalar(.92), b.seed);
    if (H > 12 && Math.abs(area(r0)) > 130) { // the stair head, on almost every flat roof in the city
      let cx = 0, cz = 0; for (let i = 0; i < r0.length; i += 2) { cx += r0[i]; cz += r0[i + 1]; } cx /= r0.length / 2; cz /= r0.length / 2; const s = 1.7, q = [cx - s, cz - s, cx + s, cz - s, cx + s, cz + s, cx - s, cz + s];
      for (let i = 0; i < 8; i += 2) wall(t, q[i], q[i + 1], q[(i + 2) % 8], q[(i + 3) % 8], H, H + 2.6, H + 9, b.seed, 6, col); roof(t, [new Float32Array(q)], H + 2.6, col, b.seed);
    }
  }
  const group = new THREE.Group(); scene.add(group);
  for (const t of tiles.values()) {
    const g = new THREE.BufferGeometry(), a = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); a('position', t.p, 3); a('normal', t.n, 3); a('color', t.c, 3); a('aF', t.f, 2); a('aI', t.i4, 4); g.setIndex(t.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.renderOrder = 10; m.matrixAutoUpdate = false; group.add(m);
  }
  // near detail. x runs along the wall (scaled to the bay), -z sticks out
  const iron = new Shape().box(1, .12, .95, { at: [0, -.02, -.47], color: '#e8e0d2' }); iron.box(1, .05, .05, { at: [0, .98, -.92], tint: 1 }); for (let i = 0; i <= 12; i++) iron.box(.012, .95, .02, { at: [-.495 + i / 12 * .99, .5, -.92], tint: 1 }); for (const s of [-1, 1]) { iron.box(.02, .05, .9, { at: [s * .49, .98, -.47], tint: 1 }); for (let i = 1; i < 5; i++) iron.box(.008, .95, .02, { at: [s * .49, .5, -i * .19], tint: 1 }); }
  const full = new Shape().box(1, .14, .95, { at: [0, -.02, -.47], tint: 1 }).box(1, .9, .1, { at: [0, .45, -.9], tint: 1 }).box(.03, .9, .9, { at: [-.485, .45, -.45], tint: 1 }).box(.03, .9, .9, { at: [.485, .45, -.45], tint: 1 }).box(1.02, .06, .16, { at: [0, .92, -.9], color: '#f7f3ea' });
  const aw = new Shape().box(1, .03, 1.5, { at: [0, -.32, -.7], rot: [-.42, 0, 0], tint: 1 }).box(1, .22, .02, { at: [0, -.72, -1.38], tint: 1 });
  const pm = paint({ side: THREE.DoubleSide });
  return [new Scatter(scene, bal.filter(b => !b.solid), iron.build(), pm, { max: 130, cap: 2600, shadow: true }), new Scatter(scene, bal.filter(b => b.solid), full.build(), pm, { max: 190, cap: 4000, shadow: true }), new Scatter(scene, awn, aw.build(), pm, { max: 260, cap: 2500, shadow: true })];
}
const IRON = new THREE.Color('#23282c');
