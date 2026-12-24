// People: real bodies (MakeHuman, CC0) with skin weights and a baked walking cycle.
import * as THREE from 'three'

const POSES = 9 // stand, wave 1-2, stand, talk 4-5, sit 6, drink 7, phone 8
import { bitmap } from './surface.js'
const at = f => new URL('../assets/people/' + f, import.meta.url).href
export async function loadPerson(name) {
  const [buf, map] = await Promise.all([fetch(at(name + '.json')).then(r => { if (!r.ok) throw new Error(name); return r.json() }).then(j => { const s = atob(j.base64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return u.buffer }), bitmap('people/' + name + '.webp', false).then(b => { const t = new THREE.Texture(b); t.needsUpdate = true; return t })])
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), A = {}
  const T = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }
  for (const [k, [o, t, c]] of Object.entries(head.arrays)) A[k] = new T[t](buf, 4 + n + o, c)
  // the fourth number of each position is how much the person's own cloth colour shows
  const V = A.pos.length / 4, pos = new Float32Array(V * 3), tint = new Float32Array(V)
  for (let i = 0; i < V; i++) { for (let a = 0; a < 3; a++) pos[i * 3 + a] = A.pos[i * 4 + a] / 8192; tint[i] = A.pos[i * 4 + 3] / 255 }
  const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(A.nrm, 4, true), uv: new THREE.BufferAttribute(A.uv, 2, true), aTint: new THREE.BufferAttribute(tint, 1), skinIndex: new THREE.BufferAttribute(A.bone, 4), skinWeight: new THREE.BufferAttribute(A.wgt, 4, true) }
  let o = 0; const lods = head.lods.map(c => { const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(new THREE.BufferAttribute(A.idx.subarray(o, o += c), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); return g })
  return { ...head, map, lods, anim: A.anim }
}

/** A crowd that shares one body: every copy walks at its own point of the cycle. */
export class Crowd {
  constructor(p, max) {
    this.p = p; const rows = p.frames + POSES, B = p.anim.length / 12 / rows, data = new Float32Array(B * 3 * rows * 4); data.set(p.anim)
    const tex = new THREE.DataTexture(data, B * 3, rows, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true
    this.meshes = p.lods.map((g0, l) => {
      const g = g0.clone(); g.boundingSphere = g0.boundingSphere; const w = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); w.setUsage(THREE.DynamicDrawUsage); c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWalk', w); g.setAttribute('aCloth', c)
      const mk = depth => { const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: p.map, alphaTest: .4 }) : new THREE.MeshStandardMaterial({ map: p.map, roughness: .82, alphaTest: .4, side: THREE.DoubleSide })
        m.onBeforeCompile = s => { s.uniforms.tBones = { value: tex }
          s.vertexShader = `uniform sampler2D tBones;attribute vec4 aWalk;attribute vec3 aCloth;attribute float aTint;attribute vec4 skinIndex,skinWeight;varying vec4 vCloth;
mat4 bone(float i,int f){int x=int(i)*3;vec4 a=texelFetch(tBones,ivec2(x,f),0),b=texelFetch(tBones,ivec2(x+1,f),0),c=texelFetch(tBones,ivec2(x+2,f),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
mat4 pose(int f){return bone(skinIndex.x,f)*skinWeight.x+bone(skinIndex.y,f)*skinWeight.y+bone(skinIndex.z,f)*skinWeight.z+bone(skinIndex.w,f)*skinWeight.w;}\n` + s.vertexShader
          const sk = `float N=${p.frames}.;float ff=fract(aWalk.x)*N;int f0=int(ff);mat4 S=pose(f0)*(1.-fract(ff))+pose(int(mod(float(f0+1),N)))*fract(ff);S=S*(1.-aWalk.y)+(pose(int(N)+int(aWalk.z))*(1.-fract(aWalk.z))+pose(int(N)+int(ceil(aWalk.z)))*fract(aWalk.z))*aWalk.y;`
          s.vertexShader = depth ? s.vertexShader.replace('#include <begin_vertex>', sk + 'vec3 transformed=(S*vec4(position,1.)).xyz;') : s.vertexShader.replace('#include <beginnormal_vertex>', sk + 'vec3 objectNormal=mat3(S)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(S*vec4(position,1.)).xyz;vCloth=vec4(aCloth,aTint);')
          if (!depth) s.fragmentShader = 'varying vec4 vCloth;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
if(vCloth.a>.5&&vCloth.a<.6){ // shirt and trousers share a picture: the grey part is the shirt
  vec3 k=diffuseColor.rgb;float hi=max(k.r,max(k.g,k.b)),sa=(hi-min(k.r,min(k.g,k.b)))/max(hi,.001),h=fract(dot(vCloth.rgb,vec3(17.3,31.7,53.1))),lu=dot(k,vec3(.3,.5,.2));
  vec3 leg=h<.3?lu*vec3(.30,.31,.35):h<.48?lu*vec3(1.75,1.45,1.05):h<.7?k*.42:h<.8?lu*vec3(.9,.92,.95):k;
  diffuseColor.rgb=mix(k*vCloth.rgb*1.45,leg,smoothstep(.13,.24,sa));
}else diffuseColor.rgb*=mix(vec3(1.),vCloth.rgb,vCloth.a);`) }
        return m }
      const m = new THREE.InstancedMesh(g, mk(false), max); m.customDepthMaterial = mk(true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = l === 0; m.renderOrder = 12; m.count = 0; m.userData = { w, c }; return m })
  }
  begin() { for (const m of this.meshes) m.count = 0 }
  /** still: 0 walks, 1 holds `pose` (see build_people.py; fractions blend two neighbours) */
  add(lod, matrix, phase, still, cloth, pose = 0) { const m = this.meshes[Math.min(lod, this.meshes.length - 1)], i = m.count; if (i >= m.instanceMatrix.count) return; m.setMatrixAt(i, matrix); m.userData.w.setXYZW(i, phase, still, pose, 0); m.userData.c.setXYZ(i, cloth.r, cloth.g, cloth.b); m.count++ }
  end() { for (const m of this.meshes) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = m.userData.w.needsUpdate = m.userData.c.needsUpdate = true } } }
}
