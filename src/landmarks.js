// The places people come to see, modelled by hand on their real footprints. Sizes in metres; angles follow the mapped outlines.
import * as THREE from 'three';
import { Shape, paint, gather } from './kit.js';
import { groundMat } from './ground.js';
import { buildMosque, slab, strip, rect, move, hip as greenHip, arch as horseshoe, spandrel, column } from './mosque.js';
import { Parts, surface, picture, twin } from './surface.js';
import { buildCivic } from './civic.js';
import { buildAnfa } from './anfa.js';
import { insideRings, seeded } from './city.js';
const D = Math.PI / 180;

/** Painted tiles and carved stone, drawn once on a canvas. */
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function star(g, x, y, r, n = 8, k = .54) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
/** Weathered render over a plain material: picture, grain and rain marks taken from the place in the world. */
function weather(m) {
  const inner = m.onBeforeCompile, key = m.customProgramCacheKey(), C = { value: picture('plaster_c.webp', true) }, N = { value: picture('plaster_n.webp') };
  m.onBeforeCompile = (q, r) => { inner.call(m, q, r); q.uniforms.tWc = C; q.uniforms.tWn = N; q.vertexShader = 'varying vec3 vQ,vQn;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{mat4 o=modelMatrix;\n#ifdef USE_INSTANCING\no=modelMatrix*instanceMatrix;\n#endif\nvQ=(o*vec4(transformed,1.)).xyz;vQn=mat3(o)*objectNormal;}');
    q.fragmentShader = `varying vec3 vQ,vQn;uniform sampler2D tWc,tWn;float wh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+1.),f.x),f.y);}\n` + q.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{vec3 a=abs(vQn);bool up=a.y>max(a.x,a.z);vec2 w=up?vQ.xz:vec2(a.x>a.z?vQ.z:vQ.x,vQ.y);diffuseColor.rgb*=texture2D(tWc,w/4.).rgb/.86;diffuseColor.rgb*=.84+.26*wn(w*.3);if(!up)diffuseColor.rgb*=1.-.34*smoothstep(.35,.75,wn(vec2(w.x*2.1,w.y*.10))*wn(vec2(w.x*6.,w.y*.2)+9.)*1.6);}'); };
  m.customProgramCacheKey = () => key + 'weather'; return m;
}
const textures = () => ({
  tiles: tex(128, 128, (g, w, h) => { g.fillStyle = '#14674a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0); q.addColorStop(0, '#0c4a35'); q.addColorStop(.5, '#2a9670'); q.addColorStop(1, '#0c4a35'); g.fillStyle = q; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = 'rgba(0,30,20,.35)'; for (let j = 0; j < 4; j++) g.fillRect(0, j * 32, w, 4); }),
  stained: tex(256, 512, (g, w, h) => { const r = seeded(4), cs = ['#7a1f22', '#1c3f78', '#b98a26', '#1e5b3c', '#5a2a66', '#21466a']; g.fillStyle = '#0c0d10'; g.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { g.fillStyle = cs[Math.floor(r() * 6)]; g.globalAlpha = .55 + r() * .4; g.beginPath(); const x = i * 32, y = j * 32, d = (i + j) % 2; g.moveTo(x + 3, y + 3); g.lineTo(x + 29, y + 3 + d * 6); g.lineTo(x + 29 - d * 5, y + 29); g.lineTo(x + 3, y + 29); g.fill(); } g.globalAlpha = 1; }),
  lattice: tex(256, 256, (g, w, h) => { g.fillStyle = '#23323a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f3efe5'; g.lineWidth = 13; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { star(g, 64 + i * 128, 64 + j * 128, 62, 8, .6); g.stroke(); } for (let i = 0; i < 3; i++) { g.strokeRect(i * 128 - 24, -20, 48, 300); g.strokeRect(-20, i * 128 - 24, 300, 48); } }),
  clock: tex(256, 256, (g, w) => { g.fillStyle = '#f7f3e8'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.strokeStyle = '#1d2b3a'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill(); g.stroke(); g.lineWidth = 9; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); } g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(84, 96); g.lineTo(128, 128); g.lineTo(186, 84); g.stroke(); }) });

