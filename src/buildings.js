// 12,500 buildings. The walls are plain rectangles; the windows, shutters, shopfronts and balconies are worked out per pixel from the size of each wall.
// Balconies and awnings close to the rider are real shapes, placed by the same rules (see bays() and the shader).
import * as THREE from 'three';
import { seeded } from './city.js';
import { Shape, Scatter, paint, Pack, Store, due, rest, models, batch, release } from './kit.js';
import { picture } from './surface.js';
import { PHONE } from './device.js';
import { ShoppingStreets, names, trades } from './commerce.js';
import { displays } from './wares.js';
import { open } from './mood.js';
import { villa, tone as limeOf } from './villas.js';

const KIT = models('assets/facades.bin'); KIT.catch(() => 0); // starts loading at once
const PAL = [
  ['#f8f6f1', '#f4f0e8', '#fbfaf6', '#f2ece0', '#f6f3ec', '#eef2f1', '#f0d9b4', '#f7f4ee'],  // medina: lime wash
  ['#f5f2ea', '#f1ecdf', '#f8f6f0', '#ece4d2', '#f3eee4', '#e8dcc6', '#f7f4ec'],  // centre: the white city
  ['#f4eee2', '#efe3cf', '#e6cdac', '#f7f3ea', '#e9c9a4', '#f2e9db', '#e4e6e2', '#f6f1e7'],
  ['#a9b7bf', '#c9c2b4', '#8fa3b0', '#b7b9b5'], ['#b9bdbd', '#a7b2b8', '#c4b8a4', '#9fb0ae'], ['#f4efe6', '#efe3cf', '#e9d3b9', '#f5f2ec']];
const BAY = [3.9, 3.2, 3.4, 1.6, 6, 4], GROUND = [3.2, 4.4, 3.9, 4.5, 3.2, 3.2];
export const bays = (style, len) => Math.floor(len / BAY[style]);

/** Shop signs, French and Arabic, eight trades with four names each; the pictures behind the glass follow the same order. */
const SIGNS = [['Épicerie Al Baraka', 'بقالة البركة', '#1f6b3a', '#fff'], ['Alimentation Générale', 'مواد غذائية', '#c42a1c', '#fff'], ['Épicerie Nour', 'بقالة النور', '#f1ead8', '#1c5a34'], ['Mini Marché Anfa', 'ميني ماركت أنفا', '#17427c', '#fff'],
  ['Boulangerie Atlas', 'مخبزة الأطلس', '#7a3e1d', '#f6e3bd'], ['Pâtisserie Amandine', 'حلويات أماندين', '#efe3cd', '#6b2f14'], ['Boulangerie du Coin', 'مخبزة الحي', '#b5651d', '#fff'], ['Pâtisserie Yasmine', 'حلويات ياسمين', '#5a2338', '#f3d9c4'],
  ['Pharmacie Centrale', 'الصيدلية المركزية', '#f4f6f3', '#0b7a43'], ['Pharmacie du Port', 'صيدلية الميناء', '#0b7a43', '#fff'], ['Optique Vision', 'بصريات', '#e8edf0', '#12324f'], ['Parapharmacie', 'شبه صيدلية', '#dff0e6', '#0b6a3c'],
  ['Boutique Salma', 'أزياء سلمى', '#1b1b1d', '#e7c98a'], ['Prêt-à-porter', 'ملابس جاهزة', '#ece6da', '#2a2a2c'], ['Caftans Fassi', 'قفطان فاسي', '#6d1d2b', '#f0cf8e'], ['Chaussures Idéal', 'أحذية', '#23426b', '#fff'],
  ['Café du Quartier', 'مقهى الحي', '#3a2115', '#f0dcb4'], ['Café Najma', 'مقهى النجمة', '#0f4a3b', '#f4e6bf'], ['Café Bahia', 'مقهى باهية', '#efe2c8', '#5a2a12'], ['Snack Océan', 'سناك المحيط', '#d8a01e', '#231a0c'],
  ['Téléboutique', 'مخدع هاتفي', '#1d62b5', '#fff'], ['Info Phone', 'هواتف وإكسسوار', '#f2f2f0', '#c42a1c'], ['Réparation GSM', 'إصلاح الهواتف', '#262a30', '#7fd0ff'], ['Cyber Espace', 'سيبر', '#3b2a7a', '#fff'],
  ['Droguerie Hassan', 'عقاقير حسن', '#d9b13a', '#2a2210'], ['Quincaillerie', 'خردوات', '#8c2a1c', '#fff'], ['Droguerie Moderne', 'عقاقير', '#e9e2d0', '#8c2a1c'], ['Électricité', 'كهرباء', '#24508a', '#ffe27a'],
  ['Librairie Al Oumma', 'مكتبة الأمة', '#1f4d3a', '#f2e6c4'], ['Papeterie', 'وراقة', '#f0ead9', '#23426b'], ['Presse et Tabac', 'صحف وتبغ', '#7a1f1f', '#fff'], ['Librairie des Écoles', 'مكتبة المدارس', '#28527a', '#fff']];
