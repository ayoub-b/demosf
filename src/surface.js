// Materials made from pictures: colour with roughness in its alpha, and a normal map. Texture coordinates are in metres.
import * as THREE from 'three';
const loader = new THREE.TextureLoader(), cache = new Map(), twins = new Map(); export const waiting = [];
export function picture(file, srgb) { let t = cache.get(file); if (t) return t; let done; waiting.push(new Promise((y, n) => { t = loader.load(new URL('../assets/tex/' + file, import.meta.url).href, q => { for (const c of twins.get(file) || []) c.needsUpdate = true; y(q); }, undefined, () => n(new Error(file))); })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(file, t); return t; }
/** The same picture with its own repeat. */
export function twin(file, srgb) { const c = picture(file, srgb).clone(); if (!twins.has(file)) twins.set(file, []); twins.get(file).push(c); return c; }
/** size: how many metres one picture covers. flood: how strongly lamps light it at night. macro: slow change of tone over the whole surface. */
export function surface(name, size, { night, flood = 0, macro = .16, rough = 1, bump = 1, ...o } = {}) {
  const c = picture(name + '_c.webp', true), n = picture(name + '_n.webp'); c.repeat.set(1 / size, 1 / size); n.repeat.set(1 / size, 1 / size);
  const m = new THREE.MeshStandardMaterial({ map: c, normalMap: n, normalScale: new THREE.Vector2(bump, bump), ...o });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = night || { value: 0 }; s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      {vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;}`);
    s.fragmentShader = `varying vec3 vWp;uniform float uNight;float texR;
      float sh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float sn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+1.),f.x),f.y),f.z);}
      \n` + s.fragmentShader.replace('#include <map_fragment>', `vec4 tq=texture2D(map,vMapUv);texR=tq.a;diffuseColor.rgb*=tq.rgb;diffuseColor.rgb*=1.+${macro.toFixed(2)}*(sn(vWp*.13)+.6*sn(vWp*vec3(.6,.09,.6))-.8);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(texR*${rough.toFixed(2)},.04,1.);`)
      .replace('#include <emissivemap_fragment>', flood ? `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.70,.40)*uNight*${flood.toFixed(2)}*(.35+.9*exp(-mod(vWp.y,56.)*.045));` : '');
  };
  m.customProgramCacheKey = () => ['surface', macro, rough, flood].join(); return m;
}

/** Texture coordinates in metres, read off the shape itself. Call before turning the shape. */
export function metric(g) {
  g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, uv = new Float32Array(P.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c); const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z); for (let k = i; k < i + 3; k++) { const X = P.getX(k), Y = P.getY(k), Z = P.getZ(k); uv[k * 2] = x > y && x > z ? Z : X; uv[k * 2 + 1] = y > x && y > z ? Z : Y; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
/** Shapes sorted by material, joined into one mesh each. */
export class Parts {
  constructor() { this.m = {}; }
  add(mat, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, keep) { if (!keep) g = metric(g); else if (g.index) g = g.toNonIndexed(); g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), ONE)); const b = this.m[mat] ||= { p: [], n: [], u: [] }; for (const [k, a] of [['p', 'position'], ['n', 'normal'], ['u', 'uv']]) for (const v of g.attributes[a].array) b[k].push(v); return this; }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx); }
  geos() { return this.g ||= Object.fromEntries(Object.entries(this.m).map(([k, b]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); return [k, g]; })); }
  /** Places copies at the given matrices. */
  put(group, mats, list) { const o = [], one = !list; for (const [k, g] of Object.entries(this.geos())) { let m; if (one) m = new THREE.Mesh(g, mats[k]); else { m = new THREE.InstancedMesh(g, mats[k], list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); } m.castShadow = m.receiveShadow = true; m.renderOrder = 10; group.add(m); o.push(m); } return o; }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
