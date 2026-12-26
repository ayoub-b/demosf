// People: real bodies (MakeHuman, CC0) with skin weights and a baked walking cycle.
import * as THREE from 'three'
import {plantFeet} from './body-language.js'

const POSES = 9 // stand, wave 1-2, stand, talk 4-5, sit 6, drink 7, phone 8; made here from 6: ride 9, offer 10
import { PHONE, THRIFT } from './device.js'
import { bitmap } from './surface.js'
import { grab } from './kit.js'
const at = f => new URL('../assets/people/' + f, import.meta.url).href
const types={ Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }
function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))), arrays={}
  for (const [k,[o,t,c]] of Object.entries(head.arrays)) arrays[k]=new types[t](buf,4+n+o,c)
  return [head,arrays]
}
async function legacy(file) {
  const {base64}=await (await grab(at(file+'.json'))).json()
  const s=atob(base64), data=new Uint8Array(s.length)
  for(let i=0;i<s.length;i++) data[i]=s.charCodeAt(i)
  return data.buffer
}
import { men, women } from './faces.js'
import * as albedo from './skin.js'
const portraits = {}
const female=new Set(['khadija','nadia','salma','imane'])
async function portraitMap(group) {
  const t=new THREE.Texture(await bitmap('people/'+group+(PHONE||THRIFT?'-mobile':'')+'.webp',false))
  t.anisotropy=4
  t.colorSpace=THREE.SRGBColorSpace
  t.flipY=false
  t.needsUpdate=true
  return t
}
// Blender bakes additional skeletons against the same weighted vertices.
// Read the compact animation bank once. Keep the primary bodies usable
// independently if an older deployment or a low-memory device lacks it.
let strideBank
async function variations() {
  const r=await grab(at('strides.bin'),1)
  const buf=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n=new DataView(buf).getUint32(0,true)
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)))
  return name=>{
    const [offset,length,leg]=header[name]
    return {leg,anim:Float32Array.from(new Int16Array(buf,4+n+offset,length),x=>x/8192)}
  }
}
async function body(name) {
  if(name!=='rider' && typeof DecompressionStream!=='undefined') {
    try {
      const group=female.has(name)?'women':'men'
      const [r,atlas,extras,bank]=await Promise.all([grab(at(name+'.bin'),1),portraits.base ||= portraitMap('portraits'),
        portraits[group] ||= portraitMap(group).catch(()=>null),
        THRIFT>1 ? null : strideBank ||= variations().catch(()=>null)])
      const buf=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      const [mesh,face,cloth]=new Uint32Array(buf,0,3), o=12+mesh
      if(o+face+cloth!==buf.byteLength) throw Error('Incomplete character '+name)
      return {buf:buf.slice(12,o),projection:new Uint16Array(buf.slice(o,o+face)),atlas,extras,variant:bank?.(name),cloth:buf.slice(o+face)}
    } catch (e) { console.warn('Using original character',name,e) }
  }
  return {buf:await legacy(name)}
}
/** Clothes simulated in Blender (scripts/blender/cloth.py): for every step of a cycle, how far each point strays from where the bones alone would put it. */
export async function loadCloth(name,packed) {
  const [head, A] = unpack(packed || await legacy(name+'-cloth')), W = 1024, n = A.stray.length / 3 / head.steps, rows = Math.ceil(n/W), d = new Uint8Array(W * rows * head.steps * 2 * 4)
  // Copy directly into the two texture planes. Avoid allocating pairs for
  // every cloth vertex, and release the packed displacement data afterwards.
  for(let step=0;step<head.steps;step++) for(let layer=0;layer<2;layer++) {
    const src=layer?A.dir:A.stray
    let j=(step*2+layer)*rows*W*4
    for(let i=step*n*3,end=i+n*3;i<end;i+=3,j+=4) {
      d[j]=src[i]+128
      d[j+1]=src[i+1]+128
      d[j+2]=src[i+2]+128
    }
  }
  delete A.stray
  delete A.dir
  const t = new THREE.DataTexture(d, W, rows * head.steps * 2); t.needsUpdate = true; return { ...head, ...A, tex: t, rows, n }
}
/** Shader lines that read it. phase: GLSL for the place in the cycle, 0 to 1; amount: how much of it shows. */
export const clothGLSL = (c, phase, amount = '1.') => `{int ci=int(aRef),cc=ci%1024,cr=ci/1024;float cp=fract(${phase})*${c.steps}.;int c0=int(cp),c1=(c0+1)%${c.steps};float ck=fract(cp);
  vec3 cd=mix(texelFetch(tCloth,ivec2(cc,c0*${c.rows * 2}+cr),0).xyz,texelFetch(tCloth,ivec2(cc,c1*${c.rows * 2}+cr),0).xyz,ck),cn=mix(texelFetch(tCloth,ivec2(cc,c0*${c.rows * 2}+${c.rows}+cr),0).xyz,texelFetch(tCloth,ivec2(cc,c1*${c.rows * 2}+${c.rows}+cr),0).xyz,ck);
  strayed=(cd*255.-128.)*uLim*(${amount});facing=normalize(cn*255.-128.);}`