export function buildLandmarks(scene, city, time, night) {
  const T = textures(), root = new THREE.Group(); scene.add(root); const mats = {};
  const std = (k, o) => mats[k] ||= new THREE.MeshStandardMaterial({ roughness: .82, ...o });
  const stone = weather(std('stone', { color: '#d9c9ab' })), white = weather(std('white', { color: '#ece7dc' })), tile = std('tile', { map: T.tiles, roughness: .62, envMapIntensity: .5 }), glass = std('glass', { color: '#33505c', roughness: .08, metalness: .3 }), painted = weather(paint()), ochre = weather(std('ochre', { color: '#e0b884' }));
  const site = (x, z, deg) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -deg * D; root.add(g); return g; };
  const mesh = (g, geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; m.renderOrder = 10; g.add(m); return m; };
  /** A box whose sides repeat a picture `uw` metres wide and `uh` high (0: stretched once). */
  const clad = (g, w, h, d, map, x, y, z, uw, uh = 0, top = stone) => {
    const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 2, L = f < 2 ? d : w; if (f === 2 || f === 3) continue; uv.setXY(i, uv.getX(i) * (uw ? Math.max(1, Math.round(L / uw)) : 1), uv.getY(i) * (uh ? Math.max(1, Math.round(h / uh)) : 1)); }
    const m = map.isMaterial ? map : std(map.uuid, { map }); return mesh(g, geo, [m, m, top, top, m, m], x, y + h / 2, z);
  };
  /** Hipped roof of glazed tiles. */
  const hip = (g, w, d, h, x, y, z, inset = .32) => {
    const a = w / 2, b = d / 2, r = Math.max(0, a - b * (inset * 3)), P = [[-a, 0, b], [a, 0, b], [r, h, 0], [-r, h, 0], [a, 0, -b], [-a, 0, -b]], F = [[0, 1, 2, 3], [4, 5, 3, 2], [1, 4, 2], [5, 0, 3]], p = [], uv = [], ix = [];
    for (const f of F) { const s = p.length / 3, long = f.length === 4; for (const i of f) { p.push(...P[i]); uv.push((long ? P[i][0] : P[i][2]) / 5, (P[i][1] ? Math.hypot(h, b) : 0) / 5); } ix.push(s, s + 1, s + 2); if (long) ix.push(s, s + 2, s + 3); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); return mesh(g, q, tile, x, y, z);
  };
  const eave = (g, w, d, x, y, z) => mesh(g, new THREE.BoxGeometry(w, .7, d), tile, x, y, z);
  const solid = (x, z, deg, w, d) => { const c = Math.cos(deg * D), s = Math.sin(deg * D), p = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]); city.addSolidRing(new Float32Array(p.flat())); };
  const rel = (x, z, deg, a, b) => { const c = Math.cos(deg * D), s = Math.sin(deg * D); return [x + a * c - b * s, z + a * s + b * c]; };

  let mos, WALL; { // Hassan II Mosque
    const gold = std('gold', { color: '#e0a93a', metalness: 1, roughness: .16, envMapIntensity: 1.4 }); mos = buildMosque(root, night, gold); WALL = { ...mos, stone: surface('plaster', 4, { night, flood: .3, color: '#f1ece1' }), tint: surface('plaster', 4, { night, flood: .3, color: '#d9b98f' }) };
    solid(-1181, -1503, 3, 205, 107); solid(...rel(-1181, -1503, 3, -4, 78), 3, 126, 60);
    // the laser that points towards Mecca at night
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 2600, 6).translate(0, 1300, 0), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); laser.position.set(-1186, 211, -1440); laser.rotation.set(0, 0, -86 * D); laser.renderOrder = 30; root.add(laser); root.userData.laser = laser;
  }
  { // Clock tower and the gate to the old medina
    const g = site(262, -214, 20), M4 = THREE.Matrix4, C = { ...WALL, cream: surface('plaster', 4, { night, flood: .6, macro: .16, color: '#ecd8ac' }), sand: surface('plaster', 4, { night, flood: .6, macro: .2, color: '#d8b988' }), dark: std('belfry', { color: '#2a211a', roughness: .8 }), bell: std('bronzebell', { color: '#8a6a34', metalness: .9, roughness: .4 }) }, four = (y, r) => [0, 1, 2, 3].map(i => new M4().makeTranslation(0, y, 0).multiply(new M4().makeRotationY(i * Math.PI / 2)).multiply(new M4().makeTranslation(0, 0, -r)));
    /** One face of the tower: a wall w wide and h high with arched openings [x, y, width, height], framed. */
    const face = (w, h, holes, back) => { const p = new Parts(), l = holes.map(([x, y, W, H]) => move(horseshoe(W, H), x, y + .001)); p.add('cream', slab(rect(w, h), l, .45)); for (const [x, y, W, H] of holes) { p.add('sand', strip(move(horseshoe(W + .5, H + .3), x, y), .26, .12)); if (back) p.box('sand', W + .7, H + .5, .1, x, y + H / 2, .42); } return p; };
    const low = face(5, 12.2, [[0, 1.6, 2.9, 9.4]], 1); for (const s of [-1, 1]) low.box('sand', .5, 12.2, .16, s * 2.25, 6.1, -.06); low.box('dark', 1.2, 2.3, .1, 0, 1.15, -.02).put(g, C, four(0, 2.5));
    face(4.8, 5.2, [], 0).put(g, C, four(12.2, 2.4)); const slit = face(4.2, 3.2, [[-1.2, .7, .6, 1.7], [0, .7, .6, 1.7], [1.2, .7, .6, 1.7]], 0); for (const x of [-1.2, 0, 1.2]) slit.box('dark', .7, 1.9, .06, x, 1.5, .4); slit.put(g, C, four(17.4, 2.1)); face(3.7, 5.2, [[0, .5, 1.9, 3.9]], 0).put(g, C, four(20.6, 1.85)); face(2.3, 2.6, [[0, .4, .9, 1.6]], 0).put(g, C, four(26.4, 1.15));
    const s = new Parts(); s.box('sand', 5.7, .35, 5.7, 0, .17, 0).box('sand', 5.5, .4, 5.5, 0, 12.2, 0).box('sand', 5.3, .4, 5.3, 0, 17.4, 0).box('sand', 4.7, .4, 4.7, 0, 20.6, 0).box('sand', 4.4, .35, 4.4, 0, 25.8, 0).box('sand', 2.8, .3, 2.8, 0, 29, 0).box('dark', 3, .2, 3, 0, 20.9, 0).add('bell', new THREE.CylinderGeometry(.28, .75, 1.1, 16), 0, 23.3, 0).box('dark', 3.2, .14, .14, 0, 24, 0).add('cream', new THREE.SphereGeometry(1.15, 24, 14, 0, 7, 0, 1.75), 0, 29.35, 0).add('gold', new THREE.CylinderGeometry(.03, .06, 1.5, 6), 0, 31.1, 0); for (const y of [30.8, 31.25, 31.6]) s.add('gold', new THREE.SphereGeometry(y < 31 ? .2 : y < 31.5 ? .14 : .09, 12, 8), 0, y, 0);
    for (const [y, r, n] of [[17.6, 2.35, 5], [26, 2.05, 5]]) for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const t = (i / (n - 1) - .5) * 2 * r, q = k % 2 ? [r * (k > 1 ? 1 : -1), t] : [t, r * (k ? 1 : -1)]; s.box('cream', .42, .7, .42, q[0], y + .35, q[1]); } s.put(g, C);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, f = mesh(g, new THREE.CircleGeometry(1.5, 32), std('clock', { map: T.clock, emissiveMap: T.clock, emissive: '#fff', emissiveIntensity: 0 }), Math.sin(a) * 2.43, 14.9, Math.cos(a) * 2.43, a); f.castShadow = false; } root.userData.clock = mats.clock; solid(262, -214, 20, 5.3, 5.3);
  }
  { // The Zevaco globe, United Nations Square: a walk-through ball of blue lattice
    const [x, z] = freeSpot(city, 168, 12, 13), g = site(x, z, 0), r = 8, ico = new THREE.IcosahedronGeometry(r, 3), e = new THREE.EdgesGeometry(ico, 1).attributes.position, s = new Shape(), seen = new Set();
    for (let i = 0; i < e.count; i += 2) { const a = [e.getX(i), e.getY(i), e.getZ(i)], b = [e.getX(i + 1), e.getY(i + 1), e.getZ(i + 1)]; if (a[1] < -3.3 || b[1] < -3.3) continue; const k = [...a, ...b].map(v => v.toFixed(1)).join(); if (seen.has(k)) continue; seen.add(k); s.tube([a, b], .11, { color: '#2b6fb3' }); }
    s.torus(7.35, .3, { rot: [Math.PI / 2, 0, 0], at: [0, -3.2, 0], color: '#e9e2d2' }, 6, 40); mesh(g, s.build(), painted, 0, 3.35, 0); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283; if (i % 3) city.addSolid(x + Math.cos(a) * 7.3, z + Math.sin(a) * 7.3, x + Math.cos(b) * 7.3, z + Math.sin(b) * 7.3, .2); } root.userData.globe = [x, z];
  }
  { // Marché Central: a walled market with a green-tiled gatehouse
    const X = 749, Z = 19, A = 13, g = site(X, Z, A), foot = l => l.map((p, i) => i === 0 || i === l.length - 1 ? new THREE.Vector2(p.x, .001) : p);
    const bay = (W, H, w, h, y1) => { const b = new Parts(), a = horseshoe(w, h), o = horseshoe(w + .55, h + .35); b.add('stone', slab(rect(W, H), [foot(a)], .7)); spandrel(b, w + 1.1, y1 - h * .55, o.map(p => new THREE.Vector2(p.x, Math.max(0, p.y - h * .55))), 0, h * .55); b.add('tint', strip(o, .28, .16)).add('tint', strip([new THREE.Vector2(-w / 2 - .6, 0), new THREE.Vector2(-w / 2 - .6, y1 + .05), new THREE.Vector2(w / 2 + .6, y1 + .05), new THREE.Vector2(w / 2 + .6, 0)], .2, .16)).box('stall', w * 1.2, h * 1.05, .1, 0, h * .5, 2.2).box('stone', W, .3, .3, 0, H - .5, -.15); for (const s of [-1, 1]) b.box('zellige', (W - w) / 2 - .02, 1.3, .06, s * (W + w) / 4, .65, -.03); return b; };
    const stall = new THREE.MeshStandardMaterial({ map: twin('shops.webp', true), color: '#8f8a80', emissive: '#ffd9a0', emissiveIntensity: 0, roughness: .9 }); stall.map.repeat.set(1 / 8, 1 / 8); root.userData.stall = stall; stall.emissiveMap = stall.map; const MK = { ...WALL, stall }, low = bay(5.62, 6.5, 3.2, 4.7, 5.4), big = bay(8.5, 11, 5, 7.6, 8.8), M4 = THREE.Matrix4, lowAt = [], bigAt = [], core = new Parts();
    const ring = (l, bw, W, D2, x, z) => { for (const [len, off, a] of [[W, D2 / 2, Math.PI], [W, D2 / 2, 0], [D2, W / 2, -Math.PI / 2], [D2, W / 2, Math.PI / 2]]) { const n = Math.max(1, Math.round(len / bw)); for (let i = 0; i < n; i++) l.push(new M4().makeTranslation(x, 0, z).multiply(new M4().makeRotationY(a)).multiply(new M4().makeTranslation((i + .5) * len / n - len / 2, 0, -off)).multiply(new M4().makeScale(len / n / bw, 1, 1))); } };
    for (const [w, d, x, z] of [[118, 9, 0, 25], [118, 9, 0, -25], [9, 42, -54.5, 0], [9, 42, 54.5, 0]]) { ring(lowAt, 5.62, w, d, x, z); core.box('stone', w - 4.4, 6.4, d - 4.4, x, 3.2, z); const h = new Parts(); greenHip(h, Math.max(w, d) + 1.6, Math.min(w, d) + 1.6, 2.6, 0, 0, 0, .33); const q = new THREE.Group(); q.position.set(x, 6.5, z); q.rotation.y = w < d ? Math.PI / 2 : 0; g.add(q); h.put(q, MK); }
    ring(bigAt, 8.5, 17, 12, 0, -26); core.box('stone', 12.4, 10.8, 7.4, 0, 5.4, -26); greenHip(core, 19, 14, 4.5, 0, 11, -26, .3); for (const x of [-10.5, 10.5]) { core.box('stone', 5, 13, 5, x, 6.5, -28).box('zellige', 5.1, 1.4, 5.1, x, 11.2, -28).box('tint', 5.3, .3, 5.3, x, 10.3, -28).box('zellige', 5.1, 1.3, 5.1, x, .65, -28); greenHip(core, 6.2, 6.2, 2.6, x, 13, -28, .33); }
    low.put(g, MK, lowAt); big.put(g, MK, bigAt); core.put(g, MK);
    const oct = new Shape().cyl(9, 9, 5.5, 12, { at: [0, 2.75, 0], color: '#e6ddca' }).cone(11, 5, 12, { at: [0, 8, 0], color: '#17694c' }).cyl(3, 3, 1.4, 12, { at: [0, 10.4, 0], color: '#f0e8d8' }).cone(3.8, 2, 12, { at: [0, 12, 0], color: '#17694c' }); mesh(g, oct.build(), painted); solid(X, Z, A, 118, 59); solid(...rel(X, Z, A, 0, -28), A, 26, 7);
  }
  { // Casa-Port: a glass hall under a deep white roof, behind a pierced screen
    const X = 677, Z = -498, A = 134, g = site(X, Z, A), lat = std('lat', { map: T.lattice, emissiveMap: T.lattice, emissive: '#ffd9a0', emissiveIntensity: 0, roughness: .5 }); root.userData.lattice = lat;
    const C = { ...WALL, white: surface('plaster', 4, { night, flood: .3, color: '#f6f3ea', macro: .06 }), wood: surface('cement', 5, { night, flood: .7, color: '#b98d5c' }), steel: std('steel', { color: '#dfe2e2', roughness: .4, metalness: .4 }), hall: std('hall', { color: '#22333a', roughness: .16, metalness: .1, emissive: '#ffd9a0', emissiveIntensity: 0 }) }; root.userData.hall = C.hall;
    clad(g, 112, 13.6, 44, C.hall, 0, 0, 0, 0); const p = new Parts(); p.box('white', 128, .55, 68, 0, 15.6, 0).box('white', 126, .9, 66, 0, 15.1, 0).box('wood', 122, .12, 62, 0, 14.6, 0); // a thin white roof lined with wood
    for (const s of [-1, 1]) { clad(g, 112, 8.4, .5, lat, 0, 5, s * 24.4, 3, 3); for (let i = 0; i <= 40; i++) p.box('steel', .12, 13.4, .3, -56 + i * 2.8, 6.7, s * 22.1); for (const y of [2.9, 4.4]) p.box('steel', 112, .16, .24, 0, y, s * 22.14); p.box('white', 112.6, .5, 1, 0, 4.85, s * 24.4).box('white', 112.6, .5, 1, 0, 13.6, s * 24.4); for (const x of [-56, -28, 0, 28, 56]) p.box('white', .5, 9, .9, x, 9.2, s * 24.4);
      for (let i = 0; i < 9; i++) { const x = -56 + i * 14; p.add('steel', new THREE.CylinderGeometry(.24, .34, 14.6, 14), x, 7.3, s * 30.5); for (const d of [-1, 1]) p.add('steel', new THREE.CylinderGeometry(.09, .12, 4.4, 8), x + d * 1.3, 12.7, s * 30.5, 0).box('steel', .1, .1, 1, x + d * 1.6, 14.4, s * 30.5); }
      for (const x of [-16.8, 0, 16.8]) { p.box('white', 9, .35, 4.6, x, 3.3, s * 25.4); for (const d of [-3, -1, 1, 3]) p.box('hall', 1.7, 2.9, .08, x + d, 1.45, s * 22.4); } }
    for (const s of [-1, 1]) { for (let i = 0; i <= 16; i++) p.box('steel', .3, 13.4, .12, s * 56.1, 6.7, -22 + i * 2.75); for (const y of [2.9, 4.4, 7.4, 10.4]) p.box('steel', .24, .16, 44, s * 56.14, y, 0); for (const [y, h] of [[4.85, .5], [13.6, .5]]) p.box('white', .7, h, 46, s * 56.3, y, 0); } p.put(g, C); const sg = tex(1024, 128, (q, w, h) => { q.fillStyle = '#163a6b'; q.fillRect(0, 0, w, h); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '700 74px Alexandria,Arial'; q.fillText('CASA PORT', 270, 68); q.font = '64px Lalezar,Arial'; q.direction = 'rtl'; q.fillText('الدار البيضاء الميناء', 745, 66); }), sm = std('portsign', { map: sg, emissiveMap: sg, emissive: '#fff', emissiveIntensity: .1, roughness: .5 }); root.userData.portsign = sm; for (const s of [-1, 1]) mesh(g, new THREE.PlaneGeometry(26, 2.6), sm, 0, 13.2, s * 25.1, s > 0 ? 0 : Math.PI); solid(X, Z, A, 113, 47);
  }
  { // Mohammed V Square: the fountain, and the clock tower of the Wilaya behind it
    const [x, z] = freeSpot(city, 95, 385, 17), g = site(x, z, 0); root.userData.fountain = [x, z];
    const s = new Shape().cyl(12, 12.4, .8, 48, { at: [0, .4, 0], color: '#d9c7a6' }).cyl(4.4, 4.8, 1.5, 32, { at: [0, .75, 0], color: '#e2d2b4' }).cyl(.7, 1, 2.6, 16, { at: [0, 2, 0], color: '#e2d2b4' }).cyl(2.4, .7, .6, 24, { at: [0, 3.2, 0], color: '#e2d2b4' }); mesh(g, s.build(), painted);
    const w = new THREE.Mesh(new THREE.CircleGeometry(11.5, 48).rotateX(-Math.PI / 2), std('pond', { color: '#2f8297', roughness: .1 })); w.position.y = .83; w.renderOrder = 11; g.add(w); root.userData.jets = [x, z];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; city.addSolid(x + Math.cos(a) * 12.2, z + Math.sin(a) * 12.2, x + Math.cos(b) * 12.2, z + Math.sin(b) * 12.2); }
  }
  { // Sacré-Cœur: white concrete, half Gothic, half Art Deco
    const X = -417, Z = 423, A = 115, g = site(X, Z, A), v = (x, y) => new THREE.Vector2(x, y), M4 = THREE.Matrix4, H = Math.PI / 2, C = { ...WALL, glass: std('stained', { map: T.stained, emissiveMap: T.stained, emissive: '#fff', emissiveIntensity: 0, roughness: .25, side: THREE.DoubleSide }), door: std('oak', { color: '#3c281b', roughness: .6 }) }; root.userData.stained = C.glass;
    /** A tall window with a pointed head. */
    const lancet = (w, h) => { const r = w / 2, t = w * 1.25, o = [v(-r, 0), v(-r, h - t)]; for (let i = 1; i < 6; i++) { const k = i / 6; o.push(v(-r * (1 - k ** 1.6), h - t + t * k)); } o.push(v(0, h)); for (let i = 5; i > 0; i--) { const k = i / 6; o.push(v(r * (1 - k ** 1.6), h - t + t * k)); } o.push(v(r, h - t), v(r, 0)); return o; };
    /** Wall with rows of lancets [x, y, w, h], fins [x, width, depth, top] and string courses. */
    const wall = (W, H, wins, fins, bands = [], th = .9) => { const b = new Parts(); b.add('stone', slab(rect(W, H), wins.map(([x, y, w, h]) => move(lancet(w, h), x, Math.max(y, .001))), th)); for (const [x, y, w, h, door] of wins) { b.add('stone', strip(move(lancet(w + .3, h + .25), x, y), .2, .16)).box(door ? 'door' : 'glass', w * 1.1, h, .08, x, y + h / 2, th * .72); if (!door) for (let k = 1; k < h / 1.1; k++) b.box('stone', w, .09, .16, x, y + k * 1.1, th * .55); if (!door && w > .9) b.box('stone', .10, h, .16, x, y + h / 2 - .1, th * .55); } for (const [x, w, d, t] of fins) { b.box('stone', w, t, d, x, t / 2, -d / 2); b.add('stone', new THREE.ConeGeometry(w * .72, w * 2.6, 4, 1).rotateY(Math.PI / 4), x, t + w * 1.3, -d / 2); } for (const y of bands) b.box('stone', W + .1, .3, .35, 0, y, -.17); return b; };
    const at = (x, y, z, a, k = 1) => new M4().makeTranslation(x, y, z).multiply(new M4().makeRotationY(a)).multiply(new M4().makeScale(k, 1, 1)), four = (x, y, z, r) => [0, 1, 2, 3].map(i => new M4().makeTranslation(x, y, z).multiply(new M4().makeRotationY(i * H)).multiply(new M4().makeTranslation(0, 0, -r)));
    const T1 = wall(9, 34, [[-2, 5, 1.5, 25], [2, 5, 1.5, 25]], [[-4.1, .8, 1, 37], [0, .7, .8, 35.5], [4.1, .8, 1, 37]], [4, 32]), T2 = wall(7.4, 11, [[-2, 1, 1, 8.4], [0, 1, 1, 9.2], [2, 1, 1, 8.4]], [[-3.4, .6, .6, 12.6], [-1, .4, .5, 11.6], [1, .4, .5, 11.6], [3.4, .6, .6, 12.6]], [.5, 10.4]), T3 = wall(5.4, 6, [[-1.2, .8, .8, 4.4], [1.2, .8, .8, 4.4]], [[-2.4, .5, .4, 7.4], [0, .4, .4, 7], [2.4, .5, .4, 7.4]], [5.4]);
    const tw = [-1, 1]; T1.put(g, C, tw.flatMap(s => four(-31, 0, s * 11, 4.5))); T2.put(g, C, tw.flatMap(s => four(-31, 34, s * 11, 3.7))); T3.put(g, C, tw.flatMap(s => four(-31, 45, s * 11, 2.7)));
    const xs = [-5.2, -2.6, 0, 2.6, 5.2]; wall(13, 30, [...xs.map((x, i) => [x, 9, 1.35, 16 + (2 - Math.abs(i - 2)) * 1.6]), [-4, 0, 2.3, 6.4, 1], [0, 0, 2.6, 7.4, 1], [4, 0, 2.3, 6.4, 1]], [-6.4, -3.9, -1.3, 1.3, 3.9, 6.4].map((x, i) => [x, .55, .9, 27 + (2.5 - Math.abs(i - 2.5)) * 2.4]), [8.2]).put(g, C, [at(-35, 0, 0, H)]);
    const n = 8, L = 62 / n, aisle = wall(L, 15, [[-1.9, 2.5, 1.15, 8.6], [0, 2.5, 1.15, 10], [1.9, 2.5, 1.15, 8.6]], [[-L / 2, .8, 3.2, 11], [-L / 2, .7, 2, 17]], [2, 14.4]), clere = wall(L, 10, [[-1.9, 1, 1.1, 6.4], [0, 1, 1.1, 7.6], [1.9, 1, 1.1, 6.4]], [[-L / 2, .6, .8, 11.5]], [9.4]); const A1 = [], A2 = []; for (const s of tw) for (let i = 0; i < n; i++) { const x = -26 + (i + .5) * L; A1.push(at(x, 0, s * 17, s > 0 ? Math.PI : 0)); A2.push(at(x, 15, s * 7, s > 0 ? Math.PI : 0)); } aisle.put(g, C, A1); clere.put(g, C, A2);
    wall(34, 15, [-12, -8, -4, 4, 8, 12].map(x => [x, 3, 1.6, 9]), [[-16.5, .8, 1.4, 17], [16.5, .8, 1.4, 17]], [14.4]).put(g, C, [at(36, 0, 0, -H)]); wall(14, 25, [-4, 0, 4].map(x => [x, 4, 2, 17]), [[-6.6, .8, 1, 28], [6.6, .8, 1, 28]], [24.4]).put(g, C, [at(37, 0, 0, -H)]);
    const box = new Parts(); box.box('stone', 60, 14.8, 31.6, 5, 7.4, 0).box('stone', 66, 24.8, 11.8, 3, 12.4, 0).box('stone', 62, .3, 34, 5, 14.9, 0).box('stone', 70, .3, 14, 2, 24.9, 0); for (const s of tw) box.box('stone', 7, 34, 7, -31, 17, s * 11).box('stone', 9, .3, 9, -31, 34, s * 11).box('stone', 5.6, 11, 5.6, -31, 39.5, s * 11).box('stone', 7.4, .3, 7.4, -31, 45, s * 11).box('stone', 3.6, 6, 3.6, -31, 48, s * 11).box('stone', 5.4, .3, 5.4, -31, 51, s * 11); box.box('stone', 3, .5, 16, -37, .25, 0).box('stone', 2, .25, 17, -38.8, .12, 0); box.put(g, C); solid(X, Z, A, 74, 36);
  }
  { // The little concrete dome in the Arab League Park
    const g = site(-424, 594, 0), s = new Shape(); s.add(new THREE.SphereGeometry(12, 32, 10, 0, 7, 0, 1.05), { at: [0, -2.2, 0], color: '#eee7da' }); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; s.box(.7, 4.2, 1.4, { at: [Math.cos(a) * 10.6, 2, Math.sin(a) * 10.6], rot: [0, -a, 0], color: '#eee7da' }); } s.torus(10.6, .4, { rot: [Math.PI / 2, 0, 0], at: [0, 4, 0], color: '#2b6fb3' }, 6, 48); painted.side = THREE.DoubleSide; mesh(g, s.build(), painted);
  }
  const civic = buildCivic(root, city, night, WALL), anfa = buildAnfa(root, city, night);
  { // Boats in the marina
    const r = seeded(21), hull = new Shape().box(2.6, 1, 7, { at: [0, .4, 0], tint: 1 }).cone(1.3, 2.6, 4, { at: [0, .4, -4.7], rot: [-Math.PI / 2, Math.PI / 4, 0], scale: [1.38, 1, .55], tint: 1 }).box(1.8, .8, 2.6, { at: [0, 1.2, .6], color: '#e9eef0' }).box(1.84, .35, 2, { at: [0, 1.3, .4], color: '#1d2b36' }).cyl(.06, .08, 11, 6, { at: [0, 6.2, -1], color: '#e8e8e4' }).cyl(.05, .05, 4.4, 5, { at: [0, 2.3, 1.1], rot: [Math.PI / 2, 0, 0], color: '#e8e8e4' }).box(.26, .3, 4.2, { at: [0, 2.55, 1.1], color: '#2b5c94' }).build();
    const spots = []; for (let i = 0; i < 1500 && spots.length < 90; i++) { const x = 160 + r() * 330, z = -1230 + r() * 520; if (city.inSea(x, z) && city.clearance(x, z, 9) >= 7 && spots.every(s => Math.hypot(s[0] - x, s[1] - z) > 8)) spots.push([x, z, r()]); }
    const m = new THREE.InstancedMesh(hull, painted, spots.length), o = new THREE.Object3D(), c = new THREE.Color(); spots.forEach(([x, z, k], i) => { o.position.set(x, 0, z); o.rotation.set(0, .7 + (k < .5 ? Math.PI : 0), 0); o.scale.setScalar(.8 + k * .8); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(['#f7f7f4', '#24507e', '#f7f7f4', '#a5332b', '#dfe6e8'][Math.floor(k * 50) % 5])); }); m.renderOrder = 10; m.castShadow = true; root.add(m);
  }
  gather(root, 420);
  root.traverse(o => o.layers.enable(1)); root.userData.update = () => { const n = night.value; anfa?.(); civic.userData.theatre.emissiveIntensity = n * .9; mats.clock.emissiveIntensity = n * .9; mats.lat.emissiveIntensity = n * .8; root.userData.hall.emissiveIntensity = n * .35; root.userData.portsign.emissiveIntensity = .1 + n; mats.stained.emissiveIntensity = n * 1.3; root.userData.stall.emissiveIntensity = n * .7; root.userData.laser.material.opacity = n * .28; };
  return root.userData;
}

/** The open spot nearest to (x, z) with r metres of room and no tram or street through it. */
export function freeSpot(city, x, z, r) {
  for (let d = 0; d < 120; d += 3) for (let i = 0; i < (d ? 16 : 1); i++) {
    const a = i / 16 * 6.283, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (city.clearance(X, Z, r) < r) continue; if (city.trams.some(t => t.length > 500 && t.project(X, Z).d < r + 1.5)) continue; const s = city.nearestStreet(X, Z, e => e.kind <= 4, 60); if (s && s.d < r + s.edge.w / 2) continue; return [X, Z];
  }
  return [x, z];
}
