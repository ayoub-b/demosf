// The places people come to see, modelled by hand on their real footprints. Sizes in metres; angles follow the mapped outlines.
import * as THREE from 'three';
import { Shape, paint } from './kit.js';
import { groundMat } from './ground.js';
import { insideRings, seeded } from './city.js';
const D = Math.PI / 180;

/** Painted tiles and carved stone, drawn once on a canvas. */
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function star(g, x, y, r, n = 8, k = .54) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
function zellige(g, x, y, w, h, s, cols) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = cols[0]; g.fillRect(x, y, w, h); for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) { const X = x + i * s, Y = y + j * s; g.fillStyle = cols[1 + (i + j) % 2]; star(g, X, Y, s * .5); g.fill(); g.fillStyle = cols[3]; star(g, X, Y, s * .2, 8, .7); g.fill(); g.fillStyle = cols[2 - (i + j) % 2]; g.save(); g.translate(X + s / 2, Y + s / 2); g.rotate(Math.PI / 4); g.fillRect(-s * .13, -s * .13, s * .26, s * .26); g.restore(); } g.restore(); }
function arch(g, x, y, w, h) { const r = w * .55, cy = y + r; g.beginPath(); g.moveTo(x - w / 2, y + h); g.lineTo(x - w / 2, cy + r * .45); g.arc(x, cy, r, Math.PI - .42, .42 + Math.PI * 2); g.lineTo(x + w / 2, y + h); g.closePath(); }
const speck = (g, w, h, a, n) => { const r = seeded(3); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < .5 ? '90,70,40' : '255,250,235'},${r() * a})`; g.fillRect(r() * w, r() * h, 2 + r() * 14, 1 + r() * 3); } };
const GREEN = ['#f1ede0', '#12704f', '#1c8a74', '#e9e2c9'], STONE = '#e6d6b8';

const textures = () => ({
  arcade: tex(512, 512, (g, w, h) => { g.fillStyle = STONE; g.fillRect(0, 0, w, h); speck(g, w, h, .12, 900); zellige(g, 0, 26, w, 58, 29, GREEN); g.fillStyle = '#cdb893'; g.fillRect(0, 86, w, 7); g.fillRect(0, 18, w, 6); g.strokeStyle = '#c9b48d'; g.lineWidth = 7; g.strokeRect(66, 112, w - 132, h); g.fillStyle = '#d8c49e'; arch(g, 256, 150, 300, 380); g.fill(); g.fillStyle = '#8f7a59'; arch(g, 256, 178, 246, 360); g.fill(); const q = g.createLinearGradient(0, 190, 0, h); q.addColorStop(0, '#2c2620'); q.addColorStop(1, '#57493a'); g.fillStyle = q; arch(g, 256, 196, 214, 340); g.fill(); zellige(g, 0, h - 96, 118, 96, 24, GREEN); zellige(g, w - 118, h - 96, 118, 96, 24, GREEN); }),
  minaret: tex(512, 3072, (g, w, h) => {
    g.fillStyle = STONE; g.fillRect(0, 0, w, h); speck(g, w, h, .10, 5000); g.strokeStyle = 'rgba(130,105,70,.16)'; g.lineWidth = 2; for (let y = 0; y < h; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    zellige(g, 0, 40, w, 170, 42, GREEN); g.fillStyle = '#cdb893'; g.fillRect(0, 0, w, 36); g.fillRect(0, 212, w, 14);
    // the interlaced net of arches that wraps the upper shaft
    g.save(); g.beginPath(); g.rect(44, 250, w - 88, 620); g.clip(); g.fillStyle = '#167457'; g.fillRect(0, 250, w, 620); g.strokeStyle = '#efe4c8'; g.lineWidth = 11; for (let j = 0; j < 9; j++) for (let i = -1; i < 6; i++) { const x = 44 + i * 106 + (j % 2) * 53, y = 250 + j * 78; g.beginPath(); g.moveTo(x, y + 112); g.quadraticCurveTo(x - 6, y + 40, x + 53, y - 6); g.quadraticCurveTo(x + 112, y + 40, x + 106, y + 112); g.stroke(); } g.restore();
    const panel = (y, k, ph) => { const pw = (w - 88) / k; for (let i = 0; i < k; i++) { const x = 44 + pw * (i + .5); g.fillStyle = '#d5c19b'; g.fillRect(x - pw / 2 + 8, y, pw - 16, ph); g.fillStyle = '#167457'; arch(g, x, y + 24, pw * .66, ph - 36); g.fill(); g.fillStyle = '#4a4034'; arch(g, x, y + 54, pw * .42, ph - 70); g.fill(); } };
    panel(930, 3, 280); zellige(g, 44, 1250, w - 88, 90, 30, GREEN); panel(1390, 2, 420); zellige(g, 44, 1850, w - 88, 60, 30, GREEN); panel(1960, 3, 260); g.strokeStyle = '#c4ae86'; g.lineWidth = 10; g.strokeRect(44, 2290, w - 88, 730); panel(2350, 1, 660);
  }),
  tiles: tex(128, 128, (g, w, h) => { g.fillStyle = '#14674a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0); q.addColorStop(0, '#0c4a35'); q.addColorStop(.5, '#2a9670'); q.addColorStop(1, '#0c4a35'); g.fillStyle = q; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = 'rgba(0,30,20,.35)'; for (let j = 0; j < 4; j++) g.fillRect(0, j * 32, w, 4); }),
  gothic: tex(512, 1024, (g, w, h) => { g.fillStyle = '#f2efe8'; g.fillRect(0, 0, w, h); speck(g, w, h, .07, 900); for (const x of [128, 384]) { g.fillStyle = '#d9d5cb'; g.beginPath(); g.moveTo(x - 74, h); g.lineTo(x - 74, 300); g.lineTo(x, 130); g.lineTo(x + 74, 300); g.lineTo(x + 74, h); g.fill(); g.save(); g.beginPath(); g.moveTo(x - 54, h - 130); g.lineTo(x - 54, 316); g.lineTo(x, 190); g.lineTo(x + 54, 316); g.lineTo(x + 54, h - 130); g.clip(); g.fillStyle = '#26303b'; g.fillRect(0, 0, w, h); const cs = ['#8c2f2f', '#2f5a8c', '#c79b3a', '#33754f']; for (let j = 0; j < 22; j++) for (let i = 0; i < 4; i++) { g.fillStyle = cs[(i * 3 + j * 5) % 4]; g.globalAlpha = .5; g.fillRect(x - 50 + i * 26, 200 + j * 32, 20, 26); } g.restore(); } g.fillStyle = '#fbf9f4'; g.fillRect(0, 0, 30, h); g.fillRect(w - 30, 0, 30, h); g.fillRect(241, 0, 30, h); }),
  lattice: tex(256, 256, (g, w, h) => { g.fillStyle = '#23323a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f3efe5'; g.lineWidth = 13; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { star(g, 64 + i * 128, 64 + j * 128, 62, 8, .6); g.stroke(); } for (let i = 0; i < 3; i++) { g.strokeRect(i * 128 - 24, -20, 48, 300); g.strokeRect(-20, i * 128 - 24, 300, 48); } }),
  clock: tex(256, 256, (g, w) => { g.fillStyle = '#f7f3e8'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.strokeStyle = '#1d2b3a'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill(); g.stroke(); g.lineWidth = 9; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); } g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(84, 96); g.lineTo(128, 128); g.lineTo(186, 84); g.stroke(); }) });

export function buildLandmarks(scene, city, time, night) {
  const T = textures(), root = new THREE.Group(); scene.add(root); const mats = {};
  const std = (k, o) => mats[k] ||= new THREE.MeshStandardMaterial({ roughness: .82, ...o });
  const stone = std('stone', { color: '#e6d6b8' }), white = std('white', { color: '#f3efe6' }), tile = std('tile', { map: T.tiles, roughness: .62, envMapIntensity: .5 }), glass = std('glass', { color: '#33505c', roughness: .08, metalness: .3 }), painted = paint();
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

  { // Hassan II Mosque
    const g = site(-1181, -1503, 3);
    clad(g, 205, 27, 107, T.arcade, 0, 0, 0, 12.8, 0); eave(g, 208, 110, 0, 27, 0); clad(g, 182, 13, 82, T.arcade, 0, 27.3, 0, 13, 0); eave(g, 186, 86, 0, 40.3, 0); clad(g, 168, 7, 69, stone, 0, 40.6, 0, 0); eave(g, 172, 73, 0, 47.6, 0); hip(g, 172, 73, 9, 0, 47.9, 0, .4); clad(g, 77, 10, 40, stone, 0, 49, 0, 0); hip(g, 81, 44, 7, 0, 59, 0, .4);
    clad(g, 126, 15, 60, T.arcade, -4, 0, 78, 10.5, 0); eave(g, 129, 63, -4, 15, 78); clad(g, 33, 15, 50, T.arcade, 61, 0, 8, 10, 0); clad(g, 40, 15, 50, T.arcade, -57, 0, -9, 10, 0);
    const m = site(-1186, -1440, 45), sh = std('min', { map: T.minaret, emissiveMap: T.minaret, emissive: '#ffcf8a', emissiveIntensity: 0 });
    clad(m, 27, 168, 27, sh, 0, 0, 0, 0); mesh(m, new THREE.BoxGeometry(29, 2.2, 29), stone, 0, 168.5, 0); for (let i = 0; i < 28; i++) { const s = i >> 2, a = (i % 7 - 3) * 4.4; const side = Math.floor(i / 7) * Math.PI / 2; mesh(m, new THREE.BoxGeometry(2.6, 3.2, 1.2), stone, Math.cos(side) * 13.8 - Math.sin(side) * a, 171, Math.sin(side) * 13.8 + Math.cos(side) * a, -side + Math.PI / 2); }
    clad(m, 15, 21, 15, T.arcade, 0, 169, 0, 7.5, 0); eave(m, 16.5, 16.5, 0, 190, 0); mesh(m, new THREE.SphereGeometry(5.6, 24, 16, 0, 7, 0, 1.8), tile, 0, 192.5, 0); const gold = std('gold', { color: '#d9a93c', metalness: .9, roughness: .25 }); mesh(m, new THREE.CylinderGeometry(.35, .5, 13, 8), gold, 0, 203, 0); for (const [y, r] of [[200, 1.7], [203.4, 1.25], [206, .85]]) mesh(m, new THREE.SphereGeometry(r, 16, 12), gold, 0, y, 0);
    solid(-1181, -1503, 3, 205, 107); solid(...rel(-1181, -1503, 3, -4, 78), 3, 126, 60); root.userData.minaret = sh;
    // the laser that points towards Mecca at night
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 2600, 6).translate(0, 1300, 0), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); laser.position.set(-1186, 211, -1440); laser.rotation.set(0, 0, -86 * D); laser.renderOrder = 30; root.add(laser); root.userData.laser = laser;
  }
  { // Clock tower and the gate to the old medina
    const g = site(262, -214, 20); clad(g, 6.4, 17, 6.4, white, 0, 0, 0, 0); const s = new Shape(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; for (let i = -1; i <= 1; i++) s.box(1.25, 1.5, .5, { at: [Math.cos(a) * 3 - Math.sin(a) * i * 2.3, 17.7, Math.sin(a) * 3 + Math.cos(a) * i * 2.3], rot: [0, -a + Math.PI / 2, 0], color: '#f3efe6' }); }
    s.box(6.9, .5, 6.9, { at: [0, 11, 0], color: '#e3d8c2' }).box(6.9, .4, 6.9, { at: [0, 5.4, 0], color: '#e3d8c2' }).box(4, 3.4, 4, { at: [0, 18.7, 0], color: '#f3efe6' }).ball(2.1, { at: [0, 20.6, 0], color: '#f7f4ec' }, 16).cyl(.08, .12, 3, 6, { at: [0, 23.6, 0], color: '#c79b3a' }); mesh(g, s.build(), painted);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, f = mesh(g, new THREE.CircleGeometry(1.9, 32), std('clock', { map: T.clock, emissiveMap: T.clock, emissive: '#fff', emissiveIntensity: 0 }), Math.sin(a) * 3.24, 13.9, Math.cos(a) * 3.24, a); f.castShadow = false; } root.userData.clock = mats.clock; solid(262, -214, 20, 6.4, 6.4);
  }
  { // The Zevaco globe, United Nations Square: a walk-through ball of blue lattice
    const [x, z] = freeSpot(city, 168, 12, 13), g = site(x, z, 0), r = 8, ico = new THREE.IcosahedronGeometry(r, 3), e = new THREE.EdgesGeometry(ico, 1).attributes.position, s = new Shape(), seen = new Set();
    for (let i = 0; i < e.count; i += 2) { const a = [e.getX(i), e.getY(i), e.getZ(i)], b = [e.getX(i + 1), e.getY(i + 1), e.getZ(i + 1)]; if (a[1] < -3.3 || b[1] < -3.3) continue; const k = [...a, ...b].map(v => v.toFixed(1)).join(); if (seen.has(k)) continue; seen.add(k); s.tube([a, b], .11, { color: '#2b6fb3' }); }
    s.torus(7.35, .3, { rot: [Math.PI / 2, 0, 0], at: [0, -3.2, 0], color: '#e9e2d2' }, 6, 40); mesh(g, s.build(), painted, 0, 3.35, 0); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283; if (i % 3) city.addSolid(x + Math.cos(a) * 7.3, z + Math.sin(a) * 7.3, x + Math.cos(b) * 7.3, z + Math.sin(b) * 7.3, .2); } root.userData.globe = [x, z];
  }
  { // Marché Central: a walled market with a green-tiled gatehouse
    const X = 749, Z = 19, A = 13, g = site(X, Z, A); for (const [w, d, x, z] of [[118, 9, 0, 25], [118, 9, 0, -25], [9, 42, -54.5, 0], [9, 42, 54.5, 0]]) { clad(g, w, 6.5, d, T.arcade, x, 0, z, 5.6, 0); hip(g, Math.max(w, d) + 1.6, Math.min(w, d) + 1.6, 2.6, x, 6.5, z, .33).rotation.y = w < d ? Math.PI / 2 : 0; }
    clad(g, 17, 11, 12, T.arcade, 0, 0, -26, 8.5, 0); hip(g, 19, 14, 4.5, 0, 11, -26, .3); for (const x of [-10.5, 10.5]) { clad(g, 5, 13, 5, white, x, 0, -28, 0); hip(g, 6.2, 6.2, 2.6, x, 13, -28, .33); }
    const oct = new Shape().cyl(9, 9, 5.5, 12, { at: [0, 2.75, 0], color: '#f0e8d8' }).cone(11, 5, 12, { at: [0, 8, 0], color: '#17694c' }).cyl(3, 3, 1.4, 12, { at: [0, 10.4, 0], color: '#f0e8d8' }).cone(3.8, 2, 12, { at: [0, 12, 0], color: '#17694c' }); mesh(g, oct.build(), painted); solid(X, Z, A, 118, 59); solid(...rel(X, Z, A, 0, -28), A, 26, 7);
  }
  { // Casa-Port: a glass hall under a deep white roof, behind a pierced screen
    const X = 677, Z = -498, A = 134, g = site(X, Z, A), lat = std('lat', { map: T.lattice, emissiveMap: T.lattice, emissive: '#ffd9a0', emissiveIntensity: 0, roughness: .5 }); root.userData.lattice = lat;
    clad(g, 112, 13, 44, glass, 0, 0, 0, 0); mesh(g, new THREE.BoxGeometry(126, 2, 66), white, 0, 15, 0); for (const s of [-1, 1]) { clad(g, 112, 8, 1, lat, 0, 5.4, s * 23.2, 4, 4); for (let i = 0; i < 9; i++) mesh(g, new THREE.CylinderGeometry(.45, .3, 14, 10), white, -56 + i * 14, 7, s * 30); } solid(X, Z, A, 113, 47);
  }
  { // Mohammed V Square: the fountain, and the clock tower of the Wilaya behind it
    const [x, z] = freeSpot(city, 95, 385, 17), g = site(x, z, 0); root.userData.fountain = [x, z];
    const s = new Shape().cyl(12, 12.4, .8, 48, { at: [0, .4, 0], color: '#d9c7a6' }).cyl(4.4, 4.8, 1.5, 32, { at: [0, .75, 0], color: '#e2d2b4' }).cyl(.7, 1, 2.6, 16, { at: [0, 2, 0], color: '#e2d2b4' }).cyl(2.4, .7, .6, 24, { at: [0, 3.2, 0], color: '#e2d2b4' }); mesh(g, s.build(), painted);
    const w = new THREE.Mesh(new THREE.CircleGeometry(11.5, 48).rotateX(-Math.PI / 2), std('pond', { color: '#2f8297', roughness: .1 })); w.position.y = .83; w.renderOrder = 11; g.add(w); root.userData.jets = [x, z];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; city.addSolid(x + Math.cos(a) * 12.2, z + Math.sin(a) * 12.2, x + Math.cos(b) * 12.2, z + Math.sin(b) * 12.2); }
    const t = site(80, 488, 21); clad(t, 8, 44, 8, white, 0, 0, 0, 0); const c = new Shape().box(9, .8, 9, { at: [0, 34, 0], color: '#d9b98c' }).box(9, .8, 9, { at: [0, 44, 0], color: '#d9b98c' }).box(5.6, 5, 5.6, { at: [0, 47, 0], color: '#f3efe6' }).box(6.4, .5, 6.4, { at: [0, 49.6, 0], color: '#17694c' }).cyl(.1, .15, 6, 6, { at: [0, 52.5, 0], color: '#555' }); mesh(t, c.build(), painted); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; mesh(t, new THREE.CircleGeometry(2.5, 32), mats.clock, Math.sin(a) * 4.06, 39, Math.cos(a) * 4.06, a).castShadow = false; }
  }
  { // Sacré-Cœur: white concrete, half Gothic, half Art Deco
    const X = -417, Z = 423, A = 115, g = site(X, Z, A), G = T.gothic; clad(g, 68, 25, 14, G, 3, 0, 0, 13, 0, white); for (const s of [-1, 1]) { clad(g, 62, 15, 10, G, 5, 0, s * 12, 9, 0, white); clad(g, 9, 34, 9, G, -31, 0, s * 11, 9, 0, white); clad(g, 7.4, 11, 7.4, G, -31, 34, s * 11, 7.4, 0, white); clad(g, 5.4, 6, 5.4, white, -31, 45, s * 11, 0); const f = new Shape(); for (let i = 0; i < 8; i++) f.box(.8, 21 + (i % 2) * 2, 3.4, { at: [-20 + i * 7.6, 10, s * 18.4], color: '#f3efe6' }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.box(1.2, 6, 1.2, { at: [-31 + a * 3.9, 37, s * 11 + b * 3.9], color: '#f3efe6' }); mesh(g, f.build(), painted); }
    clad(g, 2, 30, 13, G, -34, 0, 0, 6.5, 0, white); const door = new Shape(); for (const z of [-4, 0, 4]) door.box(.3, 5, 2.4, { at: [-35.1, 2.5, z], color: '#4a2f20' }); mesh(g, door.build(), painted); solid(X, Z, A, 74, 36);
  }
  { // The little concrete dome in the Arab League Park
    const g = site(-424, 594, 0), s = new Shape(); s.add(new THREE.SphereGeometry(12, 32, 10, 0, 7, 0, 1.05), { at: [0, -2.2, 0], color: '#eee7da' }); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; s.box(.7, 4.2, 1.4, { at: [Math.cos(a) * 10.6, 2, Math.sin(a) * 10.6], rot: [0, -a, 0], color: '#eee7da' }); } s.torus(10.6, .4, { rot: [Math.PI / 2, 0, 0], at: [0, 4, 0], color: '#2b6fb3' }, 6, 48); painted.side = THREE.DoubleSide; mesh(g, s.build(), painted);
  }
  for (const [x, z, a, f] of [[-1166, 935, 84, 1], [-1120, 933, -82, -1]]) { // the slanted crowns of the Twin Center
    const g = site(x, z, a), w = 27, p = new THREE.BufferGeometry(), h = 13, q = w / 2, a0 = f > 0 ? h : 2, a1 = f > 0 ? 2 : h, V = [[-q, 0, -q], [q, 0, -q], [q, 0, q], [-q, 0, q], [-q, a0, -q], [q, a0, -q], [q, a1, q], [-q, a1, q]]; p.setAttribute('position', new THREE.Float32BufferAttribute(V.flat(), 3)); p.setIndex([4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2]); mesh(g, p.toNonIndexed(), std('crown', { color: '#c7b79c', side: THREE.DoubleSide }), 0, 115.5, 0).geometry.computeVertexNormals();
  }
  { // Boats in the marina
    const r = seeded(21), hull = new Shape().box(2.6, 1, 7, { at: [0, .4, 0], tint: 1 }).cone(1.3, 2.6, 4, { at: [0, .4, -4.7], rot: [-Math.PI / 2, Math.PI / 4, 0], scale: [1.38, 1, .55], tint: 1 }).box(1.8, .8, 2.6, { at: [0, 1.2, .6], color: '#e9eef0' }).box(1.84, .35, 2, { at: [0, 1.3, .4], color: '#1d2b36' }).cyl(.06, .08, 11, 6, { at: [0, 6.2, -1], color: '#e8e8e4' }).cyl(.05, .05, 4.4, 5, { at: [0, 2.3, 1.1], rot: [Math.PI / 2, 0, 0], color: '#e8e8e4' }).box(.26, .3, 4.2, { at: [0, 2.55, 1.1], color: '#2b5c94' }).build();
    const spots = []; for (let i = 0; i < 1500 && spots.length < 90; i++) { const x = 160 + r() * 330, z = -1230 + r() * 520; if (city.inSea(x, z) && city.clearance(x, z, 9) >= 7 && spots.every(s => Math.hypot(s[0] - x, s[1] - z) > 8)) spots.push([x, z, r()]); }
    const m = new THREE.InstancedMesh(hull, painted, spots.length), o = new THREE.Object3D(), c = new THREE.Color(); spots.forEach(([x, z, k], i) => { o.position.set(x, 0, z); o.rotation.set(0, .7 + (k < .5 ? Math.PI : 0), 0); o.scale.setScalar(.8 + k * .8); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(['#f7f7f4', '#24507e', '#f7f7f4', '#a5332b', '#dfe6e8'][Math.floor(k * 50) % 5])); }); m.renderOrder = 10; m.castShadow = true; root.add(m);
  }
  root.userData.update = () => { const n = night.value; mats.min.emissiveIntensity = n * .55; mats.clock.emissiveIntensity = n * .9; mats.lat.emissiveIntensity = n * .8; root.userData.laser.material.opacity = n * .28; };
  return root.userData;
}

/** The open spot nearest to (x, z) with r metres of room and no tram or street through it. */
export function freeSpot(city, x, z, r) {
  for (let d = 0; d < 120; d += 3) for (let i = 0; i < (d ? 16 : 1); i++) {
    const a = i / 16 * 6.283, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (city.clearance(X, Z, r) < r) continue; if (city.trams.some(t => t.length > 500 && t.project(X, Z).d < r + 1.5)) continue; const s = city.nearestStreet(X, Z, e => e.kind <= 4, 60); if (s && s.d < r + s.edge.w / 2) continue; return [X, Z];
  }
  return [x, z];
}