function signs() {
  const c = document.createElement('canvas'); const k = PHONE ? .375 : .75; c.width = c.height = 2048 * k; const g = c.getContext('2d'); g.scale(k, k); g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.concat(names).forEach(([fr, ar, bg, fg], i) => { const x = i % 4 * 512, y = (i >> 2) * 128, kind = i >> 2; g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); g.fillStyle = bg; g.fillRect(x, y, 512, 128); const q = g.createLinearGradient(0, y, 0, y + 128); q.addColorStop(0, 'rgba(255,255,255,.14)'); q.addColorStop(1, 'rgba(0,0,0,.20)'); g.fillStyle = q; g.fillRect(x, y, 512, 128); g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 3; g.strokeRect(x + 9, y + 9, 494, 110); g.globalAlpha = 1; g.fillStyle = fg;
    const cross = kind === 2 && i % 4 !== 2, w = cross ? 390 : 470, cx = x + (cross ? 296 : 256); if (cross) { g.fillRect(x + 48, y + 34, 22, 62); g.fillRect(x + 28, y + 54, 62, 22); } g.font = (i % 3 ? '700' : '800') + ' 42px Alexandria,Arial'; g.fillText(fr, cx, y + 90, w); g.font = (i % 2 ? '700 46px Alexandria' : '52px Lalezar') + ',Arial'; g.direction = 'rtl'; g.fillText(ar, cx, y + 42, w);
    g.globalAlpha = .10; g.fillStyle = '#3a2c1c'; for (let k = 0; k < 26; k++) g.fillRect(x + (k * 197 + i * 61) % 512, y, 2 + k % 7, 20 + (k * 53) % 108); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const FRAG = `
varying vec2 vF;flat varying vec4 vI;varying vec3 vP,vWn;uniform float uNight,uDay,uOpen,uLate,uTrading[6];uniform vec3 uSun;uniform sampler2D tPeel,tPlaster,tPn,tShop,tSign;
float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
// Each run of eight adjacent bays gets eight different trades, in a facade-specific order.
float trade(float bay,float seed){
  float offset=floor(fract(seed*61.7)*8.), stride=1.+2.*floor(fract(seed*29.31)*4.);
  return mod(offset+bay*stride,8.);
}
vec3 interior(float seed){
  return mix(vec3(1.12,.96,.79),vec3(.86,1.,1.09),fract(seed*17.81));
}
float hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
float bx(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}
vec3 paintOf(float s){return s<.2?vec3(.05,.14,.30):s<.4?vec3(.05,.20,.14):s<.6?vec3(.22,.12,.06):s<.8?vec3(.30,.36,.36):vec3(.27,.085,.06);}
vec3 facEmit,rd,sl,facN;float facRough,facMetal;vec2 gx,gy;
// Looks into a hole in the wall. xy = where the eye enters, box = left, bottom, right, top, D = depth. Gives the point it meets, how deep, and what: 0 back, 1 side, 2 sill, 3 lintel.
vec4 hole(vec2 p,vec4 b,float D){float tb=D/rd.z;vec2 e=vec2(rd.x>0.?(b.z-p.x)/rd.x:(b.x-p.x)/min(rd.x,-1e-4),rd.y>0.?(b.w-p.y)/max(rd.y,1e-4):(b.y-p.y)/min(rd.y,-1e-4));float t=min(tb,min(e.x,e.y));return vec4(p+rd.xy*t,rd.z*t,t==tb?0.:t==e.x?1.:rd.y>0.?3.:2.);}
float sunAt(vec2 q,float d,vec4 b){if(sl.z<.02)return 1.;vec2 e=q+sl.xy*(d/sl.z);float k=.02+d*.05;return mix(.42,1.,mix(1.,bx(e.x,b.x,b.z,k)*bx(e.y,b.y,b.w,k),uDay));}
vec3 pic(sampler2D t,vec2 uv,vec4 cell,vec2 sc){return textureGrad(t,cell.xy+clamp(uv,.006,.994)*cell.zw,gx*sc*cell.zw,gy*sc*cell.zw).rgb;}
// Enamel, glazed tile and the colour of the bulbs vary independently by bay.
vec3 shopLight(float seed){
  float t=fract(seed*51.31);
  return mix(vec3(1.,.61,.32),vec3(.76,.91,1.),smoothstep(.26,.86,t))*(.50+.62*fract(seed*112.7));
}
vec3 dado(vec2 xy, float seed, float blur){
  vec2 p=abs(fract(xy*6.)-.5);
  float star=min(max(p.x,p.y),(p.x+p.y)*.707);
  vec3 glaze=mix(vec3(.016,.14,.15),vec3(.026,.078,.22),step(.5,fract(seed*13.)));
  vec3 enamel=mix(glaze,vec3(.78,.68,.44),smoothstep(.264,.30,star));
  enamel=mix(enamel,glaze*.55,smoothstep(.35,.38,star));
  return mix(enamel,glaze*1.6,smoothstep(.009,.042,blur));
}
void facade(inout vec3 c){
  facEmit=vec3(0.);facRough=.88;facMetal=0.;facN=vec3(0.,0.,1.);float H=vI.x,sd=vI.y,st=floor(vI.z+.5),L=vI.w,u=vF.x,v=vF.y;gx=dFdx(vF);gy=dFdy(vF);
  // High bits of the wall style select a specific counter on the centre bay.
  float business=floor(max(0.,st)/16.)-1.;
  st-=16.*(business+1.);
  float far=length(vP-cameraPosition);vec4 pl=texture2D(tPlaster,vF/4.+sd*7.);vec3 pn=texture2D(tPn,vF/4.+sd*7.).xyz*2.-1.;float near=exp(-far*.02);
  if(st>8.5&&st<9.5){ // round tiles in rows, from the eaves to the ridge
    float fu=fwidth(u),a=fract(u/.21),k=1.-smoothstep(.05,.16,fu),row=fract(v/.36),id=hh(floor(vec2(u/.21,v/.36))+sd*9.);c*=(.74+.42*id*k)*(.9+.2*hn(vF*.5));c*=mix(.80,mix(.42,1.12,sin(a*3.1416)),k);c*=1.-.45*k*(1.-smoothstep(0.,.14,row));c=mix(c,c*vec3(.62,.60,.52),.5*smoothstep(.5,.8,hn(vF*.7+sd*20.)));if(c.g>c.r)c*=.72;facRough=c.g>c.r?.55:.8;facEmit=vec3(0.);return;}
  if(st>6.5&&st<7.5){c*=pl.rgb*(.58+.3*hn(vF*.35)+.14*hn(vF*2.));c=mix(c,vec3(.30,.27,.24),.45*smoothstep(.55,.8,hn(vF*.12+sd*40.)));return;}
  vec3 N=normalize(vWn),T=vec3(-N.z,0.,N.x),V=normalize(vP-cameraPosition);rd=vec3(dot(V,T),V.y,max(-dot(V,N),.06));sl=vec3(dot(uSun,T),uSun.y,dot(uSun,N));
  float fu=fwidth(u),fv=fwidth(v),w=max(fu,.004)*.8,wv=max(fv,.004)*.8;
  // weather: rain streaks from the parapet, damp and soot at the foot, patches where the render has come off
  {vec3 w0=mix(vec3(.78),pl.rgb,.6)/.80;float cl=dot(c,vec3(.33));if(st<2.5)c=mix(c,cl*vec3(1.015,1.,.97),.38)*1.05;c*=w0;}facN=vec3(pn.xy*near,1.);c*=.92+.12*hn(vF*.22+sd*50.);
  bool tidy=st>2.5&&st<3.5||st>4.5&&st<5.5||st>7.5;float age=(.35+.65*fract(sd*41.))*(tidy?.22:1.),streak=hn(vec2(u*2.3+sd*90.,v*.07))*hn(vec2(u*7.+sd*30.,v*.15));c*=1.-(.38*age*smoothstep(.28,.62,streak)*smoothstep(H-9.,H,v));c=mix(c,c*vec3(.80,.74,.66),age*.34*smoothstep(.42,.75,hn(vec2(u*.8+sd*70.,v*.13))));
  float damp=1.-smoothstep(.1,2.2,v+1.5*hn(vec2(u*.7,sd*30.))-.4);c*=mix(vec3(1.),vec3(.64,.60,.56),damp*.7);
  float lost=hn(vF*.45+sd*133.)*.7+hn(vF*2.6+sd*17.)*.3-(.80-.17*age*age-.10*damp)-(tidy?.4:0.),bare=0.;{vec4 pe=texture2D(tPeel,vF/3.+sd*5.);bare=smoothstep(.0,.10,lost)*pe.a;float rim=smoothstep(-.06,.10,lost);c=mix(c,c*mix(vec3(1.),pe.rgb*1.2,.6),rim*(1.-pe.a));c=mix(c,pe.rgb*vec3(.74,.70,.64),bare);}
  vec3 base=c;
  if(st>7.5)c*=1.12;
  if(st>9.5){ // a garden wall: render, or thin courses of stone, over a stone foot
    float wk=fract(sd*53.7),panel=step(4.6,mod(u,5.2)),foot=wk<.34?.42:wk<.60?9.:wk<.80?.30:.55,cl=bx(v,-1.,foot,wv)*step(v,H-.02);cl=max(cl,panel*step(.80,wk)*step(v,H-.02));float cy=floor(v/.115),cx=u/.46+hh(vec2(cy,sd*7.))*3.,q=hh(vec2(floor(cx),cy)+sd*31.),k=1.-smoothstep(.02,.07,fv);
    vec3 so=mix(vec3(.60,.52,.41),vec3(.72,.66,.56),q)*(.86+.3*hn(vF*9.));so=mix(so,so*vec3(1.02,.92,.80),step(.5,fract(sd*17.)));so*=1.-.5*k*max(1.-smoothstep(.0,.16,abs(fract(v/.115)-.5)<.40?1.:0.),1.-smoothstep(0.,.03,min(fract(cx),1.-fract(cx))));c=mix(c,so*(.9+.1*pl.r),cl);if(cl>.5)facN=vec3((q-.5)*.5*k,(fract(q*7.)-.5)*.4*k,1.);
    c*=1.-.25*bx(v,foot,foot+.05,wv)*(1.-cl);facEmit=c*vec3(1.,.62,.32)*uNight*(.05+.30*(.3+hn(vec2(vP.x+vP.z,vP.x-vP.z)*.06)));return;}
  if(st>7.5){facEmit=c*vec3(1.,.62,.32)*uNight*.05*exp(-v*.22);return;}
  if(st>5.5){if(L>1.01){ // a blind wall between two houses: rough render, the floors showing through, patches of block and old paint
    float fy=v/3.2,fl2=bx(fract(fy),0.,.09,wv/3.2),pt=smoothstep(.52,.60,hn(vF*.16+sd*70.)*.75+hn(vF*.9+sd*9.)*.25);c*=.90-.10*fl2;c=mix(c,vec3(.50,.45,.39)*(.85+.3*hn(vF*3.)),pt*.55*step(.35,fract(sd*31.)));vec2 bl=vec2(u*2.5+.5*step(.5,fract(v*2.5)),v*5.);float jt=max(1.-smoothstep(.03,.07,abs(fract(bl.x)-.5)),1.-smoothstep(.05,.12,abs(fract(bl.y)-.5)))*(1.-smoothstep(.1,.5,fv*5.));c*=1.-.22*jt*pt*step(.35,fract(sd*31.));
    float px=abs(u-L*(.2+.6*fract(sd*53.)));c=mix(c,vec3(.42,.43,.42),bx(px,-1.,.055,w)*.9);c*=1.-.25*bx(px,.055,.13,w);}return;}
  if(st<-.5){
    if(st<-4.5){c*=.80+.25*smoothstep(.2,.7,hn(vec2(u*1.6,v*.05)))-.12*bx(fract(v/4.),0.,.02,wv);return;}
    if(st<-3.5){ // the Twin Center: pale stone slabs, a tall bay of windows in groups of three floors, small triangles under the crown
      bool wide=abs(N.x)<.5;float a=wide?.23:.35,z=(u/L-a)/(1.-2.*a),fy=(v-9.)/3.75,n=wide?6.:3.,jl=max(1.-smoothstep(.0,.02,abs(fract(u/1.25)-.5)*1.25-.0),bx(fract(v/1.875),0.,.02,wv/1.875))*(1.-smoothstep(.05,.3,fu));c*=1.-.10*jl;
      float gp=fract(fy/3.),sp=wide?bx(gp,0.,.055,fv/11.)+bx(gp,.945,1.,fv/11.):0.;
      if(v<8.){float x4=(fract(u/4.5)-.5)*4.5,d=bx(x4,-1.7,1.7,w)*bx(v,-1.,6.6,wv);c=mix(c,vec3(.05,.07,.08)*(1.+.4*step(.5,fract(v/2.2))),d);facRough=mix(.8,.1,d);facEmit=vec3(1.,.8,.55)*uNight*d*.5;return;}
      if(z>0.&&z<1.&&v>9.&&v<H-9.){vec2 q=vec2(fract(z*n),fract(fy));float cwd=L*(1.-2.*a)/n,g=bx(q.x,.09,.91,fu/cwd)*bx(q.y,.13,.90,fv/3.75)*(1.-min(1.,sp)),m=g*(1.-.8*bx(abs(q.x-.5),-1.,.022,fu/cwd))*(1.-.8*bx(q.y,.62,.65,fv/3.75));vec2 id=vec2(floor(z*n),floor(fy));float r=hh(id+sd*31.),lod=smoothstep(.6,2.,max(fu,fv));vec3 gl=mix(vec3(.05,.085,.11),vec3(.12,.17,.20),r);if(r>.72)gl=mix(gl,vec3(.42,.42,.40),step(.35+.5*fract(r*9.),q.y));c=mix(c*(1.-.35*bx(q.y,.02,.13,.03)*(1.-min(1.,sp))),gl,m*mix(1.,.8,lod));facRough=mix(.8,.10,m*(1.-lod));facEmit=vec3(1.,.8,.55)*uNight*m*step(.62,r)*.5;}
      bool top=wide&&sd>.5;if(top&&v>H-7.&&v<H-2.2)c=mix(c,vec3(.13,.03,.16),1.);else if(v>H-6.5&&v<H-3.){float x3=(fract(u/2.9)-.5)*2.9;c=mix(c,vec3(.06,.07,.08),step(abs(x3),(v-H+5.6)*.62)*step(v,H-4.1)*step(1.2,u)*step(u,L-1.2));}return;}
    float bay=5.,X=(fract(u/bay)-.5)*bay,rr=hh(vec2(floor(u/bay),sd*41.));c*=.62-.22*smoothstep(1.,4.6,v)*step(v,5.4);
    if(v<5.4){float dr=bx(X,-.95,.95,w)*bx(v,-1.,3.1,wv),fr=bx(X,-1.12,1.12,w)*bx(v,-1.,3.3,wv);vec3 dc=rr<.5?vec3(.16,.09,.05):vec3(.05,.07,.09);dc*=1.-.5*bx(abs(X),-1.,.03,w);c=mix(c,vec3(.55,.52,.47),fr);c=mix(c,dc,dr);facRough=mix(.85,.25,dr*step(.5,rr));facEmit=vec3(1.,.72,.42)*uNight*(.10+.5*dr*step(.5,rr));}
    return;}
  if(st>3.5&&st<4.5){float cor=sin(u*14.)*(1.-smoothstep(.1,.5,fu));c*=.86+.12*cor;facN.x+=.5*cos(u*14.)*(1.-smoothstep(.1,.5,fu));float n=max(1.,floor(L/6.)),cw=L/n,x=fract(u/cw)*cw-cw*.5;float d=bx(x,-1.8,1.8,w)*bx(v,-1.,4.,wv)*step(.6,hh(vec2(floor(u/cw),sd*99.)));c=mix(c,vec3(.17,.23,.26)*(.85+.2*step(.5,fract(v*4.))),d);return;}
  bool villa=st>4.5&&st<5.5;float vk=fract(sd*37.3);
  bool medina=st<.5,deco=st>.5&&st<1.5,flats=st>1.5&&st<2.5,glass=st>2.5&&st<3.5;
  float bw=medina?3.9:deco?3.2:flats?3.4:glass?1.6:vk<.40?4.3:vk<.56?2.7:vk<.68?4.0:vk<.87?3.1:3.7,g=deco?4.4:flats?3.9:glass?4.5:3.2;
  float n=floor(L/bw);float top=floor((H-g)/3.2+.1);
  float fl=v<g?0.:1.+floor((v-g)/3.2),y=v<g?v:mod(v-g,3.2),fh=v<g?g:3.2;
  if(!villa){float cor=bx(v,H-.55,H-.2,wv);c*=1.+.05*cor;c*=1.-.40*bx(v,H-1.1,H-.55,wv);}
  else{c*=1.10;if(vk<.40&&fract(sd*71.)>.45||vk>.87){float ph=vk<.40?.95:step(.5,fract(sd*61.))*3.2,cl=bx(v,-1.,ph,wv),cy=floor(v/.17),cx=u/.5+hh(vec2(cy,sd*7.))*3.,q=hh(vec2(floor(cx),cy)+sd*31.),k=1.-smoothstep(.02,.09,fv);vec3 so=mix(vec3(.46,.41,.34),vec3(.68,.62,.53),q)*(.85+.3*hn(vF*8.));so*=1.-.45*k*max(step(.42,abs(fract(v/.17)-.5)),step(.47,abs(fract(cx)-.5)));c=mix(c,so,cl);} // a foot of rubble stone
    if(vk>=.56&&vk<.68)c*=1.-.35*bx(abs(fract(v/.16)-.5),.40,.6,wv/.16)*bx(v,2.62,3.14,wv);
    if(vk>=.40&&vk<.56){vec2 z=abs(fract(vec2(u,v-H+.52)/.18)-.5);float star=step(min(max(z.x,z.y),(z.x+z.y)*.72),.30),k=bx(v,H-.52,H-.16,wv),fa=1.-smoothstep(.04,.12,fv);vec3 gz=fract(sd*7.)<.6?vec3(.05,.30,.20):vec3(.06,.17,.40);c=mix(c,mix(mix(gz,vec3(.8),.45),mix(gz,vec3(.82,.80,.74),star),fa),k*step(5.,H));facRough=mix(facRough,.35,k);}
    base=c;}
  if(deco){float bandy=bx(y,0.,.16,wv)*step(.5,fl);c=mix(c,base*1.06,bandy*.8);c*=1.-.3*bx(y,2.98,3.2,wv)*step(.5,fl);}
  if(n<1.||fl>top)return;
  float cw=L/n,co=floor(u/cw),x=(fract(u/cw)-.5)*cw,r=hh(vec2(co+sd*311.,fl+sd*77.)),lod=smoothstep(.35,1.3,max(fu,fv*.8));
  vec3 wood=medina&&fract(sd*9.)<.7?mix(vec3(.20,.47,.47),vec3(.10,.30,.52),fract(sd*5.)):paintOf(fract(sd*13.7));vec3 night=mix(vec3(1.,.56,.24),vec3(1.,.78,.52),fract(r*7.));float lit=step(1.-uLate,fract(r*3.7+.13))*uNight;
  vec3 q=c,em=vec3(0.);float ro=pl.a,in0=0.;
  if(villa){int K=vk<.40?0:vk<.56?1:vk<.68?2:vk<.87?3:4;float r2=fract(r*13.7),r3=fract(r*29.1);bool dr=fl<.5&&abs(co-floor(n*fract(sd*5.3)))<.5;
    if(dr||r2<(K==4?.94:K==0?.86:.82)){float hw=K==0?min(cw*.36,1.4):K==1?.50:K==2?min(cw*.36,1.35):K==3?.62:cw*.43,s=K==1?.75:K==3?.90:K==4?.06:.95,t=K==4?2.75:2.32;bool arch=K==1||K==3&&fl<.5&&fract(sd*83.)>.5,eye=false;
      if(K==0){if(fl<.5&&r3<.30)s=.08;else if(r3>.86){hw=.24;s=.35;t=2.65;}}if(K==2&&fl>.5&&r3>.78){eye=true;hw=.44;s=1.22;t=2.10;}if(K==3&&fl<.5&&r3<.35){hw=1.05;s=.05;t=2.55;}if(dr){hw=K==4?.75:.60;s=0.;t=2.42;eye=false;}
      float ar=arch?t-hw+sqrt(max(0.,hw*hw-x*x)):t,d=eye?1.-smoothstep(hw,hw+w,length(vec2(x,y-1.66))):bx(x,-hw,hw,w)*bx(y,s-(dr?1.:0.),ar,wv),fr=eye?1.-smoothstep(hw+.12,hw+.12+w,length(vec2(x,y-1.66))):bx(x,-hw-.11,hw+.11,w)*bx(y,s-.11,ar+.11,wv);
      q=mix(q,base*1.07,fr*(K==4?0.:.9));if(!dr&&!eye)q*=1.-.38*bx(x,-hw-.05,hw+.05,w)*bx(y,s-.36,s-.11,wv);if(!dr)q=mix(q,q*vec3(.72,.66,.58),.7*age*2.*bx(abs(x),hw-.2,hw+.08,.06)*smoothstep(s-1.6,s-.1,y)*step(y,s-.1)*hn(vec2(u*9.,v*.6)));
      if(d>0.){vec4 b=vec4(-hw,s,hw,t),h=hole(vec2(x,y),b,.27);vec3 o;
        if(h.w>.5){o=base*(h.w<1.5?.76:h.w<2.5?.98:.48)*sunAt(h.xy,h.z,b);ro=.9;}
        else{vec2 p=h.xy;float leaf=abs(p.x),k=1.-smoothstep(.04,.12,fv);vec3 al=fract(sd*3.3)<.45?vec3(.70,.68,.62):fract(sd*3.3)<.7?vec3(.10,.11,.12):vec3(.24,.13,.07);
          float drop=K==1||K==4?t+1.:t-(t-s)*(fract(r*5.1)<.55?mix(.25,1.,fract(r*17.)):.10);
          if(dr){vec2 a=vec2(leaf/hw,fract(p.y/.8));o=vec3(.20,.10,.05)*(.8+.4*hn(vec2(p.x*30.,p.y*1.2)));if(K==4)o=mix(o,vec3(.05),.5);o*=.78+.3*bx(a.x,.16,.86,.03)*bx(a.y,.12,.90,.02);ro=.45;}
          else if(p.y>drop){float sl2=fract(p.y*17.);o=(fract(sd*9.1)<.5?vec3(.60,.57,.50):fract(sd*9.1)<.75?vec3(.34,.35,.35):vec3(.30,.18,.10))*(1.-k*.38*smoothstep(.65,1.,sl2))*(1.-.4*bx(p.y,drop,drop+.05,wv));facN=vec3(0.,k*.4*(sl2-.5),1.);ro=.55;}
          else{float m=hw>.9?hw*.5:0.,bar=max(bx(leaf,hw-.06,hw+.1,w),bx(p.y,s-.1,s+.06,wv));bar=max(bar,max(bx(p.y,t-.06,t+.1,wv),bx(abs(leaf-m),-1.,.026,w)));vec2 cq=p+rd.xy/rd.z*.10;float cu=step(.45,fract(r*29.)),edge=hw*mix(.25,1.05,fract(r*43.)),fold=.74+.26*sin(cq.x*34.+sin(cq.x*9.)*2.),cur=cu*smoothstep(hw-edge-.02,hw-edge+.02,abs(cq.x));vec3 room=vec3(.022,.024,.028)*(1.+2.*hn(cq*1.4+r*9.)),inn=mix(room,vec3(.50,.48,.44)*fold*.6,cur);
            o=mix(inn,al,bar);em=night*lit*(1.-bar)*mix(.55,.32*fold,cur);ro=mix(.04,.5,bar);in0=1.-bar;facN=vec3((hh(vec2(co*3.1,fl))-.5)*.03,0.,1.);}
          if(!dr&&(K==1||fl<.5&&fract(sd*23.)>.4&&K!=4)){float gr=max(1.-smoothstep(.008,.016+w*.5,abs(mod(p.x+.07,.14)-.07)),1.-smoothstep(.008,.016+wv*.5,abs(mod(p.y,.42)-.21)));gr=max(gr,1.-smoothstep(.0,.014+w*.5,abs(length(vec2(mod(p.x+.14,.28)-.14,mod(p.y,.42)-.21))-.09)));vec3 gc=K==1?vec3(.03,.04,.045):vec3(.62,.61,.57);o=mix(o,gc,gr*.95);em*=1.-gr;ro=mix(ro,.5,gr);}
          o*=sunAt(p,.27,b);}
        q=mix(q,o,d);}
      if(K==3&&!dr&&hw<.7&&fract(sd*17.)>.35){float sh=bx(abs(x),hw+.03,hw+.48,w)*bx(y,s,t,wv),k=1.-smoothstep(.04,.12,fv),ss=fract(y*15.);vec3 wd=fract(sd*27.)<.5?vec3(.20,.10,.05):fract(sd*27.)<.75?vec3(.05,.17,.12):vec3(.10,.22,.34);q=mix(q,wd*(.95+.3*hn(vec2(u*4.,v)))*(1.-k*.5*smoothstep(.6,1.,ss)),sh);if(sh>.5){facN=vec3(0.,k*.6*(ss-.5),1.);ro=.6;}}}
  }else
  if(glass){float kd=fract(sd*23.),mu=bx(abs(x),cw*.5-.06,cw,w),sp=bx(y,0.,.75,wv);vec3 gl=mix(vec3(.02,.04,.055),vec3(.05,.08,.10),r),fa=base*.6;
    if(kd>.36){vec3 wh=mix(vec3(.80,.785,.75),vec3(.62,.50,.38),step(.90,kd))*pl.rgb/.80;float X=abs(x);
      if(kd<.58){sp=bx(y,0.,1.25,wv);mu*=.9;fa=wh*(1.-.4*bx(y,1.25,1.33,wv));} // white bands and long windows
      else if(kd<.80){float col=mod(co,2.)<.5?bx(x,-cw,-cw*.5+.34,w):bx(x,cw*.5-.34,cw,w);mu=max(col,mu*.8);sp=bx(y,0.,.62,wv);fa=wh*mix(1.,.82,step(.5,1.-col));gl*=1.-.55*bx(y,2.75,3.2,wv);} // a deep white grid
      else{float fin=bx(abs(fract(u/.8)-.5)*.8,-1.,.09,w);mu=max(fin,mu);sp=bx(y,0.,.4,wv);fa=wh*mix(.75,1.,fin);}} // upright blades
    q=mix(gl,fa,max(mu,sp));ro=mix(.05,.6,max(mu,sp));in0=1.-max(mu,sp);em=night*lit*in0*.45;}
  else if(fl<.5){
    bool shop=(medina?fract(sd*7.)>.5&&L>4.5:(deco||flats)&&fract(sd*7.)>.35&&L>6.),walk=shop&&deco&&H>13.5;
    bool counter=business>=0. && co==floor(n*.5);
    if(counter){shop=true;walk=false;}
    if(walk){ // a covered walk, three metres deep, with the shops at the back of it
      vec4 b=vec4(-cw*.5+.36,0.,cw*.5-.36,g-.75);float op=bx(x,b.x,b.z,w)*step(y,b.w-.35*smoothstep(b.z-.5,b.z,abs(x)));float kd=trade(co,sd),va=floor(fract(r*37.)*4.);
      if(op>0.){vec3 V3=rd;float depth=2.7+.85*fract(sd*7.9),tb=depth/V3.z;vec2 e=vec2(x,y)+V3.xy*tb;float ty=V3.y>0.?(b.w-y)/max(V3.y,1e-4):-y/min(V3.y,-1e-4);vec3 o;float dz;
        if(ty<tb){dz=ty*V3.z;vec2 f=vec2(x+V3.x*ty+co*cw,dz);o=V3.y>0.?vec3(.66,.64,.60)*(1.-.4*bx(abs(f.x-co*cw),cw*.5-.2,cw,.02)):mix(vec3(.46,.43,.38),vec3(.24,.17,.14),mod(floor(f.x/.4)+floor(f.y/.4),2.)*(1.-smoothstep(.05,.3,fu)));}
        else{dz=depth;float k=floor(e.x/cw+.5),ex=e.x-k*cw,r2=hh(vec2(co+k+sd*311.,sd*77.));kd=trade(co+k,sd);va=floor(fract(r2*37.)*4.);vec4 cell=vec4(mod(kd,4.)*.25,kd<4.?.5:0.,.25,.5);float in1=bx(ex,-cw*.5+.22,cw*.5-.22,w);
          if(e.y<2.6){bool sh=r2>uOpen+.06;o=sh?vec3(.40,.41,.41)*(1.-.35*step(.75,fract(e.y*11.))):pic(tShop,vec2(ex/cw+.5,e.y/2.6),cell,vec2(1./cw,1./2.6))*interior(r2)*1.05;float fr=max(1.-in1,max(bx(abs(ex),-1.,.03,w),bx(e.y,2.5,2.6,wv)));o=mix(o,vec3(.10,.10,.10),fr);em=o*(1.-fr)*shopLight(r2)*(sh?0.:.16+uNight*1.65);}
          else{o=e.y<3.25?pic(tSign,vec2((cw*.5-.22-ex)/(cw-.44),(e.y-2.62)/.63),vec4(va*.25,1.-(kd+1.)*.0625,.25,.0625),vec2(1./cw,1.6))*.85:base*.55;if(e.y<3.25)em=o*uNight*(r2>uOpen+.06?.04:.76);}}
        float sun=sunAt(vec2(x,y)+V3.xy*(dz/V3.z),dz,vec4(b.x-1e-3,0.,b.z,b.w));o*=(.34+.66*exp(-dz*.9))*mix(1.,sun,.85);em+=o*vec3(1.,.72,.42)*uNight*.5;q=mix(q,o,op);ro=.7;}
      float post=1.-op;q=mix(q,mix(q,base*.9,.4),post);q*=1.-.35*post*bx(fract(v/.55),0.,.05,wv*2.)*step(v,b.w)*(1.-lod);q=mix(q,vec3(.10,.10,.11),post*step(.62,fract(sd*29.))*step(v,b.w)*.85);
    }else
    if(shop){vec4 b=vec4(-cw*.5+.26,0.,cw*.5-.26,g-1.25);float op=bx(x,b.x,b.z,w)*step(y,b.w),sg=bx(x,b.x,b.z,w)*bx(y,g-1.12,g-.42,wv);bool shut=r>uOpen;float kd=trade(co,sd),va=floor(fract(r*37.)*4.);
      float row=kd;
      if(counter){
        float kind=min(5.,floor(business*.25));
        kd=kind<.5?0.:kind<1.5?1.:kind<2.5?3.:kind<3.5?5.:kind<4.5?7.:4.;
        row=8.+floor(business*.25);
        va=mod(business,4.);
        shut=uTrading[int(kind)]<.5;
      }
      if(op>.0){vec3 o;
        if(shut){vec4 h=hole(vec2(x,y),b,.16);float rib=y*11.,k=1.-smoothstep(.15,.6,fv*11.);vec3 sh=mix(paintOf(fract(r*15.3)),vec3(.40,.41,.41),.55)*(.85+.3*hn(vec2(u*.9,v*.9)));sh*=1.-k*.35*smoothstep(.75,1.,fract(rib));sh=mix(sh,sh*vec3(.62,.45,.32),smoothstep(.55,.8,hn(vec2(u*3.,v*.8)+sd*20.))*.8);
          o=h.w<.5?sh*sunAt(h.xy,.16,b):base*.62;if(h.w<.5)facN=vec3(0.,k*.7*cos(rib*6.283),1.);ro=.5;}
        else{float setback=2.4+1.6*fract(r*19.);vec4 h=hole(vec2(x,y),b,setback);vec4 cell=vec4(mod(kd,4.)*.25,kd<4.?.5:0.,.25,.5);float W=b.z-b.x;vec2 sc=vec2(1./W,1./b.w);
          if(h.w<.5)o=pic(tShop,vec2((h.x-b.x)/W,h.y/b.w),cell,sc);
          else if(h.w<1.5)o=pic(tShop,vec2(fract(h.z/setback*1.15+.1),h.y/b.w),cell,sc)*.62;
          else if(h.w<2.5){vec2 f=floor(vec2(h.x,h.z)/.33);o=mix(vec3(.42,.38,.32),vec3(.20,.17,.15),mod(f.x+f.y,2.)*(1.-smoothstep(.05,.3,fu)));}
          else o=vec3(.62,.60,.55);
          float day=exp(-h.z*.62)*(.35+.65*smoothstep(b.w,0.,h.y)),lamp=.16+.30*exp(-abs(h.z-1.7)*.7);
          // a counter with goods, half across the opening
          vec4 cb=vec4(x+rd.x*.55/rd.z,y+rd.y*.55/rd.z,0.,0.);float side=fract(r*91.)>.5?1.:-1.;if(kd!=3.&&h.z>.55&&cb.y<.95&&cb.y>0.&&cb.x*side>-.1*cw&&abs(cb.x)<b.z){vec3 k=cb.y>.62?pic(tShop,vec2(fract(cb.x*.9+r),.18+(cb.y-.62)*.5),kd==0.?vec4(.25,.5,.25,.5):cell,sc):paintOf(fract(r*23.))*.9*(.8+.2*step(.04,fract(cb.x*2.)));o=k;h.z=.55;day=.62;lamp=.2;}
          o*=interior(r)*(day*sunAt(vec2(x,y),min(h.z,.6),b)*1.15+lamp*.55);em=o*shopLight(r)*(.10+uNight*2.25)*(.35+lamp*2.);
          if(kd==2.||kd==5.||kd==3.){float fr=max(bx(abs(abs(x)-b.z*.36),-1.,.03,w),max(bx(abs(x),b.z-.07,b.z,w),bx(y,b.w-.45,b.w-.38,wv)));o=mix(o*.82,vec3(.30,.31,.32),fr);em*=1.-fr;ro=mix(.05,.35,fr);in0=1.-fr;}else ro=.85;}
        q=mix(q,o,op);}
      // A low tiled plinth and a contrasting painted surround on small shopfronts.
      if(medina||fract(sd*19.)<.48){
        float trim=(1.-op)*bx(y,.06,g-1.23,wv);
        vec3 tile=dado(vec2(u,y),sd,max(fu,fv));
        q=mix(q,mix(tile,paintOf(fract(sd*8.)),smoothstep(.88,.9,y)),trim*.88);
        q=mix(q,vec3(.74,.58,.29),trim*bx(y,.86,.89,wv));
      }
      if(sg>0.){vec2 s=vec2((b.z-x)/(b.z-b.x),(y-g+1.12)/.70);vec3 sc=pic(tSign,s,vec4(va*.25,1.-(row+1.)*.0625,.25,.0625),vec2(1./(b.z-b.x),1.4));float rim=max(bx(abs(x),b.z-.045,b.z,w),bx(abs(y-g+.77),.307,.35,wv));
        sc=mix(sc,vec3(.84,.71,.46),rim*.78);
        q=mix(q,sc*.85,sg);if(sg>.5){facN=vec3(0.,0.,1.);ro=.4;}em+=sc*sg*uNight*(shut?.05:.75);}
      q*=1.-.5*bx(x,b.x,b.z,w)*bx(y,g-1.25-.1,g-1.12,wv);q*=1.-.35*bx(x,b.x,b.z,w)*bx(y,g-.42,g-.2,wv);}
    else{bool dr=mod(co,3.)<.5;float hw=dr?.62:.48,s=dr?0.:1.1,t=dr?2.45:2.35;vec4 b=vec4(-hw,s,hw,t);
      float ar=medina&&dr?t-hw+sqrt(max(0.,hw*hw-x*x)):t;float d=bx(x,-hw,hw,w)*bx(y,s-(dr?1.:0.),ar,wv),fr=bx(x,-hw-.16,hw+.16,w)*bx(y,s-.1,ar+.18,wv);
      q=mix(q,base*1.08,fr*.85);if(d>0.){vec4 h=hole(vec2(x,y),b,dr?.22:.16);vec3 o;if(h.w>.5)o=base*(h.w<1.5?.72:h.w<2.5?.95:.45);else{vec2 p=h.xy;if(dr){vec2 k=vec2(abs(p.x)/hw,fract(p.y/.8));float pn2=bx(k.x,.18,.86,.03)*bx(k.y,.12,.90,.02),stud=1.-smoothstep(.013,.019,length(vec2(fract(p.x/.155)-.5,fract(p.y/.2)-.5)*vec2(.155,.2)));o=wood*(medina?1.2:1.)*(.75+.35*hn(vec2(p.x*30.,p.y*1.2)));o*=medina?.9:.78+.3*pn2;if(medina)o=mix(o,vec3(.10,.09,.08),stud);o*=smoothstep(0.,.03,abs(p.x)*.9+.004);ro=.5;}
          else{float gr=(1.-smoothstep(.007,.012,abs(mod(p.x+.09,.18)-.09)))+(1.-smoothstep(.007,.012,abs(mod(p.y,.4)-.2)));o=mix(vec3(.02,.025,.03),vec3(.03),min(gr,1.));em=night*lit*.4*(1.-min(gr,1.));ro=mix(.08,.6,min(gr,1.));}
          o*=sunAt(p,dr?.22:.16,b);}q=mix(q,o,d);}
      if(medina){float dado=bx(v,-1.,1.15,wv)*step(.5,fract(sd*5.));q=mix(q,q*vec3(.50,.68,.88),dado*(1.-d));}}
  }else{
    if(deco&&fl==top&&H>13.5&&fract(sd*19.)>.45){ // a gallery of small arches under the roof, behind a balustrade
      float hw=cw*.25-.13,X=(fract(u/cw*2.)-.5)*cw*.5,t=2.35-hw+sqrt(max(0.,hw*hw-X*X));float op=bx(X,-hw,hw,w)*bx(y,.95,t,wv),bl=bx(y,.12,.92,wv)*smoothstep(100.,130.,far),ba=1.-smoothstep(.03,.06,abs(fract(u*5.5)-.5)/5.5-.035*(.6+.4*sin(y*9.)));
      vec3 back=base*.50*(1.-.3*smoothstep(1.2,2.4,y));float dr=bx(X+rd.x/rd.z*1.2,-.45,.45,w)*step(y+rd.y/rd.z*1.2,2.2);back=mix(back,mix(wood*.6,vec3(.03),.5),dr);q=mix(q,back,op);q=mix(q,mix(back*.8,base*.98,ba),bl);q=mix(q,base*1.05,max(bx(y,.88,1.,wv),bx(y,.04,.14,wv)));q*=1.-.3*bx(abs(X),hw,hw+.05,w)*bx(y,1.,2.1,wv);em=night*op*lit*.25;ro=.85;
    }else{
    bool bal=(deco||flats)&&abs(mod(co+floor(sd*3.),3.)-1.)<.5;
    float hw=medina?.42:deco?.62:flats?.7:.6;if(deco&&fract(sd*11.)>.6)hw=cw*.36;if(bal)hw=max(hw,.8);
    float s=bal?.08:medina?1.15:.95,t=2.45;bool blank=medina&&r<.45;
    if(!blank){vec4 b=vec4(-hw,s,hw,t);float d=bx(x,-hw,hw,w)*bx(y,s,t,wv),fr=bx(x,-hw-.13,hw+.13,w)*bx(y,s-.13,t+.13,wv);
      q=mix(q,base*1.08,fr*.9);if(fr>.5&&d<.5){facN.x+=(x>0.?1.:-1.)*.4*bx(abs(x),hw+.07,hw+.2,.02);facN.y+=.5*bx(y,t+.07,t+.2,.02);}q*=1.-.45*bx(x,-hw-.05,hw+.05,w)*bx(y,s-.40,s-.13,wv)*(bal?0.:1.);
      q=mix(q,q*vec3(.66,.60,.54),(bal?0.:.8*age)*bx(abs(x),hw-.25,hw+.06,.06)*smoothstep(s-2.2,s-.1,y)*step(y,s-.1)*hn(vec2(u*9.,v*.6)));
      float cover=step(.60,fract(r*5.1)),drop=t-(t-s)*mix(.25,1.,fract(r*17.));
      if(d>0.){vec4 h=hole(vec2(x,y),b,.24);vec3 o;
        if(h.w>.5){o=base*(h.w<1.5?.74:h.w<2.5?.98:.45)*sunAt(h.xy,h.z,b);ro=.9;}
        else{vec2 p=h.xy;float leaf=abs(p.x),k=1.-smoothstep(.04,.12,fv);
          if(cover>.5&&p.y>drop){float sl2=fract(p.y*13.);o=mix(wood,vec3(.56,.54,.48),step(.45,fract(sd*3.3)))*(.80+.2*hn(p*3.+r*40.))*(1.-k*.45*smoothstep(.65,1.,sl2));facN=vec3(0.,k*.5*(sl2-.5),1.);ro=.6;}
          else{float bar=max(max(bx(leaf,-.045,.045,w),bx(leaf,hw-.07,hw+.1,w)),max(bx(p.y,s-.1,s+.09,wv),bx(p.y,t-.08,t+.1,wv)));if(bal)bar=max(bar,bx(leaf,hw*.5-.012,hw*.5+.012,w));bar=max(bar,bx(p.y,s+(t-s)*.66-.016,s+(t-s)*.66+.016,wv));
            // behind the glass: curtains, then the dark of the room
            vec2 cq=p+rd.xy/rd.z*.10;float cu=step(.35,fract(r*29.)),edge=hw*mix(.25,1.05,fract(r*43.));float fold=.72+.28*sin(cq.x*38.+sin(cq.x*9.)*2.);vec3 room=vec3(.022,.024,.028)*(1.+2.*hn(cq*1.4+r*9.));float cur=cu*smoothstep(hw-edge-.02,hw-edge+.02,abs(cq.x));vec3 inn=mix(room,mix(vec3(.46,.44,.40),wood*1.6+.12,step(.8,fract(r*71.)))*fold*.55,cur);
            vec3 frame=mix(vec3(.62,.60,.56),wood,step(.5,fract(sd*3.3)));o=mix(inn,frame,bar);em=night*lit*(1.-bar)*mix(.55,.30*fold,cur)*(.65+.5*smoothstep(s,t,p.y));ro=mix(.04,.55,bar);in0=1.-bar;facN=vec3((hh(vec2(co*3.1,fl))-.5)*.05,(hh(vec2(fl,co))-.5)*.04,1.);}
          o*=sunAt(p,.24,b);}
        q=mix(q,o,d);}
      if(!bal&&!deco&&fract(sd*17.)>.45){float sh=bx(abs(x),hw+.03,hw+.46,w)*bx(y,s,t,wv),k=1.-smoothstep(.04,.12,fv),ss=fract(y*15.);q=mix(q,wood*(.95+.3*hn(vec2(u*4.,v)))*(1.-k*.5*smoothstep(.6,1.,ss)),sh);if(sh>.5){facN=vec3(0.,k*.6*(ss-.5),1.);ro=.6;}q*=1.-.35*(bx(abs(x),hw+.46,hw+.54,w)*bx(y,s-.1,t,wv));}
      if(bal)q*=1.-.35*bx(x,-cw*.5+.12,cw*.5-.12,w)*bx(y,2.6,3.2,wv);}
    }
  }
  // the street lamps reach the lower floors
  em+=q*vec3(1.,.62,.32)*uNight*(.03+.34*exp(-v*.22)*(.35+.9*hn(vec2(vP.x+vP.z,vP.x-vP.z)*.06)));
  facN=mix(facN,vec3(0.,0.,1.),lod);c=mix(q,mix(base*.72,q,.45),lod);facEmit=em*mix(1.,.7,lod);facRough=mix(ro,mix(.8,.3,in0*.5),lod);
}`;

export async function buildBuildings(scene, city, sky, told = () => 0) {
  const streets = new ShoppingStreets(), trading = new Float32Array(trades.length);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.1 }), shop = picture('shops.webp', true), more = { uTrading:{value:trading}, uNight: sky.night, uDay: { value: 1 }, uOpen: { value: .74 }, uLate: { value: .42 }, uSun: { value: sky.sunDir }, tPlaster: { value: picture('plaster_c.webp', true) }, tPeel: { value: picture('peel_c.webp', true) }, tPn: { value: picture('plaster_n.webp') }, tShop: { value: shop }, tSign: { value: signs() } }; shop.anisotropy = 4;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, more);
    s.vertexShader = 'attribute vec2 aF;attribute vec4 aI;varying vec2 vF;flat varying vec4 vI;varying vec3 vP,vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF*.01;vI=aI*vec4(.01,.00390625,1.,.01);\n#ifdef USE_BATCHING\nvP=(modelMatrix*batchingMatrix*vec4(position,1.)).xyz;\n#else\nvP=(modelMatrix*vec4(position,1.)).xyz;\n#endif\nvWn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfacade(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(facRough,.04,1.);')
      .replace('#include <normal_fragment_maps>', '{vec3 N=normalize(vWn),T=abs(N.y)>.5?vec3(1.,0.,0.):vec3(-N.z,0.,N.x),B=abs(N.y)>.5?vec3(0.,0.,-1.):vec3(0.,1.,0.);normal=normalize((viewMatrix*vec4(T*facN.x+B*facN.y+N*facN.z,0.)).xyz);}')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=facEmit*1.6;');
  };
  const tiles = new Map(), T = 190, col = new THREE.Color(), bal = [], awn = [], units = [], dishes = [], tanks = [], cafes = [], blind = [], stone = {}; let rnd = seeded(7), fine = null; /* the mouldings being made, or null while the walls go up */ const set = (k, q) => { if (!fine === (k === 'gable')) (stone[k] ||= []).push(q); }; // gables show from afar and are made at once
  /** The colour the shader gives to a wall of colour c, for the stonework on it. */
  const tone = c => { const l = (c.r + c.g + c.b) / 3; return new THREE.Color((c.r * .62 + l * 1.015 * .38) * 1.0, (c.g * .62 + l * .38) * 1.0, (c.b * .62 + l * .97 * .38) * 1.0); };
  const awnCols = ['#9a3a2e', '#3d5f86', '#3f6b4f', '#b98f45', '#cfc6b2', '#6f3038', '#7a6a4e'].map(c => new THREE.Color(c));
  const lows = new Map(), lowAt = (x, z) => { const i = Math.floor(x / T), j = Math.floor(z / T), k = i + ',' + j; let t = lows.get(k); if (!t) lows.set(k, t = blank((i + .5) * T, (j + .5) * T)); return t; }; // the garden walls, squares of their own: nobody sees them from a kilometre away
  const tileAt = (x, z) => { const i = Math.floor(x / T), j = Math.floor(z / T), k = i + ',' + j; let t = tiles.get(k); if (!t) { tiles.set(k, t = blank((i + .5) * T, (j + .5) * T)); t.homes = []; } return t; }, blank = (x, z) => new Store([['aF', 2], ['aI', 4]], x, z, 512);
  const put = (t, x, y, z, nx, ny, nz, c, fu, fv, H, seed, st, L) => { const n = t.vert(x, y, z, nx, ny, nz, c), F = t.more[0].a, I = t.more[1].a; F[n * 2] = Math.min(32767, fu * 100 + .5); F[n * 2 + 1] = fv * 100 + .5; I[n * 4] = H * 100 + .5; I[n * 4 + 1] = seed * 256 + .5; I[n * 4 + 2] = Math.round(st); I[n * 4 + 3] = Math.min(32767, L * 100 + .5); };
  /** A flat piece of moulding or balcony: twelve numbers for its corners, three for where it faces. */
  const flat4 = (t, p, n, y, seed, c) => { if (!fine) return; t = fine; t.room(4, 6); const o = Math.floor((p[0] + p[2]) / 4) * 4; for (let k = 0; k < 12; k += 3) put(t, p[k], p[k + 1], p[k + 2], n[0], n[1], n[2], c, p[k] + p[k + 2] - o, 3 + p[k + 1] * .2, y + 9, seed, 6, 1); t.quad(); };
  const wall = (t, x1, z1, x2, z2, y0, y1, H, seed, st, c, u = 0, L = 0) => {
    if (fine) return; const l = Math.hypot(x2 - x1, z2 - z1); if (l < .05) return; const nx = (z2 - z1) / l, nz = -(x2 - x1) / l; t.room(4, 6);
    put(t, x1, y0, z1, nx, 0, nz, c, u, y0, H, seed, st, L || l); put(t, x2, y0, z2, nx, 0, nz, c, u + l, y0, H, seed, st, L || l); put(t, x2, y1, z2, nx, 0, nz, c, u + l, y1, H, seed, st, L || l); put(t, x1, y1, z1, nx, 0, nz, c, u, y1, H, seed, st, L || l); t.quad();
  };
  const roof = (t, rings, y, c, seed) => { if (fine) return;
    const v = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }), b = t.n; if (THREE.ShapeUtils.isClockWise(v[0])) v[0].reverse(); for (const h of v.slice(1)) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    let n = 0; for (const r of v) n += r.length; t.room(n, n * 3 + 6 * v.length); for (const r of v) for (const q of r) put(t, q.x, y, q.y, 0, 1, 0, c, q.x - t.ox, q.y - t.oz, y, seed, 7, 1);
    for (const f of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) t.tri(b + f[0], b + f[2], b + f[1]);
  };
  /** A moulding along the wall: underside, face and top. */
  const ledge = (t, x1, z1, x2, z2, ox, oz, y, h, d, seed, c) => { if (!fine) return; const ax = x1 + ox * d, az = z1 + oz * d, bx = x2 + ox * d, bz = z2 + oz * d; const quad = (p, n) => flat4(t, p, n, y, seed, c); quad([x1, y - h * .6, z1, x2, y - h * .6, z2, bx, y, bz, ax, y, az], [ox * .5, -.87, oz * .5]); quad([ax, y, az, bx, y, bz, bx, y + h, bz, ax, y + h, az], [ox, 0, oz]); quad([ax, y + h, az, bx, y + h, bz, x2, y + h + .02, z2, x1, y + h + .02, z1], [0, 1, 0]); };
  /** A balcony along the whole front, or round a corner: P = points of its outer edge, Q = where it meets the wall. */
  const deck = (t, P, Q, y, h, seed, c) => { if (!fine) return; const quad = (p, n) => flat4(t, p, n, y, seed, c);
    for (let i = 1; i < P.length; i++) { const [a, d] = P[i - 1], [e, f] = P[i], [A, D] = Q[i - 1], [E, F] = Q[i], l = Math.hypot(e - a, f - d) || 1, n = [(f - d) / l, 0, -(e - a) / l]; quad([a, y, d, e, y, f, e, y + h, f, a, y + h, d], n); quad([A, y, D, E, y, F, e, y, f, a, y, d], [0, -1, 0]); quad([a, y + h - .02, d, e, y + h - .02, f, E + (e - E) * .86, y + h - .02, F + (f - F) * .86, A + (a - A) * .86, y + h - .02, D + (d - D) * .86], [0, 1, 0]); quad([A, y + .14, D, a, y + .14, d, e, y + .14, f, E, y + .14, F], [0, 1, 0]); }
    for (const [p, q, s] of [[P[0], Q[0], 1], [P.at(-1), Q.at(-1), -1]]) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, w = [-(p[1] - q[1]) / l * s, 0, (p[0] - q[0]) / l * s]; quad(s > 0 ? [q[0], y, q[1], p[0], y, p[1], p[0], y + h, p[1], q[0], y + h, q[1]] : [p[0], y, p[1], q[0], y, q[1], q[0], y + h, q[1], p[0], y + h, p[1]], w); } };
  const area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
  const house = b => { const r0 = b.rings[0], t = fine || tileAt((r0[0] + r0[r0.length >> 2 << 1]) / 2, (r0[1] + r0[(r0.length >> 2 << 1) + 1]) / 2), pal = PAL[b.style]; if (!fine && (b.style === 1 || b.style === 2 || b.style === 5)) t.homes.push(b); if (b.style === 5) { villa(b, t, TOOLS, !!fine); return; } col.set(b.color || pal[Math.floor(b.seed * 97) % pal.length]); const H = b.h, par = b.style === 4 ? .2 : .9;
    b.rings.forEach((r, ri) => {
      const ccw = area(r) > 0; // walls always face away from the building
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        let [x1, z1, x2, z2] = [r[j], r[j + 1], r[i], r[i + 1]]; if (ccw === (ri > 0)) [x1, z1, x2, z2] = [x2, z2, x1, z1];
        const len = Math.hypot(x2 - x1, z2 - z1); if (len < .05) continue;
        const R = !ri && b.round, k0 = R ? i / 2 - R.i - 1 : -1; if (R && k0 >= 0 && k0 < R.n) { // one step of a rounded corner
          const flip = ccw === (ri > 0), k = flip ? R.n - 1 - k0 : k0; wall(t, x1, z1, x2, z2, 0, H + par, H + .5, b.seed, b.style, col, k * R.len / R.n, R.len);
          if (k === 0) { const g = GROUND[b.style], top = Math.floor((H + .5 - g) / 3.2 + .1), full = (b.seed * 43) % 1 < .62; let pts = []; for (let q = 0; q <= R.n; q++) pts.push([r[(R.i + q) * 2], r[(R.i + q) * 2 + 1]]); if (flip) pts.reverse(); const out = d => pts.map(([x, z]) => [R.x + (x - R.x) * (1 + d / R.r), R.z + (z - R.z) * (1 + d / R.r)]); const tc = tone(col), along = (o, y, k) => { for (let q = 1; q < o.length; q++) { const [a, d] = o[q - 1], [e, h] = o[q], l = Math.hypot(e - a, h - d) || 1; set(k, { x: (a + e) / 2, z: (d + h) / 2, y, yaw: Math.atan2(h - d, e - a), s: l / 2, sy: 1, sz: 1, color: tc }); } };
            if (b.style === 1) { along(pts, H - .36, 'cornice'); along(pts, g - .46, 'frieze'); if (full) for (let f = 1; f <= top; f++) along(out(1.05), g + (f - 1) * 3.2 + .1, 'rail'); if (H > 13 && (b.seed * 57) % 1 < .45) { const m = pts[pts.length >> 1], a = Math.atan2(m[0] - R.x, -(m[1] - R.z)); set('gable', { x: m[0] - Math.sin(a) * .3, z: m[1] + Math.cos(a) * .3, y: H + .3, yaw: a, s: Math.max(.6, Math.min(1.15, R.len / 6)), color: tc }); } }
            for (let f = 1; f <= top; f++) full ? deck(t, out(1.05), pts, g + (f - 1) * 3.2 - .08, b.style === 1 ? .18 : 1.02, b.seed, col) : deck(t, out(.16), pts, g + (f - 1) * 3.2 - .1, .24, b.seed, col); deck(t, out(.42), pts, H - .05, .32, b.seed, col); }
          continue; }
        let low = 0; // how high the neighbour stands against this wall along its whole length
        if (b.style >= 0 && b.style < 4 && !ri) { low = 99; const k = Math.max(2, Math.ceil(len / 2)), a = (z2 - z1) / len * .9, c = -(x2 - x1) / len * .9; for (let i = 0; i < k && low > 0; i++) { const f = (i + .5) / k; low = Math.min(low, city.roof(x1 + (x2 - x1) * f + a, z1 + (z2 - z1) * f + c)); } if (low >= H + par) continue; }
        if (low > 2.5) { wall(t, x1, z1, x2, z2, low, H + par, H + .5, b.seed, 6, col); if (!fine && H - low > 6 && len > 7) blind.push({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, dx: (x2 - x1) / len, dz: (z2 - z1) / len, len, low, H }); continue; } // a party wall: blind
        const n = b.style >= 0 && b.style < 4 && b.style !== 3 ? bays(b.style, len) : 0;
        const counter = !fine && !ri && n ? streets.add(city,b,x1,z1,x2,z2,len,n) : null;
        wall(t, x1, z1, x2, z2, 0, H + par, H + .5, b.seed, b.style+(counter ? 16*(counter.index+1) : 0), col);
        if (n < 1 || ri) continue;
        if (counter) {
          const color = names[counter.index][counter.index%4===2 ? 3 : 2];
          awn.push({x:counter.x,z:counter.z,y:GROUND[b.style]-1.13,yaw:counter.yaw,
            s:counter.width-.36,sy:b.style===0?.68:1,sz:.82,color:new THREE.Color(color)});
        }
        if (H > 7 && (b.style === 1 || b.style === 2) && len > 2) { const ux = (x2 - x1) / len, uz = (z2 - z1) / len, ox = uz, oz = -ux; ledge(t, x1, z1, x2, z2, ox, oz, H + .05, .30, b.style === 1 ? .32 : .42, b.seed, col); if (b.style === 1) { const k = Math.max(1, Math.round(len / 2)), tc = tone(col), yaw = Math.atan2(ox, -oz); for (let i = 0; i < k; i++) { const f = (i + .5) / k, q = { x: x1 + (x2 - x1) * f, z: z1 + (z2 - z1) * f, yaw, s: len / k / 2, sy: 1, sz: 1, color: tc }; set('cornice', { ...q, y: H - .36 }); set('frieze', { ...q, y: GROUND[1] - .46 }); } ledge(t, x1, z1, x2, z2, ox, oz, GROUND[1] - .16, .18, .12, b.seed, col); if (H > 14) ledge(t, x1, z1, x2, z2, ox, oz, H - 3.3, .14, .16, b.seed, col); } }
        const cw = len / n, dx = (x2 - x1) / len, dz = (z2 - z1) / len, nx = dz, nz = -dx, yaw = Math.atan2(nx, -nz);
        if (b.style === 1 || b.style === 2) {
          const g = GROUND[b.style], top = Math.floor((H + .5 - g) / 3.2 + .1), solid = (b.seed * 23) % 1 >= .5, long = H > 13 && len > 9 && (b.seed * 71) % 1 > .52, on = f => long && (f === 2 || f === top - 1 && top > 4 || (b.seed * 31) % 1 > .7 && f > 1 && f < top);
          const sd = Math.floor(b.seed * 256 + .5) / 256, fr = k => (sd * k) % 1, tc = tone(col), arcs = b.style === 1 && H > 13.5 && fr(19) > .45, walk = b.style === 1 && H > 13.5 && fr(7) > .35 && len > 6, half = fr(11) > .6 ? cw * .36 : .62, posts = fr(31) > .55, arms = !posts && fr(5) > .5, open = half < .8 && !arms && fr(17) > .3, wood = WOOD[Math.min(4, fr(13.7) * 5 | 0)];
          if (b.style === 1) for (let c = 0; c <= n; c++) { const x = x1 + dx * c * cw, z = z1 + dz * c * cw; if (city.roof(x + nx * 1.6, z + nz * 1.6)) continue; const p = { x, z, yaw, s: 1, color: tc }; if (walk) set('pier', { ...p, y: 0 }); if (c === 0 || c === n) continue; const last = arcs ? top - 1 : top; if (posts && last > 1) { for (let f = 1; f <= last; f++) if (!on(f)) set('pilaster', { ...p, y: g + (f - 1) * 3.2 }); if (!on(last)) set('capital', { ...p, y: g + last * 3.2 - .62 }); } else if (arms && top > 2 && !on(2)) set('shield', { ...p, y: g + 3.2 }); }
          if (long) for (let f = 2; f < Math.max(3, top); f++) if (on(f)) { const e = Math.min(1.1, len * .08), a = [x1 + dx * e, z1 + dz * e], c = [x2 - dx * e, z2 - dz * e]; if (!city.roof((a[0] + c[0]) / 2 + nx * 1.6, (a[1] + c[1]) / 2 + nz * 1.6)) { deck(t, [[a[0] + nx * 1.05, a[1] + nz * 1.05], [c[0] + nx * 1.05, c[1] + nz * 1.05]], [a, c], g + (f - 1) * 3.2 - .08, b.style === 1 ? .18 : 1.0, b.seed, col); if (b.style === 1) { const l = len - 2 * e, k = Math.max(1, Math.round(l / 2)), y = g + (f - 1) * 3.2 + .1; for (let i = 0; i < k; i++) { const u = e + (i + .5) * l / k; set('rail', { x: x1 + dx * u + nx * 1.05, z: z1 + dz * u + nz * 1.05, y, yaw, s: l / k / 2, sy: 1, sz: 1, color: tc }); } for (const u of [e + .08, len - e - .08]) set('rail', { x: x1 + dx * u + nx * .53, z: z1 + dz * u + nz * .53, y, yaw: yaw + (u < len / 2 ? -1 : 1) * Math.PI / 2, s: .5, sy: 1, sz: 1, color: tc }); for (let c = 0; c <= n; c++) { const u = Math.max(e + .25, Math.min(len - e - .25, c * cw)); set('bracket', { x: x1 + dx * u, z: z1 + dz * u, y: y - .19, yaw, s: 1.2, sy: 1, sz: 1.25, color: tc }); } } } }
          for (let c = 0; c < n; c++) {
            const u = (c + .5) * cw, x = x1 + dx * u, z = z1 + dz * u; if (city.roof(x + nx * 1.6, z + nz * 1.6)) continue;
            if (Math.abs((c + Math.floor(b.seed * 3)) % 3 - 1) < .5) for (let f = 1; f <= top; f++) if (!on(f) && !(arcs && f === top)) b.style === 1 ? set(solid ? 'stone' : 'iron', fine || { x, z, y: g + (f - 1) * 3.2 + .02, yaw, s: (cw - .24) / 2.96, sy: 1, sz: 1, color: tc }) : fine || bal.push({ x, z, y: g + (f - 1) * 3.2, yaw, s: cw - .24, sy: 1, sz: 1, color: solid ? col.clone() : IRON, solid });
            if (b.style === 1) { const door = Math.abs((c + Math.floor(sd * 3)) % 3 - 1) < .5; for (let f = 1; f <= top; f++) { const y = g + (f - 1) * 3.2; if (arcs && f === top) set('loggia', { x, z, y, yaw, s: cw / 3.2, sy: 1, sz: 1, color: tc }); else if (door) set('door', { x, z, y, yaw, s: Math.max(half, .8) / .8, sy: 1, sz: 1, color: tc }); else { set('window', { x, z, y, yaw, s: half / .62, sy: 1, sz: 1, color: tc }); if (open) set('shutters', { x, z, y, yaw, s: 1, color: wood }); } } }
            for (let f = 1; f <= top; f++) if (rnd() < .07) units.push({ x: x + dx * cw * .36, z: z + dz * cw * .36, y: g + (f - 1) * 3.2 + .55, yaw, s: .95 });
            if (counter?.bay === c) continue;
            if ((b.seed * 7) % 1 > .35 && len > 6 && rnd() < .13) { const px = x + nx * 1.5, pz = z + nz * 1.5, q = city.nearestStreet(px, pz, e => e.kind <= 5, 30); if ((!q || q.d > q.edge.w / 2 + .9) && city.clearance(px, pz, 1.2) >= .9) { cafes.push({ x: px, z: pz, yaw: yaw + (rnd() - .5) * .3, s: 1 }); city.addSolid(px - dx * .6, pz - dz * .6, px + dx * .6, pz + dz * .6, .4); } }
            if ((b.seed * 7) % 1 > .35 && len > 6 && rnd() < .5 && !(b.style === 1 && H > 13)) awn.push({ x, z, y: g - 1.15, yaw, s: cw - .5, sy: 1, sz: 1, color: awnCols[Math.floor(rnd() * awnCols.length)] });
          }
        }
      }
    });
    roof(t, b.rings, H, col.clone().multiplyScalar(.92), b.seed);
    if (H > 5 && b.style < 3 && b.style >= 0) for (let i = 0, j = r0.length - 2; i < r0.length; j = i, i += 2) if (rnd() < .42) { const k = .2 + rnd() * .6; dishes.push({ x: r0[j] + (r0[i] - r0[j]) * k, z: r0[j + 1] + (r0[i + 1] - r0[j + 1]) * k, y: H + (b.style === 0 ? .8 : .8), yaw: 2.35 + (rnd() - .5) * .3, s: .8 + rnd() * .5 }); }
    if (H > 12 && b.style >= 0 && Math.abs(area(r0)) > 130) { // the stair head, on almost every flat roof in the city
      let cx = 0, cz = 0; for (let i = 0; i < r0.length; i += 2) { cx += r0[i]; cz += r0[i + 1]; } cx /= r0.length / 2; cz /= r0.length / 2; if (rnd() < .6) tanks.push({ x: cx + 1, z: cz + .6, y: H + 2.6, yaw: 0, s: 1 }); const s = 1.7, q = [cx - s, cz - s, cx + s, cz - s, cx + s, cz + s, cx - s, cz + s];
      for (let i = 0; i < 8; i += 2) wall(t, q[i], q[i + 1], q[(i + 2) % 8], q[(i + 3) % 8], H, H + 2.6, H + 9, b.seed, 6, col); roof(t, [new Float32Array(q)], H + 2.6, col, b.seed);
    }
  };
  /** What src/villas.js builds with. */
  const TOOLS = { free: (x, z) => city.roof(x, z), wall, roof, flat: (p, n, c, seed) => flat4(fine, p, n, 0, seed, c), colour: (l => c => l[c] ||= new THREE.Color(c))({}),
    lid: (t, r, y, c, seed, up) => { if (fine) return; const v = r.map(q => new THREE.Vector2(q[0], q[1])), cw = THREE.ShapeUtils.isClockWise(v); if (cw) v.reverse(); t.room(v.length, v.length * 3); const o = t.n; for (const q of v) put(t, q.x, y, q.y, 0, up, 0, c, q.x - t.ox, q.y - t.oz, y + 9, seed, 8, 1); for (const f of THREE.ShapeUtils.triangulateShape(v, [])) up > 0 ? t.tri(o + f[0], o + f[2], o + f[1]) : t.tri(o + f[0], o + f[1], o + f[2]); },
    slope: (t, a, b, e, f, y0, y1, c, seed, near) => { if (!fine !== !near) return; if (fine) t = fine; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = uz, nz = -ux, run = Math.abs((e[0] - b[0]) * nx + (e[1] - b[1]) * nz) || .1, h = y1 - y0, k = Math.hypot(run, h), N = [nx * h / k, run / k, nz * h / k], U = p => (p[0] - a[0]) * ux + (p[1] - a[1]) * uz + 20; t.room(4, 6); for (const [p, y, v] of [[a, y0, 0], [b, y0, 0], [e, y1, k], [f, y1, k]]) put(t, p[0], y, p[1], ...N, c, U(p), v, y1, seed, 9, l); t.quad(); } };
  // the walls round the gardens: two faces and a coping
  const fence = (t, w) => { const h = w.tall, p = w.pts, c = TOOLS.colour(limeOf(w.seed)); let u = 0; for (let i = 2; i < p.length; i += 2) { const x = p[i - 2], z = p[i - 1], X = p[i], Z = p[i + 1], l = Math.hypot(X - x, Z - z); if (l < .05) continue; const nx = (Z - z) / l * .11, nz = -(X - x) / l * .11; if (fine) { for (const s of [1, -1]) { const a = [x + nx * s * 1.5, z + nz * s * 1.5], b = [X + nx * s * 1.5, Z + nz * s * 1.5]; flat4(fine, s > 0 ? [a[0], h, a[1], b[0], h, b[1], b[0], h + .09, b[1], a[0], h + .09, a[1]] : [b[0], h, b[1], a[0], h, a[1], a[0], h + .09, a[1], b[0], h + .09, b[1]], [nx * 9 * s, 0, nz * 9 * s], 0, w.seed, c); } flat4(fine, [x + nx * 1.5, h + .09, z + nz * 1.5, X + nx * 1.5, h + .09, Z + nz * 1.5, X - nx * 1.5, h + .09, Z - nz * 1.5, x - nx * 1.5, h + .09, z - nz * 1.5], [0, 1, 0], 0, w.seed, c); } else { wall(t, x + nx, z + nz, X + nx, Z + nz, 0, h, h, w.seed, 10, c, u, l); wall(t, X - nx, Z - nz, x - nx, z - nz, 0, h, h, w.seed, 10, c, u, l); t.room(4, 6); for (const [a, b] of [[x + nx, z + nz], [X + nx, Z + nz], [X - nx, Z - nz], [x - nx, z - nz]]) put(t, a, h, b, 0, 1, 0, c, 0, h, h, w.seed, 8, 1); t.quad(); } u += l; } };
  for (const w of city.walls) if (w.seed !== undefined && !w.gate) { tileAt(w.pts[0], w.pts[1]).homes.push(w); fence(lowAt(w.pts[0], w.pts[1]), w); }
  let done = 0; for (const b of city.buildings) { done++; if (due()) { told(done / city.buildings.length); await rest(); } if (!b.skip && !b.bare) house(b); }
  const kit = await KIT;
  const group = new THREE.Group(); scene.add(group);
  const cut = {}; { const list = [], yards = [], some = Math.ceil(tiles.size / 4), wrap = (reach = 0) => { if (!list.length) return; const m = batch(list, mat); m.userData.reach = reach || 3600; m.castShadow = m.receiveShadow = true; m.renderOrder = 10; m.layers.enable(1); group.add(m); list.length = 0; }; for (const [k, t] of tiles) { tiles.delete(k); if (due()) await rest(); if (t.homes.length) yards.push({ x: t.ox, z: t.oz, homes: t.homes, mesh: null }); if (t.m) list.push([t.build(), new THREE.Matrix4().makeScale(.01, .01, .01).setPosition(t.ox, 0, t.oz)]); if (list.length >= some) wrap(); }
    wrap(); for (const t of lows.values()) list.push([t.build(), new THREE.Matrix4().makeScale(.01, .01, .01).setPosition(t.ox, 0, t.oz)]); lows.clear(); wrap(850);
    /** Mouldings and stonework are only there where they can be made out: made square by square as the rider comes near, dropped behind.
     * A few milliseconds a call, or `all` at once. Returns whether there is more to do. */
    let job = null; const gap = (y, x, z) => Math.max(Math.abs(x - y.x), Math.abs(z - y.z)) - T / 2, work = until => { // the houses of one square, as many as the time allows
      const y = job.y, was = rnd; fine = job.f; const keep = { ...stone }; for (const k in stone) delete stone[k]; Object.assign(stone, job.stone); rnd = () => 1; while (job.i < y.homes.length && performance.now() < until) { const h = y.homes[job.i++]; h.pts ? fence(null, h) : house(h); } rnd = was; fine = null; job.stone = { ...stone }; for (const k in stone) delete stone[k]; Object.assign(stone, keep);
      if (job.i < y.homes.length || performance.now() >= until) return false; const f = job.f, l = Object.keys(cut).find(k => job.stone[k]?.length); if (l) { const p = new Pack(job.stone[l]); delete job.stone[l]; (job.packs ||= []).push([l, p]); return false; }
      for (const [k, p] of job.packs || []) for (const s of cut[k]) s.load(y, p); const m = y.mesh = f.put(new THREE.Mesh(f.build(), mat)); m.castShadow = m.receiveShadow = true; m.renderOrder = 10; m.layers.enable(1); release(m.geometry); m.visible = f.m > 0; group.add(m); job = null; return true; };
    group.userData.trim = (x, z, all, deadline, yaw = 0) => {
      const R = 320 * Scatter.reach, until = all ? Infinity : deadline ?? performance.now()+2.5;
      const aheadX = Math.sin(yaw)*38, aheadZ = -Math.cos(yaw)*38; if (job && !all) { work(until); return true; }
      for (const y of yards) if (y.mesh && gap(y, x, z) > R + 90) { group.remove(y.mesh); y.mesh.geometry.dispose(); y.mesh = null; for (const k in cut) for (const s of cut[k]) s.drop(y);
        if (!all && performance.now()>=until) return true;
      }
      for (;;) { if (!job) { let best = null, d = 1e9; for (const y of yards) if (!y.mesh && gap(y, x, z) < R) { const q = Math.hypot(y.x - x - aheadX, y.z - z - aheadZ); if (q < d) { d = q; best = y; } } if (!best) return false; job = { y: best, f: blank(best.x, best.z), i: 0, stone: {} }; } work(until); if (!all) return true; } }; }
  // near detail. x runs along the wall (scaled to the bay), -z sticks out
  const slab = b => { b.box(1, .10, .98, { at: [0, .01, -.48], color: '#d8d0c0' }).box(1.01, .05, 1.02, { at: [0, .07, -.49], color: '#cfc6b4' }); for (const s of [-.36, .36]) b.box(.06, .22, .6, { at: [s, -.14, -.3], color: '#cbc2b0' }); return b; }, belly = y => -.92 - .09 * Math.sin(Math.min(1, y / .62) * Math.PI);
  const near = slab(new Shape()); near.box(1, .035, .055, { at: [0, .98, -.92], tint: 1 }).box(1, .025, .03, { at: [0, .14, -.92], tint: 1 }).box(1, .02, .025, { at: [0, .80, -.92], tint: 1 });
  for (let i = 0; i <= 14; i++) { const x = -.495 + i / 14 * .99; for (let k = 0; k < 5; k++) { const y0 = .1 + k * .176, y1 = y0 + .176, z0 = belly(y0 - .1), z1 = belly(y1 - .1); near.box(.0055, .19, .014, { at: [x, (y0 + y1) / 2, (z0 + z1) / 2], rot: [Math.atan2(z1 - z0, .176), 0, 0], tint: 1 }); } if (i < 14) near.torus(.030, .0045, { at: [x + .035, .89, -.92], tint: 1, scale: [.85, 2.1, 1.6] }, 3, 8); }
  for (const s of [-1, 1]) { near.box(.014, .035, .9, { at: [s * .492, .98, -.47], tint: 1 }).box(.01, .025, .9, { at: [s * .492, .14, -.47], tint: 1 }); for (let i = 1; i < 8; i++) near.box(.004, .86, .014, { at: [s * .492, .55, -i * .115], tint: 1 }); }
  const iron = new Shape().box(1, .12, .95, { at: [0, .02, -.47], color: '#d8d0c0' }).box(1, .04, .05, { at: [0, .98, -.92], tint: 1 }); for (let i = 0; i <= 12; i++) iron.box(.007, .9, .015, { at: [-.495 + i / 12 * .99, .5, -.95], tint: 1 }); for (const s of [-1, 1]) iron.box(.012, .04, .9, { at: [s * .49, .98, -.47], tint: 1 });
  const full = new Shape().box(1, .14, .95, { at: [0, -.02, -.47], tint: 1 }).box(1, .9, .1, { at: [0, .45, -.9], tint: 1 }).box(.03, .9, .9, { at: [-.485, .45, -.45], tint: 1 }).box(.03, .9, .9, { at: [.485, .45, -.45], tint: 1 }).box(1.02, .06, .16, { at: [0, .92, -.9], color: '#ded6c6' }).box(1.02, .05, .05, { at: [0, .12, -.96], color: '#cfc6b4' });
  /** Cloth on a frame: it sags between the ribs and ends in a scalloped edge. */
  const awning = stripes => { const s = new Shape(), N = 16, K = 5, p = [[], []], at = (i, k) => { const x = i / N, t = k / K, rib = Math.abs(((x * 4) % 1) - .5) * 2; return [x - .5, -.02 - .62 * t - .05 * Math.sin(t * Math.PI) * (1 - rib * rib) - .03 * t * t, -.04 - 1.32 * t]; }, q = (a, b, c, d, w) => p[w].push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < N; i++) { const w = stripes ? i % 2 : 0; for (let k = 0; k < K; k++) q(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), w); const a = at(i, K), b = at(i + 1, K), m = [(a[0] + b[0]) / 2, a[1] - .27, a[2] - .02]; q(a, b, [b[0], b[1] - .19, b[2] - .01], [a[0], a[1] - .19, a[2] - .01], w); p[w].push(a[0], a[1] - .19, a[2] - .01, b[0], b[1] - .19, b[2] - .01, ...m); } p.forEach((v, w) => { if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); s.add(g, w ? { color: '#d9d2c0' } : { tint: 1 }); }); for (const x of [-.49, .49]) s.box(.008, .02, 1.35, { at: [x, -.68, -.68], rot: [0, 0, 0], color: '#8a8d8c' }).box(.008, .02, 1.5, { at: [x, -.37, -.68], rot: [-.44, 0, 0], color: '#8a8d8c' }); return s.build(); };
  // what people add to their walls
  const dish = new Shape(), bowl = new THREE.SphereGeometry(.62, 18, 5, 0, Math.PI * 2, 0, .62); dish.add(bowl, { at: [0, .95, .38], rot: [-2.2, 0, 0], color: '#b9b8b2' }).cyl(.02, .02, .8, 6, { at: [0, .35, 0], color: '#77797a' }).tube([[0, .62, -.1], [0, .72, -.66]], .012, { color: '#77797a' }).box(.07, .07, .12, { at: [0, .75, -.68], color: '#4a4c4e' });
  const ac = new Shape().box(.82, .56, .30, { at: [0, 0, -.2], color: '#cfcdc4' }).box(.02, .5, .30, { at: [.18, 0, -.205], color: '#b3b1a8' }).cyl(.215, .215, .02, 20, { at: [-.12, 0, -.352], rot: [Math.PI / 2, 0, 0], color: '#35383a' }).torus(.215, .012, { at: [-.12, 0, -.362], color: '#a9a79e' }, 4, 20).cyl(.05, .05, .03, 10, { at: [-.12, 0, -.36], rot: [Math.PI / 2, 0, 0], color: '#a9a79e' }).tube([[.38, -.1, -.1], [.5, -.4, -.03], [.46, -1.3, -.02]], .014, { color: '#d8d6cc' }); for (let i = 0; i < 6; i++) ac.box(.42, .006, .008, { at: [-.12, -.17 + i * .07, -.366], color: '#a9a79e' });
  const wash = new Shape(), cl = ['#b9402f', '#e6e2d8', '#2d4a78', '#d8b24a', '#dcd9d2', '#5d7f6d', '#8b4a68', '#e9e6df']; let wx = -.46, wr = seeded(3); while (wx < .40) { const w = .06 + wr() * .13, h = .45 + wr() * .6, g = new THREE.PlaneGeometry(w, h, 4, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .02 * Math.sin(p.getX(i) * 70) * (.5 - p.getY(i) / h)); g.computeVertexNormals(); wash.add(g, { at: [wx + w / 2, 1.0 - h / 2, -1.03], color: cl[Math.floor(wr() * cl.length)] }); wx += w + .012; }
  const pots = new Shape(); for (let i = 0; i < 4; i++) { const x = -.36 + i * .22; pots.cyl(.055, .04, .24, 9, { at: [x, .2, -.72], color: '#9c5636', scale: [.6, 1, 2] }); for (let k = 0; k < 12; k++) pots.add(new THREE.PlaneGeometry(.05, .30).translate(0, .15, 0), { at: [x, .3, -.72], rot: [.5 + .5 * Math.sin(k * 2), k * 2.4, 0], color: ['#3f6130', '#56793a', '#2f4d28'][k % 3] }); }
  const tank = new Shape().cyl(.55, .55, 1.1, 14, { at: [0, .95, 0], color: '#b9bcbb' }).cyl(.2, .55, .18, 14, { at: [0, 1.58, 0], color: '#b9bcbb' }).box(1.1, .4, 1.1, { at: [0, .2, 0], color: '#a79f90' });
  const pm = paint({ side: THREE.DoubleSide }), metal = paint({ side: THREE.DoubleSide, roughness: .45, metalness: .3 }), S = (i, g, m, o) => new Scatter(scene, i, g, m, o), bi = bal.filter(b => !b.solid), bs = bal.filter(b => b.solid), some = (l, k, f) => l.filter(() => rnd() < k).map(f || (q => ({ ...q, color: undefined })));
  // stonework on a wall that turns its back to the sun gets none of it, whatever the coarse shadow picture says
  const carved = paint({ side: THREE.DoubleSide, roughness: .86, uniforms: { uSun: { value: sky.sunDir } }, types: { uSun: 'vec3' }, move: 'vSunny=1.;\n#ifdef USE_INSTANCING\nvSunny=smoothstep(-.01,.06,-dot(normalize(vec3(instanceMatrix[2][0],0.,instanceMatrix[2][2])),uSun));\n#endif\n', vary: 'varying float vSunny;', lit: 'reflectedLight.directDiffuse*=vSunny;reflectedLight.directSpecular*=vSunny;' }), parts = [], FAR = { cornice: 260, frieze: 170, rail: 300, stone: 260, iron: 200, loggia: 260, gable: 900, bracket: 120, pier: 90, pilaster: 130, window: 110, door: 110, shutters: 200, capital: 80, shield: 100 }; const gables = stone.gable || []; delete stone.gable; for (const k in FAR) { const l = k === 'gable' ? gables : 'live', from = parts.length, big = ['cornice', 'rail', 'stone', 'iron', 'loggia', 'gable'].includes(k), three = !!kit[k + '1'], near = k === 'gable' ? 70 : 24; parts.push(S(l, kit[k], carved, { max: near, cap: 400, shadow: big || k === 'pier', step: 4 }), S(l, kit[k + '0'], carved, { min: near, max: three ? 75 : FAR[k], cap: 3000, shadow: big, cast: 44, step: 8 })); if (three) parts.push(S(l, kit[k + '1'], carved, { min: 75, max: FAR[k], cap: 4000 })); if (l === 'live') cut[k] = parts.slice(from); }
  // Keep the skyline, the awnings and the shop windows. Only façade
  // ornament changes detail according to true distance from a rider's eye.
  for(const [kind,levels] of Object.entries(cut)) {
    for(let i=0;i<levels.length;i++) {
      const item=levels[i]
      item.facade=true
      item.step=4
      item.nextDetail=levels[i+1]
      item.follows=i>0
      item.twoSided=kind==='rail' || kind==='bracket' || kind==='pier'
    }
  }
  const all = [...parts, S(bi, near.build(), metal, { max: 26, cap: 260, shadow: true, step: 5 }), S(bi, iron.build(), pm, { min: 26, max: 150, step: 5, cap: 2600, shadow: true, cast: 44 }), S(bs, full.build(), pm, { max: 190, cap: 4000, shadow: true }),
    S(awn.filter((_, i) => i % 5 < 2), awning(true), pm, { max: 180, cap: 1600, shadow: true, cast: 48 }), S(awn.filter((_, i) => i % 5 >= 2), awning(false), pm, { max: 180, cap: 1600, shadow: true, cast: 48 }),
    S(some(bal, .16), wash.build(), pm, { max: 95, cap: 500, shadow: true, cast: 36 }), S(some(bi, .22), pots.build(), pm, { max: 70, cap: 400 }), S(units, ac.build(), metal, { max: 85, cap: 700, shadow: true, cast: 32 }), S(dishes, dish.build(), metal, { max: 145, cap: 1500, shadow: true, cast: 36 }), S(tanks, tank.build(), metal, { max: 420, cap: 1200, shadow: true })];
  // The railing switches mesh at 26 metres. Refresh both sides on the same frame.
  all[parts.length].paired = all[parts.length+1];
  all[parts.length+1].follows = true;
  const stock = displays(scene,streets.stores);
  all.push(...stock.list);
  city.shops = streets.stores;
  all.cafes = cafes; all.blind = blind; all.trim = group.userData.trim; all.hours = h => { stock.hours(h,trading); more.uOpen.value = open(h); const n = h < 12 ? h + 24 : h; more.uLate.value = n < 21.5 ? .5 : n > 26 ? .05 : .5 - (n - 21.5) * .1; if (n > 29.5) more.uLate.value = .05 + Math.min(1, (n - 29.5) / 1.5) * .3; }; for (const l of [bal, awn, units, dishes, tanks, bi, bs]) l.length = 0; return all;
}
const IRON = new THREE.Color('#1d2224'), WOOD = [[.05, .14, .30], [.05, .20, .14], [.22, .12, .06], [.30, .36, .36], [.27, .085, .06]].map(c => new THREE.Color(...c));
