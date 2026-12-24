// Turn the .raw people from build_people.py into small files with three levels of detail.
// usage: node scripts/pack_people.mjs <raw folder> <output folder> <path to meshoptimizer>
import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs'
const [, , from, to, lib] = process.argv
const { MeshoptSimplifier: M } = await import(lib + '/meshopt_simplifier.js'); await M.ready
mkdirSync(to, { recursive: true })
const TYPES = { '<f4': Float32Array, '|u1': Uint8Array, '<u4': Uint32Array }
for (const f of readdirSync(from).filter(f => f.endsWith('.raw'))) {
  const b = readFileSync(`${from}/${f}`), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)), A = {}
  for (const [k, [o, t, c]] of Object.entries(h.arrays)) { const T = TYPES[t]; A[k] = new T(b.buffer.slice(b.byteOffset + 4 + n + o, b.byteOffset + 4 + n + o + c * T.BYTES_PER_ELEMENT)) }
  const V = A.pos.length / 3, at = new Float32Array(V * 6)
  for (let i = 0; i < V; i++) { at.set(A.nrm.subarray(i * 3, i * 3 + 3), i * 6); at.set(A.uv.subarray(i * 2, i * 2 + 2), i * 6 + 3); at[i * 6 + 5] = A.tint[i] / 255 }
  const cut = (idx, tris, err, flags) => tris * 3 >= idx.length ? idx : M.simplifyWithAttributes(idx, A.pos, 3, at, 6, [.3, .3, .3, 1.2, 1.2, 1], null, Math.floor(tris) * 3, err, flags)[0]
  const fine = h.name === 'rider', want = fine ? [24000] : [12000, 4000, 900]
  const lods = want.map((t, i) => cut(A.idx, t, [.01, .03, .15][i], i > 1 ? ['Prune', 'Permissive'] : []))
  // keep only the vertices that are used, in order of use
  const map = new Int32Array(V).fill(-1), old = []; for (const l of lods) for (const i of l) if (map[i] < 0) { map[i] = old.length; old.push(i) }
  const N = old.length, out = { pos: new Int16Array(N * 4), nrm: new Int8Array(N * 4), uv: new Uint16Array(N * 2), bone: new Uint8Array(N * 4), wgt: new Uint8Array(N * 4) }
  old.forEach((o, i) => { for (let a = 0; a < 3; a++) { out.pos[i * 4 + a] = Math.round(A.pos[o * 3 + a] * 8192); out.nrm[i * 4 + a] = Math.round(A.nrm[o * 3 + a] * 127) }
    out.pos[i * 4 + 3] = A.tint[o]; for (let a = 0; a < 2; a++) out.uv[i * 2 + a] = Math.round(Math.min(1, Math.max(0, A.uv[o * 2 + a])) * 65535)
    for (let a = 0; a < 4; a++) { out.bone[i * 4 + a] = A.bone[o * 4 + a]; out.wgt[i * 4 + a] = A.wgt[o * 4 + a] } })
  out.idx = Uint16Array.from(lods.flatMap(l => [...l].map(i => map[i]))); if (A.anim) out.anim = A.anim
  const head = { name: h.name, bones: h.bones, parent: h.parent, joints: h.joints, height: h.height, frames: h.frames, stride: h.stride, lods: lods.map(l => l.length), arrays: {} }
  let o = 0; const parts = []; for (const [k, a] of Object.entries(out)) { const x = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc((4 - x.length % 4) % 4); head.arrays[k] = [o, a.constructor.name, a.length]; o += x.length + pad.length; parts.push(x, pad) }
  let j = JSON.stringify(head); j += ' '.repeat((4 - Buffer.byteLength(j) % 4) % 4); const l = Buffer.alloc(4); l.writeUInt32LE(j.length)
  // written as text, because some hosts serve unknown binary files only as downloads
  const all = Buffer.concat([l, Buffer.from(j), ...parts]); writeFileSync(`${to}/${h.name}.json`, JSON.stringify({ about: 'Mesh, skin weights and walk of one person, packed by scripts/pack_people.mjs', base64: all.toString('base64') }) + '\n'); copyFileSync(`${from}/${h.name}.webp`, `${to}/${h.name}.webp`)
  console.log(h.name, N, 'verts', lods.map(l => l.length / 3).join('/'), 'tris', (all.length / 1024 | 0) + ' KB')
}