export async function loadPerson(name) {
  const [{buf,projection,atlas,extras,variant,cloth}, map] = await Promise.all([body(name), bitmap('people/' + name + '.webp', false).then(b => { const t = new THREE.Texture(b); t.needsUpdate = true; if (b.close) t.onUpdate = () => { b.close(); t.onUpdate = null }; return t })])
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4
  const [head,A]=unpack(buf)
  // the fourth number of each position is how much the person's own cloth colour shows
  const V = A.pos.length / 4, pos = new Float32Array(V * 3), tint = new Float32Array(V)
  for (let i = 0; i < V; i++) { for (let a = 0; a < 3; a++) pos[i * 3 + a] = A.pos[i * 4 + a] / 8192; tint[i] = A.pos[i * 4 + 3] / 255 }
  const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(A.nrm, 4, true), uv: new THREE.BufferAttribute(A.uv, 2, true), aTint: new THREE.BufferAttribute(tint, 1), skinIndex: new THREE.BufferAttribute(A.bone, 4), skinWeight: new THREE.BufferAttribute(A.wgt, 4, true) }
  if(projection) attrs.aPortrait=new THREE.BufferAttribute(projection,4,true)
  // The rider has a separate clothing mesh, loaded once by boot().
  const wear = name==='rider' ? null : await loadCloth(name,cloth).catch(() => null)
  if (wear?.ids) {
    const ref=new Int16Array(V).fill(-1)
    // The repaired blouse has a new seam. Its sleeves now follow the
    // bone weights directly instead of the obsolete cloth cache.
    wear.ids.forEach((v,i)=>{if(name!=='nadia' || A.pos[v*4+3]!==40) ref[v]=i})
    attrs.aRef=new THREE.BufferAttribute(ref,1)
    delete wear.ids
  }
  let o = 0; const lods = head.lods.map(c => { const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(new THREE.BufferAttribute(A.idx.subarray(o, o += c), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); return g })
  return { ...head, atlas, extras, variant, map, lods, wear, anim: A.anim }
}

