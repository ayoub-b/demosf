// People: real bodies (MakeHuman, CC0) with skin weights and a baked walking cycle.
import * as THREE from 'three'

const POSES = 9 // stand, wave 1-2, stand, talk 4-5, sit 6, drink 7, phone 8; made here from 6: ride 9
import { bitmap } from './surface.js'
import { grab } from './kit.js'
const at = f => new URL('../assets/people/' + f, import.meta.url).href
const unpack = j => { const s = atob(j.base64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const n = new DataView(u.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(u.buffer, 4, n))), A = {}, T = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }; for (const [k, [o, t, c]] of Object.entries(head.arrays)) A[k] = new T[t](u.buffer, 4 + n + o, c); return [head, A] }
/** Clothes simulated in Blender (scripts/blender/cloth.py): for every step of a cycle, how far each point strays from where the bones alone would put it. */
export async function loadCloth(name) {
  const [head, A] = unpack(await grab(at(name + '-cloth.json')).then(r => r.json())), W = 1024, n = A.stray.length / 3 / head.steps, rows = 7, d = new Uint8Array(W * rows * head.steps * 2 * 4)
  for (let s = 0; s < head.steps; s++) for (let i = 0; i < n; i++) for (const [k, a] of [[0, A.stray], [1, A.dir]]) { const o = (((s * 2 + k) * rows + Math.floor(i / W)) * W + i % W) * 4, q = (s * n + i) * 3; for (let c = 0; c < 3; c++) d[o + c] = a[q + c] + 128 }
  const t = new THREE.DataTexture(d, W, rows * head.steps * 2); t.needsUpdate = true; return { ...head, ...A, tex: t, rows, n }
}
/** Shader lines that read it. phase: GLSL for the place in the cycle, 0 to 1; amount: how much of it shows. */
export const clothGLSL = (c, phase, amount = '1.') => `{int ci=int(aRef),cc=ci%1024,cr=ci/1024;float cp=fract(${phase})*${c.steps}.;int c0=int(cp),c1=(c0+1)%${c.steps};float ck=fract(cp);
  vec3 cd=mix(texelFetch(tCloth,ivec2(cc,c0*${c.rows * 2}+cr),0).xyz,texelFetch(tCloth,ivec2(cc,c1*${c.rows * 2}+cr),0).xyz,ck),cn=mix(texelFetch(tCloth,ivec2(cc,c0*${c.rows * 2}+${c.rows}+cr),0).xyz,texelFetch(tCloth,ivec2(cc,c1*${c.rows * 2}+${c.rows}+cr),0).xyz,ck);
  strayed=(cd*255.-128.)*uLim*(${amount});facing=normalize(cn*255.-128.);}`
export async function loadPerson(name) {
  const [buf, map] = await Promise.all([grab(at(name + '.json')).then(r => r.json()).then(j => { const s = atob(j.base64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return u.buffer }), bitmap('people/' + name + '.webp', false).then(b => { const t = new THREE.Texture(b); t.needsUpdate = true; if (b.close) t.onUpdate = () => { b.close(); t.onUpdate = null }; return t })])
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), A = {}
  const T = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }
  for (const [k, [o, t, c]] of Object.entries(head.arrays)) A[k] = new T[t](buf, 4 + n + o, c)
  // the fourth number of each position is how much the person's own cloth colour shows
  const V = A.pos.length / 4, pos = new Float32Array(V * 3), tint = new Float32Array(V)
  for (let i = 0; i < V; i++) { for (let a = 0; a < 3; a++) pos[i * 3 + a] = A.pos[i * 4 + a] / 8192; tint[i] = A.pos[i * 4 + 3] / 255 }
  const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(A.nrm, 4, true), uv: new THREE.BufferAttribute(A.uv, 2, true), aTint: new THREE.BufferAttribute(tint, 1), skinIndex: new THREE.BufferAttribute(A.bone, 4), skinWeight: new THREE.BufferAttribute(A.wgt, 4, true) }
  const wear = await loadCloth(name).catch(() => null); if (wear?.ids) { const ref = new Float32Array(V).fill(-1); wear.ids.forEach((v, i) => { ref[v] = i }); attrs.aRef = new THREE.BufferAttribute(ref, 1) }
  let o = 0; const lods = head.lods.map(c => { const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(new THREE.BufferAttribute(A.idx.subarray(o, o += c), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); return g })
  return { ...head, map, lods, wear: wear?.ids && wear, anim: A.anim }
}

