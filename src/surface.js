// Materials made from pictures: colour with roughness in its alpha, and a normal map. Texture coordinates are in metres.
import * as THREE from 'three';
import { grab } from './kit.js';
import { PHONE, THRIFT } from './device.js';
const SIDE = [PHONE ? 1024 : 0, 512, 256][THRIFT]; // phones get pictures of half the size: a quarter of the memory
const cache = new Map(); export const waiting = [], later = [];
const at = f => new URL('../assets/' + f, import.meta.url).href, OPT = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
/** Decodes a picture away from the main thread. */
export async function bitmap(file, flip = true) { const r = await grab(at(file)), b = await r.blob(), half = SIDE && !file.startsWith('small/') && !file.startsWith('people/rider') && file !== 'sky.webp' ? { resizeWidth: file==='daylight.webp' ? 2076 : file.startsWith('people/') ? SIDE * .75 : SIDE, resizeQuality: 'high' } : {}; return createImageBitmap(b, flip ? { ...OPT, ...half } : { ...OPT, ...half, imageOrientation: 'none' }).catch(() => new Promise((y, n) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); const k = half.resizeWidth ? Math.min(1, half.resizeWidth / i.width) : 1; c.width = i.width * k; c.height = i.height * k; const g = c.getContext('2d'); if (flip) { g.translate(0, c.height); g.scale(1, -1); } g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(i.src); y(c); }; i.onerror = n; i.src = URL.createObjectURL(b); })); }
export function fill(t, img) { t.flipY = false; t.dispose(); t.image = img; t.needsUpdate = true; }
/** A picture that appears small at once and is replaced by the full one later. */
export function picture(file, srgb) {
  let t = cache.get(file); if (t) return t; t = new THREE.Texture(); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.twins = []; cache.set(file, t);
  const set = q => { for (const c of [t, ...t.twins]) { c.dispose(); c.flipY = false; } t.image = q; if (!t.twins.length && q.close) t.onUpdate = () => { q.close(); t.onUpdate = null; }; for (const c of [t, ...t.twins]) c.needsUpdate = true; }; waiting.push(bitmap('small/' + file).then(set)); later.push([file, set]); return t;
}
/** Fetches the full pictures two at a time and hands them to the card one per call of the returned function. */
export function stream(max) {
  const ready = [], q = later.splice(0).filter(l => max > 1 || ORDER(l[0]) < 9).sort((a, b) => ORDER(a[0]) - ORDER(b[0])); let live = 0; const more = () => { while (live < 2 && q.length) { const [f, set] = q.shift(); live++; bitmap('tex/' + f).then(b => ready.push([set, b])).catch(() => 0).finally(() => { live--; more(); }); } }; if (max > 0) more(); return () => { const r = ready.shift(); if (r) r[0](r[1]); return q.length + live + ready.length; };
}
const FIRST = ['asphalt', 'cement', 'plaster', 'peel', 'slabs', 'setts', 'shops', 'esplanade', 'leaves'], ORDER = f => { const i = FIRST.findIndex(k => f.startsWith(k)); return i < 0 ? 9 : i; };
/** The same picture with its own repeat. */
export function twin(file, srgb) { const p = picture(file, srgb), c = p.clone(); p.twins.push(c); return c; }
/** size: how many metres one picture covers. flood: how strongly lamps light it at night. macro: slow change of tone over the whole surface. */
export function surface(name, size, { night, flood = 0, macro = .16, rough = 1, bump = 1, ...o } = {}) {
  const c = picture(name + '_c.webp', true), n = picture(name + '_n.webp'); c.repeat.set(1 / size, 1 / size); n.repeat.set(1 / size, 1 / size);
  const m = new THREE.MeshStandardMaterial({ map: c, normalMap: n, normalScale: new THREE.Vector2(bump, bump), ...o });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = night || { value: 0 }; s.uniforms.uK = { value: new THREE.Vector3(macro, rough, flood) }; s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      {vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      #ifdef USE_BATCHING
        wq=batchingMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;}`);
    s.fragmentShader = `varying vec3 vWp;uniform float uNight;uniform vec3 uK;float texR;
      float sh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float sn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+1.),f.x),f.y),f.z);}
      \n` + s.fragmentShader.replace('#include <map_fragment>', `vec4 tq=texture2D(map,vMapUv);texR=tq.a;diffuseColor.rgb*=tq.rgb;diffuseColor.rgb*=1.+uK.x*(sn(vWp*.13)+.6*sn(vWp*vec3(.6,.09,.6))-.8);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(texR*uK.y,.04,1.);`)
      .replace('#include <emissivemap_fragment>', flood ? `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.70,.40)*uNight*uK.z*(.35+.9*exp(-mod(vWp.y,56.)*.045));` : '');
  };
  m.customProgramCacheKey = () => 'surface' + !!flood; return m;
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
  add(mat, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, keep) { if (!keep) g = metric(g); else if (g.index) g = g.toNonIndexed(); g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), ONE)); g.computeBoundingSphere(); const b = this.m[mat + (g.boundingSphere.radius < 1.5 || g.userData.fine ? '~' : '')] ||= { p: [], n: [], u: [] }; for (const [k, a] of [['p', 'position'], ['n', 'normal'], ['u', 'uv']]) for (const v of g.attributes[a].array) b[k].push(v); return this; }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx); }
  geos() { return this.g ||= Object.fromEntries(Object.entries(this.m).map(([k, b]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); return [k, g]; })); }
  /** Places copies at the given matrices. Small parts become separate meshes, which the city leaves out from afar. */
  put(group, mats, list) { const o = [], one = !list; for (const [k, g] of Object.entries(this.geos())) { let m; const fine = k.endsWith('~'), mat = mats[fine ? k.slice(0, -1) : k]; if (one) m = new THREE.Mesh(g, mat); else { m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); } m.castShadow = m.receiveShadow = true; m.renderOrder = 10; if (fine) m.userData.fine = true; group.add(m); o.push(m); } return o; }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