/** Seated with both hands on the bars of a moped: the seated pose with its arms laid anew. wrist: where the right one goes. */
function riding(p, a, row, B, wrist, umbrella = false, offer = false) {
  const W = B * 12, out = a.slice(row * W, row * W + W), V = (x, y, z) => new THREE.Vector3(x, y, z), J = i => V(...p.joints[i]), ix = n => p.bones.indexOf(n), put = (i, q, at) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, t = at.clone().sub(J(i).applyQuaternion(q)), o = i * 12; for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[o + r * 4 + c] = m[c * 4 + r]; out[o + r * 4 + 3] = t.getComponent(r) } }
  for (const [s, k] of [['L', Math.sign(p.joints[ix('uarmL')][0])], ['R', Math.sign(p.joints[ix('uarmR')][0])]]) {
    if (umbrella && s==='L') continue
    const u = ix('uarm' + s), f = ix('farm' + s), h = ix('hand' + s), o = u * 12, j = J(u), S = V(0, 0, 0); for (let r = 0; r < 3; r++) S.setComponent(r, out[o + r * 4] * j.x + out[o + r * 4 + 1] * j.y + out[o + r * 4 + 2] * j.z + out[o + r * 4 + 3])
    // The local positive X side faces the pavement. Keep the inside hand
    // on the brake while solving the other arm for the bag handle.
    const T = offer && k>0 ? V(.478,.807,-.263) : V(wrist[0] * k, wrist[1], wrist[2]), ua = J(f).sub(j), fa = J(h).sub(J(f)), l1 = ua.length(), l2 = fa.length(), d = T.clone().sub(S), L = Math.min(d.length(), (l1 + l2) * .995); d.normalize(); T.copy(S).addScaledVector(d, L)
    const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), pole = V(k * .75, -1, .2); pole.addScaledVector(d, -pole.dot(d)).normalize(); const E = S.clone().addScaledVector(d, l1 * c).addScaledVector(pole, l1 * Math.sqrt(Math.max(0, 1 - c * c)))
    const q1 = new THREE.Quaternion().setFromUnitVectors(ua.normalize(), E.clone().sub(S).normalize()), q2 = new THREE.Quaternion().setFromUnitVectors(fa.normalize(), T.clone().sub(E).normalize()); put(u, q1, S); put(f, q2, E); put(h, q2, T)
  }
  return out
}
/** What the clothes are made of. The number on each garment says which it is (tailor.py); its wearer's colour decides the rest. */
const FABRIC = `flat varying vec4 vCloth;varying vec3 vRest;
float h1(float x){return fract(sin(x*91.7)*4375.5);}
float line(float d,float w){float f=fwidth(d);return 1.-smoothstep(w-f*.5,w+f*.5,abs(d));}
float bands(float x,float duty){float f=min(fwidth(x)*1.5,1.);return mix(smoothstep(0.,f,duty*.5-abs(fract(x)-.5)+f*.5),duty,smoothstep(.4,1.,f));}
vec3 fabric(){
  vec3 k=vCloth.rgb,p=vRest;float h=fract(dot(k,vec3(17.3,31.7,53.1))+.13),g=h1(h+.37),code=vCloth.a,a=atan(p.x,-p.z),lu=dot(k,vec3(.3,.5,.2));
  float near=1.-smoothstep(.0012,.0035,fwidth(p.y)+fwidth(p.x)),wv=(sin(p.y*2600.)*sin((p.x+p.z)*2600.))*.05*near;
  if(code==249.)return vec3(.025,.0045,.003);
  if(code==251.) {
    // Broad waves break into finer coils as the camera approaches.
    vec2 knot=vec2(p.x+p.z*.48,p.y-.73*p.z);
    knot+=.0016*vec2(sin(knot.y*411.),cos(knot.x*494.));
    float clump=sin(knot.x*490.)*sin(knot.y*440.);
    float fibres=sin(knot.x*1900.)*cos(knot.y*1610.);
    return vec3(.012,.008,.006)*(.98+.37*clump+near*.59*fibres);
  }
  if(code==252.) {
    vec3 dye=h<.32?vec3(.022,.032,.066):h<.59?vec3(.48,.37,.22):h<.76?vec3(.27,.025,.02):vec3(.045,.085,.064);
    float stitch=line(abs(p.x)-.038,.0012);
    return dye*(.92+wv+.23*stitch);
  }
  if(code==253.)return vec3(.047,.021,.015);
  if(code<60.){ // shirts: plain, striped, a band across the chest, printed
    if(g<.16)k=mix(k,vec3(.72,.70,.66),bands(p.y*22.,.42)*.85);else if(g<.26)k=mix(k,vec3(.02,.022,.03),step(1.22,p.y)*step(p.y,1.32)*.9);else if(g<.46)k*=.75+.5*bands(p.x*42.,.5)*bands(p.y*42.,.5);
    k*=1.-.35*line(p.x,.0012)*step(p.z,0.)*step(.75,g);
  }else if(code<100.){ // trousers: washed denim, black, sand, grey
    vec3 d=h<.42?vec3(.040,.066,.115):h<.6?vec3(.018,.019,.022):h<.76?vec3(.30,.235,.15):h<.88?vec3(.10,.10,.105):vec3(.10,.14,.20);float wash=smoothstep(.0,.09,-p.z)*exp(-pow((p.y-.66)/.17,2.))+.5*smoothstep(0.,.08,-p.z)*exp(-pow((p.y-.36)/.13,2.));
    k=d*(1.+(h<.42||h>.88?1.5:.25)*wash);k*=1.+.18*sin((p.x*.8+p.y)*1500.)*near;k=mix(k,k*.55,line(abs(p.x)-.0,.0015)*step(p.z,0.)*step(.80,p.y));
  }else if(code<140.){ // djellabas and abayas: plain or finely striped, with a braid down the front
    float st=g<.45?bands(p.x*(g<.2?30.:14.),.30):0.;k=mix(k,lu>.3?k*.52:k*1.7+.03,st*.8*(1.-smoothstep(.20,.27,abs(p.x))));float fr=step(p.z,.02)*step(.0,p.y);
    if(g<.8){float br=line(p.x,.006)*fr;k=mix(k,lu>.3?vec3(.35,.25,.10):vec3(.62,.50,.24),br*(.6+.4*sin(p.y*700.)*near));k=mix(k,k*.6,line(abs(p.x)-.0105,.0016)*fr);}
  }else if(code<180.){ // scarves
    k=h<.2?vec3(.62,.60,.56):h<.36?vec3(.020,.020,.024):h<.5?vec3(.42,.32,.22):h<.62?vec3(.34,.16,.16):h<.74?vec3(.10,.16,.24):h<.86?mix(k,vec3(.6),.45):vec3(.17,.20,.13);
    if(g<.40) k=mix(k,k*.48+.074,bands((p.y+.6*p.x+.13*sin(p.z*8.))*39.,.2));
    float folds=p.y+.33*p.x+.17*sin(p.z*6.)+.012*cos(p.x*48.+p.y*23.);
    float silk=sin(folds*132.)+.28*sin(folds*262.);
    k*=.84+.13*silk+.08*cos((p.x+p.z)*84.);
    float hem=(p.y-.39*p.x+.85*p.z)*16.;
    if(g>.68) k*=1.-.52*bands(hem,.07)-.20*bands(hem+.12,.025);
  }else if(g<.5){vec2 q=vec2(a*2.2+floor(p.y*16.)*.5,p.y*16.),c=fract(q)-.5;float r=length(c),t=atan(c.y,c.x);k=mix(k,lu>.3?vec3(.30,.05,.07):vec3(.60,.52,.40),smoothstep(.02,-.02,r-.20-.07*cos(t*5.))*.75);k=mix(k,vec3(.55,.40,.08),smoothstep(.02,-.02,r-.06));}
  return k*(1.+wv)*(.94+.10*sin(p.y*7.+p.x*5.+g*20.)*.5);
}
`
// Map in continuous rest-pose coordinates. Lids, eye inserts, inner
// mouth and skin have separate UV islands but share one gaze and lip seam.
const portraitFragment = `
float skinMask=0.;
float eyeCoat=0.;
float knitMask=0.;
float hairMask=0.;
if(vCloth.a==251.){
  hairMask=1.;
  diffuseColor.rgb+=vGrey*vec3(.067,.064,.061);
}
if(vCloth.a==161.) {
  float shade=smoothstep(173.,247.,vFace.y);
  diffuseColor.rgb*=.23+.72*shade;
}
if(vCloth.a<1. && vMapUv.x>.6667 && vMapUv.y<.5) {
  hairMask=1.;
  // Hair fibres follow the sweep of the hairline, with a warmer brown
  // undercoat below the highlights. Filter the grain at street distance.
  float lock=vRest.x*81.+sin((vRest.y+vRest.z)*64.)*.74;
  float silk=lock*30.+.21*sin(vRest.y*361.);
  float fibre=1.-smoothstep(.65,3.,fwidth(silk));
  vec3 hair=mix(diffuseColor.rgb,vec3(.23,.222,.21),vGrey*.63);
  hair+=vec3(.012,.008,.006);
  hair*=.89+.14*cos(lock*3.)+.085*sin(lock*8.)+.16*cos(silk)*fibre;
  diffuseColor.rgb=hair;
  diffuseColor.a=smoothstep(.21,.57,diffuseColor.a);
} else if(vCloth.a<1.) {
  if(vMapUv.x<.6667) {
    diffuseColor.rgb*=vBodyTone;
    // Soft occlusion under the jaw and beside the hairline.
    float chin=(1.-smoothstep(.035,.076,abs(vRest.x)))*(1.-smoothstep(8.,85.,abs(vFace.y-204.)));
    diffuseColor.rgb*=1.-.23*chin;
  }
  // Finish the cut of the shirt directly on the moving neckline, so
  // the band stays flush under arm lifts and turns of the shoulders.
  if(vFace.y>210. && vFace.y<520. && abs(vRest.x)<.225) {
    vec2 offset=(vRest.xz+vec2(0.,.019))*1000.;
    float depth=uLandmarks.x-1000.*vRest.y;
    float seam=depth-123.-.76*max(0.,-offset.y)+.0018*offset.x*offset.x;
    float edge=max(1.,fwidth(seam));
    float rib=sin(atan(offset.x,-offset.y)*156.)*(1.-smoothstep(1.,3.,edge));
    float fold=smoothstep(0.,5.,seam)*(1.-smoothstep(11.,16.,seam));
    vec3 knit=vCloth.rgb*(.43+.31*fold+.055*rib);
    vec3 cloth=mix(knit,fabric(),smoothstep(14.,17.,seam));
    knitMask=smoothstep(-edge,edge,seam);
    diffuseColor.rgb=mix(diffuseColor.rgb,cloth,knitMask);
  }
  if(vFace.z>.001) {
  vec2 rel=vFace.xy;
  float lid=(1.-smoothstep(8.,20.,abs(rel.y)))*(1.-smoothstep(18.,36.,abs(abs(rel.x)-53.)));
  float brow=(1.-smoothstep(6.,21.,abs(rel.y+27.)))*(1.-smoothstep(17.,46.,abs(abs(rel.x)-53.)));
  float corner=smoothstep(8.,34.,abs(rel.x))*(1.-smoothstep(38.,64.,abs(rel.x)));
  vec2 mouth=rel-vec2(0.,119.-vLift*corner*4.);
  float weight=1.-smoothstep(.38,1.,length(mouth/vec2(58.,34.)));
  float wide=1.+vWidth*.23;
  vec2 sampleAt=rel;
  float fold=rel.y+pow(abs(abs(rel.x)-53.),2.)*.01;
  sampleAt.y-=vClose*lid*(15.-22.*smoothstep(2.,7.,fold));
  sampleAt.y+=vLift*(brow*(rel.x<0.?6.:4.)+weight*corner*4.);
  sampleAt.y+=vSpeak*weight*(1.-smoothstep(1.,13.,abs(mouth.y+8.)))*1.8;
  // Keep the eye corners and lids stationary as the irises track a partner.
  vec2 iris=vec2(abs(rel.x)-53.,rel.y);
  float pupilMask=1.-smoothstep(.42,1.,length(iris/vec2(23.,11.)));
  sampleAt+=vGaze*pupilMask*(1.-vClose);
  sampleAt.x-=mouth.x*(wide-1.)*weight;
  sampleAt.y-=weight*vSpeak*6.*clamp(mouth.y*.2,-.55,1.);
  vec2 coord=uEyes+sampleAt/vec2(1774.,887.);
  vec2 uv=vFit.xy+vFit.zw*sampleAt;
  vec3 skin=vFit.z>0.?texture2D(tExtras,uv,-.37).rgb:texture2D(tPortrait,coord,-.37).rgb;
  skin*=uComplexion/pow(vBodyTone,vec3(.81818));
  float rim=smoothstep(69.,131.,abs(rel.x));
  float beard=smoothstep(85.,156.,rel.y);
  skin*=1.-rim*(.085+.1*beard);
  float crease=1.-smoothstep(.2,2.,abs(fold-3.));
  skin*=1.-.58*lid*vClose*crease;
  float edge=mouth.x/(wide*(24.+9.*vSpeak));
  float opening=vSpeak*8.*max(0.,1.-edge*edge);
  float seal=abs(mouth.y-1.6*vSpeak+edge*edge*1.7);
  float lip=(1.-smoothstep(.88,1.,abs(edge)))*(1.-smoothstep(opening-.9,opening+1.,seal))*smoothstep(.04,.31,vSpeak);
  vec3 cavity=vec3(.037,.008,.006)+vec3(.30,.23,.17)*smoothstep(.7,1.,vSpeak)*(1.-smoothstep(-4.,-1.,mouth.y));
  skin=mix(skin,cavity,lip);
  skinMask=smoothstep(.04,.84,vFace.z);
  // Catchlights shrink as the eyelids meet. A fixed roughness highlight
  // across the entire orbit would bleach out a moving iris.
  eyeCoat=pupilMask*(1.-vClose);
  vec2 spot=(iris+vGaze*vec2(sign(rel.x),1.)+vec2(sign(rel.x)*3.,3.));
  float radius=length(spot);
  skin+=vec3(.38,.34,.29)*eyeCoat*(1.-smoothstep(.45,2.,radius));
  diffuseColor.rgb=mix(diffuseColor.rgb,skin,skinMask);
  diffuseColor.a=max(diffuseColor.a,skinMask);
  }
}`
const centres={karim:[227,175],khadija:[664,177],nadia:[1117,184],youssef:[1560,175],
  salma:[233,618],driss:[672,614],imane:[1114,625],hassan:[1570,608]}