/** Seated with both hands on the bars of a moped: the seated pose with its arms laid anew. wrist: where the right one goes. */
function riding(p, a, row, B, wrist, umbrella = false) {
  const W = B * 12, out = a.slice(row * W, row * W + W), V = (x, y, z) => new THREE.Vector3(x, y, z), J = i => V(...p.joints[i]), ix = n => p.bones.indexOf(n), put = (i, q, at) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, t = at.clone().sub(J(i).applyQuaternion(q)), o = i * 12; for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[o + r * 4 + c] = m[c * 4 + r]; out[o + r * 4 + 3] = t.getComponent(r) } }
  for (const [s, k] of [['L', Math.sign(p.joints[ix('uarmL')][0])], ['R', Math.sign(p.joints[ix('uarmR')][0])]]) {
    if (umbrella && s==='L') continue
    const u = ix('uarm' + s), f = ix('farm' + s), h = ix('hand' + s), o = u * 12, j = J(u), S = V(0, 0, 0); for (let r = 0; r < 3; r++) S.setComponent(r, out[o + r * 4] * j.x + out[o + r * 4 + 1] * j.y + out[o + r * 4 + 2] * j.z + out[o + r * 4 + 3])
    const T = V(wrist[0] * k, wrist[1], wrist[2]), ua = J(f).sub(j), fa = J(h).sub(J(f)), l1 = ua.length(), l2 = fa.length(), d = T.clone().sub(S), L = Math.min(d.length(), (l1 + l2) * .995); d.normalize(); T.copy(S).addScaledVector(d, L)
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
  }else if(g<.5){vec2 q=vec2(a*2.2+floor(p.y*16.)*.5,p.y*16.),c=fract(q)-.5;float r=length(c),t=atan(c.y,c.x);k=mix(k,lu>.3?vec3(.30,.05,.07):vec3(.60,.52,.40),smoothstep(.02,-.02,r-.20-.07*cos(t*5.))*.75);k=mix(k,vec3(.55,.40,.08),smoothstep(.02,-.02,r-.06));}
  return k*(1.+wv)*(.94+.10*sin(p.y*7.+p.x*5.+g*20.)*.5);
}
`
/** A crowd that shares one body: every copy walks at its own point of the cycle. */
export class Crowd {
  constructor(p, max) {
    this.p = p; const B = p.anim.length / 12 / (p.frames + POSES), rows = p.frames + POSES + 1, data = new Float32Array(B * 3 * rows * 8), seat = p.frames + 6; data.set(p.anim); data.set(riding(p, p.anim, seat, B, [.30, .72, -.33]), (rows - 1) * B * 12)
    { const h = p.bones.indexOf('head'), o = (seat * B + h) * 12, j = p.joints[h]; this.skull = [1, 2].map(r => p.anim[o + r * 4] * j[0] + p.anim[o + r * 4 + 1] * j[1] + p.anim[o + r * 4 + 2] * j[2] + p.anim[o + r * 4 + 3]) } // where a helmet goes
    // Sample one wrist in each pose once. A bag can then follow the hand
    // while hanging vertically, even as the arm swings through the walk.
    const hand=p.bones.indexOf('handR'), joint=p.joints[hand]
    this.wrist = new Float32Array((rows-1)*3)
    for (let frame=0; frame<rows-1; frame++) for(let axis=0;axis<3;axis++) {
      const o=(frame*B+hand)*12+axis*4
      this.wrist[frame*3+axis]=p.anim[o]*joint[0]+p.anim[o+1]*joint[1]+p.anim[o+2]*joint[2]+p.anim[o+3]
    }
    // Bake a second walk cycle with the wrist on the umbrella handle.
    // The animation lookup shifts by a row offset, with no extra bone fetches.
    this.rainOffset = rows
    this.handSide = Math.sign(p.joints[p.bones.indexOf('uarmR')][0])
    for (let frame=0; frame<rows-1; frame++) {
      data.set(riding(p,p.anim,frame,B,[.19,1.27,-.23],true), (rows+frame)*B*12)
    }
    const tex = new THREE.DataTexture(data, B * 3, rows*2, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true
    this.meshes = p.lods.map((g0, l) => {
      const wear = p.wear && l < 2, g = g0.clone(); g.boundingSphere = g0.boundingSphere; const w = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); w.setUsage(THREE.DynamicDrawUsage); c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWalk', w); g.setAttribute('aCloth', c)
      const mk = depth => { const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: p.map, alphaTest: .4 }) : new THREE.MeshStandardMaterial({ map: p.map, roughness: .82, alphaTest: .4, side: THREE.DoubleSide })
        m.onBeforeCompile = s => { s.uniforms.tBones = { value: tex }; if (wear) { s.uniforms.tCloth = { value: p.wear.tex }; s.uniforms.uLim = { value: p.wear.lim / 127 } }
          s.vertexShader = `uniform sampler2D tBones;attribute vec4 aWalk;attribute vec3 aCloth;attribute float aTint;attribute vec4 skinIndex,skinWeight;flat varying vec4 vCloth;varying vec3 vRest;${wear ? 'uniform sampler2D tCloth;uniform float uLim;attribute float aRef;' : ''}vec3 strayed,facing;
mat4 bone(float i,int f){f+=int(aWalk.w);int x=int(i)*3;vec4 a=texelFetch(tBones,ivec2(x,f),0),b=texelFetch(tBones,ivec2(x+1,f),0),c=texelFetch(tBones,ivec2(x+2,f),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
mat4 pose(int f){return bone(skinIndex.x,f)*skinWeight.x+bone(skinIndex.y,f)*skinWeight.y+bone(skinIndex.z,f)*skinWeight.z+bone(skinIndex.w,f)*skinWeight.w;}\n` + s.vertexShader
          const sk = `float N=${p.frames}.;float ff=fract(aWalk.x)*N;int f0=int(ff);mat4 S=pose(f0)*(1.-fract(ff))+pose(int(mod(float(f0+1),N)))*fract(ff);S=S*(1.-aWalk.y)+(pose(int(N)+int(aWalk.z))*(1.-fract(aWalk.z))+pose(int(N)+int(ceil(aWalk.z)))*fract(aWalk.z))*aWalk.y;strayed=vec3(0.);facing=vec3(0.);${wear ? `if(aRef>-.5&&aWalk.y<.99)${clothGLSL(p.wear, 'aWalk.x', '1.-aWalk.y')}` : ''}`
          s.vertexShader = depth ? s.vertexShader.replace('#include <begin_vertex>', sk + 'vec3 transformed=(S*vec4(position+strayed,1.)).xyz;') : s.vertexShader.replace('#include <beginnormal_vertex>', sk + 'vec3 objectNormal=mat3(S)*(dot(facing,facing)>.1?mix(normal,facing,1.-aWalk.y):normal);').replace('#include <begin_vertex>', 'vec3 transformed=(S*vec4(position+strayed,1.)).xyz;vCloth=vec4(aCloth,floor(aTint*255.+.5));vRest=position;')
          if (!depth) s.fragmentShader = FABRIC + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(vCloth.a>20.)diffuseColor=vec4(fabric(),1.);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vCloth.a>20.?.93:vMapUv.x<.66?.52:vMapUv.y>.5&&vMapUv.x<.84?.42:.6;') }
        m.customProgramCacheKey = () => 'crowd' + (depth ? 1 : 0) + (wear ? p.wear.steps : ''); return m }
      const m = new THREE.InstancedMesh(g, mk(false), max); m.customDepthMaterial = mk(true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = l === 0; m.renderOrder = 12; m.count = 0; m.userData = { w, c }; return m })
  }
  begin() { for (const m of this.meshes) m.count = 0 }
  /** still: 0 walks, 1 holds `pose` (see build_people.py; fractions blend two neighbours) */
  add(lod, matrix, phase, still, cloth, pose = 0, umbrella = false) { const m = this.meshes[Math.min(lod, this.meshes.length - 1)], i = m.count; if (i >= m.instanceMatrix.count) return; m.setMatrixAt(i, matrix); m.userData.w.setXYZW(i, phase, still, pose, umbrella ? this.rainOffset : 0); m.userData.c.setXYZ(i, cloth.r, cloth.g, cloth.b); m.count++ }
  end() { for (const m of this.meshes) { m.visible = m.count > 0; if (m.count) { for (const a of [m.instanceMatrix, m.userData.w, m.userData.c]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, a.itemSize * m.count);
      a.needsUpdate = true;
    } } } }
}