// Millimetres in the original head meshes from the Blender fit.
const landmarks={karim:[1728,151,1.74],khadija:[1414,156,1.83],nadia:[1520,126,1.83],youssef:[1690,146,1.74],
  salma:[1486,125,1.83],driss:[1658,146,1.74],imane:[1659,134,1.74],hassan:[1626,138,1.74]}
const varyingFace='varying vec3 vFace;varying float vClose,vSpeak,vWidth;flat varying vec4 vFit;flat varying float vGrey,vLift;flat varying vec2 vGaze; flat varying vec3 vBodyTone;'

/** A crowd that shares one body: every copy walks at its own point of the cycle. */
export class Crowd {
  constructor(p, max) {
    this.p=p
    const frames=p.frames+POSES, rows=frames+2, B=p.anim.length/12/frames
    const data=new Float32Array(B*3*rows*(p.variant?16:8)), seat=p.frames+6
    // Cache the actual solved wrist for both poses. Different arm lengths
    // can put the hand short of the target on smaller bodies.
    const right=p.bones.indexOf(p.joints[p.bones.indexOf('uarmR')][0]>0?'handR':'handL')
    const j=p.joints[right]
    this.grips=[false,true].map((offer,index)=>{
      const pose=riding(p,p.anim,seat,B,[.30,.72,-.33],false,offer)
      data.set(pose,(frames+index)*B*12)
      return [0,1,2].map(axis=>{
        const i=right*12+axis*4
        return pose[i]*j[0]+pose[i+1]*j[1]+pose[i+2]*j[2]+pose[i+3]
      })
    })
    { const h = p.bones.indexOf('head'), o = (seat * B + h) * 12, j = p.joints[h]; this.skull = [1, 2].map(r => p.anim[o + r * 4] * j[0] + p.anim[o + r * 4 + 1] * j[1] + p.anim[o + r * 4 + 2] * j[2] + p.anim[o + r * 4 + 3]) } // where a helmet goes
    this.rainOffset=rows
    this.rigOffset=p.variant?rows*2:0
    this.handSide=Math.sign(p.joints[p.bones.indexOf('uarmR')][0])
    // The alternate armature has its own wrist trajectory, including through
    // the transition from an order at the counter to walking home.
    const hand=p.bones.indexOf('handR'), joint=p.joints[hand]
    const bake=(anim,offset)=>{
      // Both the dry and umbrella variants use the same planted feet.
      anim=anim.slice()
      plantFeet(p,anim,p.stride*(offset?p.variant.leg:1))
      data.set(anim,offset*B*12)
      const wrist=new Float32Array(frames*3)
      for(let f=0;f<frames;f++) {
        const grip=riding(p,anim,f,B,[.19,1.27,-.23],true)
        data.set(grip,(offset+rows+f)*B*12)
        for(let axis=0;axis<3;axis++) {
          const o=(f*B+hand)*12+axis*4
          wrist[f*3+axis]=anim[o]*joint[0]+anim[o+1]*joint[1]+anim[o+2]*joint[2]+anim[o+3]
        }
      }
      return wrist
    }
    this.wrist=bake(p.anim,0)
    if(p.variant) {
      this.otherWrist=bake(p.variant.anim,this.rigOffset)
      const off=this.rigOffset*B*12
      p.variant.anim=data.subarray(off,off+p.anim.length)
    }
    const tex=new THREE.DataTexture(data,B*3,p.variant?rows*4:rows*2,THREE.RGBAFormat,THREE.FloatType)
    tex.needsUpdate=true
    this.meshes = p.lods.map((g0, l) => {
      // Every LOD references the same vertex arrays. Only indices and instances differ.
      const close = p.atlas && l < 2
      const wear = p.wear && l < 2, g = g0; const w = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); w.setUsage(THREE.DynamicDrawUsage); c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWalk', w); g.setAttribute('aCloth', c)
      const identity=close && new THREE.InstancedBufferAttribute(new Float32Array(max*4),4)
      if(identity) { identity.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aIdentity',identity) }
      const act=close && new THREE.InstancedBufferAttribute(new Float32Array(max*4),4)
      if(act) { act.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAct',act) }
      const mk = depth => { const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: p.map, alphaTest: .4 }) : new THREE.MeshStandardMaterial({ map: p.map, roughness: .82, alphaTest: .4, side: THREE.DoubleSide })
        m.onBeforeCompile = s => { s.uniforms.tBones = { value: tex }; if (wear) { s.uniforms.tCloth = { value: p.wear.tex }; s.uniforms.uLim = { value: p.wear.lim * (p.name==='nadia'?.24:1) / 127 } }
          if(close) {
            const centre=centres[p.name]
            s.uniforms.uLandmarks={value:new THREE.Vector3(...landmarks[p.name])}
            s.uniforms.tPortrait={value:p.atlas}
            const faces=female.has(p.name)?women:men
            s.uniforms.tExtras={value:p.extras||p.atlas}
            s.uniforms.uFit={value:faces.map(row=>new THREE.Vector4(...row))}
            s.uniforms.uShape={value:faces.map(row=>new THREE.Vector3(row[4],row[5],row[7]))}
            const tone={youssef:[.54,.46,.42],imane:[.88,.84,.83],nadia:[.92,.88,.86]}[p.name]
            s.uniforms.uComplexion={value:new THREE.Vector3(...(tone||[1,1,1]))}
            const index=Object.keys(centres).indexOf(p.name)
            const samples=[albedo.base[index],...(female.has(p.name)?albedo.women:albedo.men)]
            // Move both sides of the seam towards the same linear albedo.
            // Retain each portrait's own warmth, freckles and beard.
            const tones=samples.map(color=>new THREE.Vector3(...color.map((x,i)=>
              Math.pow(x*(tone?.[i]??1)/albedo.neck[index][i],.55))))
            s.uniforms.uSkin={value:tones}
            s.uniforms.uHead={value:new THREE.Vector3(...p.joints[p.bones.indexOf('head')])}
            s.uniforms.uEyes={value:new THREE.Vector2(centre[0]/1774,centre[1]/887)}
            s.fragmentShader=varyingFace+'uniform sampler2D tPortrait,tExtras;uniform vec3 uComplexion,uLandmarks;uniform vec2 uEyes;\n'+s.fragmentShader
          }
          s.vertexShader = (close?varyingFace+'attribute vec4 aPortrait,aIdentity;uniform vec4 uFit[24];uniform vec3 uShape[24];uniform vec3 uHead,uLandmarks,uSkin[25];uniform vec2 uEyes;attribute vec4 aAct;':'')+`uniform sampler2D tBones;attribute vec4 aWalk;attribute vec4 aCloth;attribute float aTint;attribute vec4 skinIndex,skinWeight;flat varying vec4 vCloth;varying vec3 vRest;${wear ? 'uniform sampler2D tCloth;uniform float uLim;attribute float aRef;' : ''}vec3 strayed,facing;
mat4 bone(float i,int f){f+=int(aWalk.w);int x=int(i)*3;vec4 a=texelFetch(tBones,ivec2(x,f),0),b=texelFetch(tBones,ivec2(x+1,f),0),c=texelFetch(tBones,ivec2(x+2,f),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
mat4 pose(int f){mat4 m=bone(skinIndex.x,f)*skinWeight.x;
if(skinWeight.y>0.)m+=bone(skinIndex.y,f)*skinWeight.y;
if(skinWeight.z>0.)m+=bone(skinIndex.z,f)*skinWeight.z;
if(skinWeight.w>0.)m+=bone(skinIndex.w,f)*skinWeight.w;
return m;}\n` + s.vertexShader
          let sk = `float N=${p.frames}.;bool walking=aWalk.y<.5;
float ff=walking?fract(aWalk.x)*N:N+aWalk.z;
int f0=int(ff), f1=walking?(f0+1)%int(N):int(ceil(ff));
mat4 S=pose(f0);
if(fract(ff)>.001)S=S*(1.-fract(ff))+pose(f1)*fract(ff);
// Blend only during the short step into and out of a standing pose.
if(aWalk.y>0. && aWalk.y<1.) {
  float alt=walking?N+aWalk.z:fract(aWalk.x)*N;
  int i=int(alt),j=walking?int(ceil(alt)):(i+1)%int(N);
  mat4 other=pose(i)*(1.-fract(alt))+pose(j)*fract(alt);
  float k=walking?aWalk.y:1.-aWalk.y;
  S=S*(1.-k)+other*k;
}
strayed=vec3(0.);facing=vec3(0.);${wear ? `if(aRef>-.5&&aWalk.y<.99)${clothGLSL(p.wear, 'aWalk.x', '1.-aWalk.y')}` : ''}`
          if(close) sk+=`
vec3 mm=position*1000.;
float vertical=uLandmarks.x-mm.y;
float forehead=smoothstep(-91.,-43.,vertical);
float skinSide=1.-smoothstep(39.,72.,abs(mm.x));
float forward=smoothstep(-57.,-14.,-mm.z-uLandmarks.y);
float blend=aTint<.001 && (uv.x<.6667 || uv.y>.5) ? forehead*skinSide*forward*(1.-smoothstep(91.,126.,vertical)) : 0.;
float fx=-mm.x*uLandmarks.z;
vFace=vec3(fx*(1.+.041*fx*fx/12100.),vertical*uLandmarks.z,blend);
vSpeak=aAct.x;vClose=aAct.y;
vFit=aIdentity.x>0.?uFit[max(0,int(aIdentity.x)-1)]:vec4(0.);
vec3 faceShape=aIdentity.x>0.?uShape[max(0,int(aIdentity.x)-1)]:vec3(0.);
vBodyTone=uSkin[int(aIdentity.x)];
vGrey=faceShape.z;
vGaze=aIdentity.yz;
// Cap visibility uses the integer part. The fractional part carries a
// softened facial reaction without another mobile vertex attribute.
vLift=fract(aIdentity.w);
vWidth=aAct.w;
float down=vFace.y;
strayed.x+=position.x*faceShape.x*vFace.z*smoothstep(8.,94.,down);
strayed.z-=faceShape.y*vFace.z*smoothstep(68.,141.,down);
strayed.y-=aPortrait.w*.004*vSpeak;
float cheeks=(1.-smoothstep(.012,.036,abs(abs(position.x)-.043)))*(1.-smoothstep(15.,60.,abs(down-68.)));
strayed.y+=cheeks*vFace.z*vLift*.0025;
float lipArea=vFace.z*(1.-smoothstep(8.,34.,abs(down-119.)));
strayed.x+=position.x*vWidth*.085*lipArea;
strayed.z+=lipArea*min(vWidth,0.)*.004;
float garment=aTint*255.;
if(garment>20. && garment<60.) {
  float torso=1.-smoothstep(.16,.29,abs(position.x));
  strayed.xz+=position.xz*max(0.,faceShape.x)*torso;
} else if(garment>140. && garment<180.) {
  strayed.z+=.006*sin((position.y+.5*position.x)*64.)*(1.-smoothstep(uHead.y-.13,uHead.y,position.y));
}
// Preserve hair volume over the lower-poly skull as views transition.
if(garment<1. && uv.x>.6667 && uv.y<.5) {
  vec3 radial=position-uHead;
  strayed+=normalize(radial+vec3(0.,.0001,0.))*.004*smoothstep(.0,.08,radial.y);
}
float crown=smoothstep(.04,.135,position.y-uHead.y);
strayed.y+=crown*(faceShape.x*.16);
strayed.x+=crown*position.x*faceShape.x;
float neck=smoothstep(uHead.y-.12,uHead.y,position.y);
float nod=aAct.z*neck;
strayed.y+=nod*(position.z-uHead.z);
strayed.z-=nod*(position.y-uHead.y);
float turn=aCloth.w*neck, ct=cos(turn), st=sin(turn);
vec2 head=position.xz+strayed.xz-uHead.xz;
strayed.xz+=mat2(ct-1.,st,-st,ct-1.)*head;
if(garment>251.5 && garment<252.5 && aIdentity.w<1.) strayed=uHead-position;`
          const bentNormals=close?`
if(neck>.0){
  // Blend the little triangles at lid and lip margins into the cheek,
  // orbit and jaw. Follow the moving head with the light response.
  vec3 plane=normalize(vec3(mm.x*.013,clamp((16.-vertical)*.006,-.88,.75),-.96));
  float features=1.-smoothstep(15.,43.,min(abs(down),abs(down-119.)));
  restNormal=mix(restNormal,plane,(.47+.48*features)*blend);
  restNormal.yz=mat2(1.,-nod,nod,1.)*restNormal.yz;
  restNormal.xz=mat2(ct,st,-st,ct)*restNormal.xz;
}`:''
          const norm=sk+'vec3 restNormal=dot(facing,facing)>.1?mix(normal,facing,1.-aWalk.y):normal;'+bentNormals+'vec3 objectNormal=mat3(S)*restNormal;';
          const move='vec3 transformed=(S*vec4(position+strayed,1.)).xyz;'
          s.vertexShader = depth ? s.vertexShader.replace('#include <begin_vertex>', sk + move) : s.vertexShader.replace('#include <beginnormal_vertex>',norm).replace('#include <begin_vertex>',move+'vCloth=vec4(aCloth.rgb,floor(aTint*255.+.5));vRest=position;')
          if(close) {
            // Foreground actors can pivot at the waist without rotating their
            // planted shoes. Local-space corrections keep depth and colour in sync.
            s.vertexShader=s.vertexShader.replace('#include <project_vertex>', `
float stance=floor(aWalk.x);
if(stance>0.) {
  float pivot=(stance-64.)/90.;
  float t=pivot*smoothstep(.64,1.34,position.y);
  float ca=cos(t), sa=sin(t);
  transformed.xz=mat2(ca,sa,-sa,ca)*transformed.xz;
}
float shoes=floor(fract(aWalk.w)*65536.);
if(shoes>0. && position.y<.85){
  float side=sign(position.x);
  float lift=floor(shoes/4096.)-8.;
  vec2 stepOffset=vec2(mod(shoes,64.),mod(floor(shoes/64.),64.))-32.;
  float weight=1.-smoothstep(.16,.85,position.y);
  transformed.xz+=side*weight*stepOffset/96.;
  transformed.y+=weight*max(0.,side*lift)*.008;
}
#include <project_vertex>`)
          }
          if (!depth) {
            const rough=close ? 'mix(mix(mix(.69,.86,hairMask),.86+.07*eyeCoat,skinMask),.93,knitMask)' : '.76';
            s.fragmentShader = FABRIC + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(vCloth.a>20.)diffuseColor=vec4(fabric(),1.);'+(close?portraitFragment:'')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vCloth.a>20.?.93:'+rough+';')
            if(close) s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
              material.specularColorBlended*=1.-.64*skinMask-.76*hairMask;`).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
              if (!gl_FrontFacing && skinMask>.7) normal=-normal;`)
          }
        }
        m.customProgramCacheKey = () => 'crowd' + (depth ? 1 : 0) + (wear ? p.wear.steps+'x'+p.wear.rows : '')+(close?'face':''); return m }
      const m = new THREE.InstancedMesh(g, mk(false), max); m.customDepthMaterial = mk(true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = l === 0; m.renderOrder = 12; m.count = 0; m.userData = { w, c, act, identity }; return m })
  }
  alternate(actor) { return this.rigOffset && (actor.face||0)%2===1 }
  begin() { for (const m of this.meshes) m.count = 0 }
  /** still: 0 walks, 1 holds `pose` (see build_people.py; fractions blend two neighbours) */
  add(lod, matrix, phase, still, cloth, pose = 0, umbrella = false, actor, time) { const m = this.meshes[Math.min(lod, this.meshes.length - 1)], i = m.count; if (i >= m.instanceMatrix.count) return; m.setMatrixAt(i, matrix)
    if(lod<2 && (actor.shop || actor.link!=null)) {
      const dt=time-actor.poseTime
      actor.poseTime=time
      if(!(dt>=0 && dt<.3)) {actor.plant=still;actor.hold=pose}
      else {
        actor.plant+=Math.max(-dt*5.5,Math.min(dt*5.5,still-actor.plant))
        if(still) actor.hold+=(pose-actor.hold)*Math.min(1,dt*12)
      }
      still=actor.plant
      pose=actor.hold
    }
    const offset=pose!==9 && this.alternate(actor)?this.rigOffset:0
    // Keep the vertex attribute count unchanged. Only the fractional gait
    // phase and the integer animation row are read by the skinning shader.
    const chest=lod<2 && !actor.carry && actor.chest ? 64+Math.round(Math.max(-.69,Math.min(.69,actor.chest))*90) : 0
    const seated=pose===9 && actor.drop ? 9+(actor.drop.offer||0) : pose
    m.userData.w.setXYZW(i,chest+phase%1,still,seated,offset+(umbrella?this.rainOffset:0)+(actor.shoes||0))
    m.userData.c.setXYZW(i,cloth.r,cloth.g,cloth.b,actor.look||0)
    if(m.userData.act) {
      const id=this.p.extras ? actor.face||0 : 0
      const cap=pose!==9 && id>0 && (id%5===1 || id%13===0)
      const seed=id*7.31+actor.size*145+(actor.who||0)*2.7
      const speaking=!!actor.mouth
      const listening=actor.listener>0
      // Quick changes of fixation between words, with shorter breaks for listeners.
      const period=(speaking?2.16:3.72)+(seed%1)*.52
      const beatAt=(time+seed)%period
      const away=Math.min(1,beatAt*12,Math.max(0,((speaking?.47:.29)-beatAt)*12))
      const x=(actor.gaze||0)*(1-away)+away*(seed%2>1?-4:4)
      const jaw=speaking ? actor.mouth() : 0
      // Each listener acknowledges a phrase at their own pace. The nod
      // starts after eye contact and releases before the next speaker.
      const style=(seed*.718)%1
      const blink=Math.max(0,1-Math.abs((time+seed)%(2.78+style*2.35)-.12)/.095)
      const elapsed=listening ? (actor.listenFor??actor.listener)-actor.listener : 0
      const beat=(elapsed-.21-.28*style)/(.41+.23*style)
      const response=listening ? Math.max(0,1-Math.abs(beat-.6)*1.31) : 0
      const lift=Math.min(.91,.70*jaw+.49*response+(actor.notice>1.3?.24:0))
      const dt=time-actor.expressionAt
      actor.expression=dt>=0 && dt<.25 ? actor.expression+(lift-actor.expression)*Math.min(1,dt*10) : lift
      actor.expressionAt=time
      m.userData.identity.setXYZW(i,id,x,-away*1.9,(cap?1:0)+actor.expression)
      const nod=.012*Math.sin(time*(1.9+.68*style)+seed)+.035*(actor.syllable??jaw)+
        (beat>0 && beat<1 ? (.06+.046*style)*Math.sin(beat*6.283)*Math.sin(beat*Math.PI) : 0)
      m.userData.act.setXYZW(i,jaw,blink,nod,actor.mouth?.width?.()||0)
    }
    m.count++ }
  end() { for (const m of this.meshes) { m.visible = m.count > 0; if (m.count) { for (const a of [m.instanceMatrix, m.userData.w, m.userData.c, m.userData.act, m.userData.identity]) {
      if(!a)continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, a.itemSize * m.count);
      a.needsUpdate = true;
    } } } }
}
