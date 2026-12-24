"""Lets a person's clothes hang and blow like cloth. The body moves through its cycle (pedalling or walking); shirt, trousers or djellaba are simulated over it and one
loop is stored: how far each point strays from where the skeleton alone would put it, before the skeleton moves it. So the clothes still follow every other movement.
usage: python cloth.py <person.json> <out.json> [poses.json]   with poses.json (poses.mjs) the person rides, without it the walk in the file is used."""
import sys, os, json, base64, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tools import *
from mathutils.kdtree import KDTree
src, dst = sys.argv[1:3]; poses = sys.argv[3] if len(sys.argv) > 3 else None; RIDE = bool(poses)
b = base64.b64decode(json.load(open(src))['base64']); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); TY = dict(Int16Array='<i2', Int8Array='i1', Uint16Array='<u2', Uint8Array='u1', Float32Array='<f4'); A = {k: np.frombuffer(b, TY[t], c, 4 + n + o) for k, (o, t, c) in H['arrays'].items()}
P4 = A['pos'].reshape(-1, 4); X = P4[:, :3] / 8192.; tint = P4[:, 3]; F = A['idx'][:H['lods'][0]].reshape(-1, 3).astype(int); UV = A['uv'].reshape(-1, 2) / 65535.; BI = A['bone'].reshape(-1, 4).astype(int); BW = A['wgt'].reshape(-1, 4) / 255.; BW /= BW.sum(1, keepdims=True)
if RIDE: M = np.array(json.load(open(poses))).reshape(-1, len(H['bones']), 3, 4)
else: B = len(H['bones']); M = A['anim'].reshape(-1, B, 3, 4)[:H['frames']]
STEPS = len(M); KEEP = 12 if RIDE else 16
def skin(x, bi, bw, m): S = np.einsum('vk,vkij->vij', bw, m[bi]); return np.einsum('vij,vj->vi', S[:, :, :3], x) + S[:, :, 3], S[:, :, :3]
to = lambda p: p[:, [0, 2, 1]] * [1, -1, 1]; fro = lambda p: p[:, [0, 2, 1]] * [1, 1, -1]  # to Blender's axes and back
cloth = tint > 0; used = np.zeros(len(X), bool); FA = A['idx'].reshape(-1, 3).astype(int); used[FA.ravel()] = True; # the coarser versions have points of their own
key, inv = np.unique(P4[:, :3], axis=0, return_inverse=True); inv = inv.reshape(-1)
par = np.arange(len(key))
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for f in inv[FA]: r = find(f[0]); par[find(f[1])] = r; par[find(f[2])] = r
root = np.array([find(i) for i in range(len(key))])[inv]; parts = [r for r in np.unique(root[cloth & used]) if (root == r).sum() > 200]
SET, SPIN = 46, STEPS; END = SET + SPIN + STEPS
def pc2(path, frames):
    with open(path, 'wb') as f: f.write(b'POINTCACHE2\0' + struct.pack('<iiffi', 1, len(frames[0]), 0., 1., len(frames))); [f.write(q.astype('<f4').tobytes()) for q in frames]
def cached(name, faces, frames):
    me = bpy.data.meshes.new(name); me.from_pydata(frames[0].tolist(), [], faces.tolist()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); p = f'{tmp}/{name}.pc2'; pc2(p, frames); m = o.modifiers.new('c', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = p; m.frame_start = 1; m.interpolation = 'LINEAR'; return o
def track(x, bi, bw):
    """From the standing body into the cycle, then round and round."""
    a = [skin(x, bi, bw, m)[0] for m in M]; o = []
    for f in range(END + 2):
        if f < 26: t = f / 26; t = t * t * (3 - 2 * t); o.append(to(x * (1 - t) + a[0] * t))
        elif f < SET: o.append(to(a[0]))
        else: o.append(to(a[(f - SET) % STEPS]))
    return o
def even(x, f, edge):
    """The garment again, smooth and in triangles of one size: thin ones crumple."""
    import pymeshlab as ml
    s = ml.MeshSet(verbose=False); s.add_mesh(ml.Mesh(x, f)); s.meshing_repair_non_manifold_edges(); s.apply_filter('meshing_isotropic_explicit_remeshing', iterations=6, targetlen=ml.PureValue(edge), checksurfdist=False, featuredeg=60, adaptive=False)
    s.apply_filter('apply_coord_laplacian_smoothing', stepsmoothnum=3, boundary=False, cotangentweight=False); s.meshing_remove_unreferenced_vertices(); m = s.current_mesh(); v, t = np.array(m.vertex_matrix()), np.array(m.face_matrix()).astype(int); e, c = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0, return_counts=True); e = e[c == 1]
    for _ in range(12): a = np.zeros_like(v); k = np.zeros(len(v)); np.add.at(a, e[:, 0], v[e[:, 1]]); np.add.at(a, e[:, 1], v[e[:, 0]]); np.add.at(k, e.ravel(), 1); q = k == 2; v[q] = v[q] * .5 + a[q] / 4 # straight hems
    return v, t
def tailor(job):
    no, r = job; geo = []; global tmp; tmp = tempfile.mkdtemp()
    fresh(); sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = END + 1; sc.render.fps = 30; fs = np.where(root[F[:, 0]] == r)[0]; vs = np.unique(F[fs]); W, first, wi = np.unique(inv[vs], return_index=True, return_inverse=True); wi = wi.reshape(-1); at = vs[first]; loc = np.full(len(X), -1); loc[vs] = wi; f = loc[F[fs]]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if RIDE and X[at][:, 1].min() > .8: # a shirt long enough to cover the belt
        yy = X[vs, 1]; lo = yy.min(); X[vs, 1] = yy - .085 * np.clip(1 - (yy - lo) / .3, 0, 1)
    x, bi, bw = X[at], BI[at], BW[at]; x0, f0, bi0, bw0 = x, f, bi, bw; 
    from mathutils.bvhtree import BVHTree
    b0 = BVHTree.FromPolygons([Vector(p) for p in x0], f0.tolist()); no_ = np.cross(x0[f0[:, 1]] - x0[f0[:, 0]], x0[f0[:, 2]] - x0[f0[:, 0]]); ar = np.linalg.norm(no_, axis=1); no_ /= ar[:, None] + 1e-12; mid = x0[f0].mean(1); lined = np.zeros(len(f0), bool)
    for k in range(len(f0)): # a lining faces the body: whatever it looks at is the other side of the garment, and its back lies against the cloth
        a = b0.ray_cast(Vector(mid[k] + no_[k] * .004), Vector(no_[k]), .6)[0]; c = b0.ray_cast(Vector(mid[k] - no_[k] * .0004), Vector(-no_[k]), .03)[0]; lined[k] = a is not None and c is not None
    print('lining', round((ar * lined).sum() / ar.sum(), 2)); keepf = f0 if (ar * lined).sum() / ar.sum() < .2 else f0[~lined]
    if len(keepf) < len(f0): # drop the crumbs
        import pymeshlab as ml
        s_ = ml.MeshSet(verbose=False); s_.add_mesh(ml.Mesh(x0, keepf)); s_.meshing_remove_connected_component_by_face_number(mincomponentsize=60); s_.meshing_remove_unreferenced_vertices(); m_ = s_.current_mesh(); x, f = m_.vertex_matrix(), m_.face_matrix()
    x, f = even(x, f, .017 if RIDE else .024)
    bvh = BVHTree.FromPolygons([Vector(p) for p in x0], f0.tolist()); mine = np.where(used & cloth & (root == r))[0]
    def near(p): c, _, i, _ = bvh.find_nearest(Vector(p)); a, bb, cc = x0[f0[i]]; e0, e1, e2 = bb - a, cc - a, np.array(c) - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; D = d00 * d11 - d01 * d01 or 1e-12; v = (d11 * d20 - d01 * d21) / D; w = (d00 * d21 - d01 * d20) / D; return i, np.clip([1 - v - w, v, w], 0, 1)
    full = np.zeros((len(x), len(H['bones'])))
    for k, p in enumerate(x): i, q = near(p); [np.add.at(full[k], bi0[f0[i][z]], bw0[f0[i][z]] * q[z]) for z in range(3)]
    nb = [set() for _ in x]; [(nb[a].update((b_, c_)), nb[b_].update((a, c_)), nb[c_].update((a, b_))) for a, b_, c_ in f.tolist()]; nb = [list(q) for q in nb]
    for _ in range(3): full = np.array([full[k] * .4 + full[q].mean(0) * .6 if q else full[k] for k, q in enumerate(nb)])
    bi = np.argsort(-full, 1)[:, :4]; bw = np.take_along_axis(full, bi, 1); bw /= bw.sum(1, keepdims=True); y0, y1 = x[:, 1].min(), x[:, 1].max(); wide = tint[at[0]] > 200; shirt = y0 > .8 and not wide; frames = track(x, bi, bw)
    # the body under it: the garment itself, a finger narrower
    me = bpy.data.meshes.new('t'); me.from_pydata(to(x).tolist(), [], f.tolist()); nr = np.zeros(len(x) * 3); me.vertices.foreach_get('normal', nr); nr = fro(nr.reshape(-1, 3)); inner = x - nr * (.004 if not wide else .03)
    if shirt: inner = x + nr * (np.clip(1 - (x[:, 1] - y0) / .16, 0, 1) * .020 - .004)[:, None] # the tail hangs outside the belt
    if wide: inner = x * 1; inner[:, [0, 2]] *= .55  # legs under a djellaba: a slim body
    body = cached('body', f, track(inner, bi, bw)); body.modifiers.new('s', 'COLLISION'); body.collision.thickness_outer = .003; body.collision.cloth_friction = 12
    o = cached('cloth', f, frames); g = o.vertex_groups.new(name='pin'); h = (x[:, 1] - y0) / (y1 - y0); side = np.abs(x[:, 0])
    if shirt: pin = np.clip((h - .86) / .10, 0, 1); sleeve = np.clip((side - .19) / .05, 0, 1); pin = np.maximum(pin * (1 - sleeve * .6), .05 + .22 * sleeve)
    elif wide: pin = np.clip((h - .80) / .15, 0, 1) if y0 < .5 else np.clip((h - .72) / .2, .02, 1)
    else: pin = np.maximum(np.clip((h - .90) / .06, 0, 1), .10 + .25 * np.clip((.12 - h) / .12, 0, 1))
    for i, w in enumerate(pin): g.add([i], float(w), 'REPLACE')
    c = o.modifiers.new('k', 'CLOTH'); q = c.settings; q.quality = 8; q.mass = .16 if shirt else .30; q.air_damping = 1.2
    q.tension_stiffness = q.compression_stiffness = 14; q.shear_stiffness = 6; q.bending_stiffness = .8 if shirt else 2.4; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.2; q.shrink_min = -.036 if shirt else -.034 if not wide else -.02; c.collision_settings.distance_min = .003; c.collision_settings.collision_quality = 4; c.collision_settings.use_self_collision = False
    bpy.ops.object.effector_add(type='WIND', location=(0, 5, 1)); w = bpy.context.object; w.rotation_euler = (math.radians(98), 0, 0); w.field.strength = 120 if RIDE else 45; w.field.noise = 2.2; w.field.flow = .4; w.field.seed = 3
    c.point_cache.frame_start = 1; c.point_cache.frame_end = END + 1; dg = bpy.context.evaluated_depsgraph_get(); keep = {}; plain = {}
    for fr in range(1, END + 2):
        sc.frame_set(fr)
        if fr > SET:
            e = o.evaluated_get(dg).to_mesh(); v = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', v); keep[fr] = fro(v.reshape(-1, 3))
    c.show_viewport = False; sc.frame_set(1); dg.update(); e = o.evaluated_get(dg).to_mesh(); v = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', v); rest = fro(v.reshape(-1, 3)); faces = [tuple(p.vertices) for p in e.polygons]
    # one loop; its end runs softly into its beginning
    base = SET + 1; loop = []
    for k in range(STEPS): t = max(0, (k - STEPS * .66) / (STEPS * .34)); a = keep[base + STEPS + k]; loop.append(a * (1 - t) + keep[base + k] * t)
    step = STEPS / KEEP; loop = [loop[int(k * step)] for k in range(KEEP)]; print('stray', np.abs(loop[0] - loop[-1]).max(), 'nan', np.isnan(loop[0]).any(), len(rest), 'points')
    if RIDE:
        u = np.arange(len(x)); T = f; R0, BI2, BW2 = x, bi, bw; fo = F[fs]; fo = fo[(loc[fo][:, 0] != loc[fo][:, 1]) & (loc[fo][:, 1] != loc[fo][:, 2]) & (loc[fo][:, 0] != loc[fo][:, 2])]; tex = []
        for t in T: # each face reads its picture from one piece only
            i, _ = near(R0[t].mean(0)); a = X[fo[i]]; ua = UV[fo[i]]; G = np.linalg.pinv(np.stack([a[1] - a[0], a[2] - a[0]], 1))
            for q in t: j, bc = near(R0[q]); same = np.linalg.norm(UV[fo[j]].mean(0) - ua.mean(0)) < .06; s2 = G @ (R0[q] - a[0]); tex.append(bc @ UV[fo[j]] if same else np.clip(ua[0] + s2[0] * (ua[1] - ua[0]) + s2[1] * (ua[2] - ua[0]), ua.min(0) - .012, ua.max(0) + .012))
        tex = np.array(tex)
    else: # the crowd keeps its own points; they only learn to stray, as the cloth around them does on average
        T = tex = None; R0, BI2, BW2 = x, bi, bw; u = np.arange(len(x))
    def normals(p, fa): me = bpy.data.meshes.new('n'); me.from_pydata(p.tolist(), [], fa); a = np.zeros(len(p) * 3); me.vertices.foreach_get('normal', a); bpy.data.meshes.remove(me); return a.reshape(-1, 3)
    D, Nn = [], []
    for k in range(KEEP):
        p, S = skin(R0, BI2, BW2, M[int(k * step)]); Si = np.linalg.inv(S); D.append(np.einsum('vij,vj->vi', Si, loop[k][u] - p)); Nn.append(np.einsum('vij,vj->vi', Si, normals(loop[k], f.tolist())[u]))
    D = np.array(D); Nn = np.array(Nn); Nn /= np.linalg.norm(Nn, axis=2, keepdims=True) + 1e-9; print('part', no, 'shirt' if shirt else 'wide' if wide else 'trousers', len(u), 'points; strays', np.round([np.abs(D).mean(), np.percentile(np.abs(D), 99), np.abs(D).max()], 3))
    if not RIDE:
        kd = KDTree(len(x)); [kd.insert(Vector(p), i) for i, p in enumerate(x)]; kd.balance(); n0 = normals(x, f.tolist()); NF = A['nrm'].reshape(-1, 4)[mine, :3] / 127.; W = [kd.find_n(Vector(X[i0]), 10) for i0 in mine]
        ii = np.array([[i for _, i, _ in q] for q in W]); ww = np.array([[1 / (.004 + d) for _, _, d in q] for q in W]); dot = np.einsum('vnc,vc->vn', n0[ii], NF); most = np.sign(np.sum(dot * ww, 1)); ww = ww * np.clip(dot * most[:, None], .001, 1) ** 2; ww /= ww.sum(1, keepdims=True) # a lined garment: only the layer that faces the same way
        D = np.einsum('kvnc,vn->kvc', D[:, ii], ww); Nn = np.einsum('kvnc,vn->kvc', Nn[:, ii], ww) * most[:, None]; Nn /= np.linalg.norm(Nn, axis=2, keepdims=True) + 1e-9; print('faces the right way', (most > 0).mean().round(2), 'mean', np.einsum('vc,vc->v', Nn[0], NF).mean())
    geo.append(dict(R0=R0, BI=BI2, BW=BW2, T=T, tex=tex, D=D, N=Nn, ids=None if RIDE else mine, tint=int(tint[at[0]])))
    sys.stdout.flush(); return geo[0]
import multiprocessing as mp
with mp.get_context('fork').Pool(len(parts), maxtasksperchild=1) as pool: geo = pool.map(tailor, list(enumerate(parts)), 1)
# ---- pack: one row of points per step; three numbers of stray (128ths of LIM), then the direction
D = np.concatenate([g['D'] for g in geo], 1); LIM = float(min(.4, np.percentile(np.abs(D), 99.9))); Nn = np.concatenate([g['N'] for g in geo], 1); arr = {}; head = dict(steps=KEEP, lim=LIM, was=[int(find(r)) for r in parts])
if RIDE: # corners split where the picture has a seam
    at = 0; pos, bone, wgt, uv, idx, ref, no = [], [], [], [], [], [], 0
    for g in geo:
        c = np.concatenate([g['T'].reshape(-1, 1), np.round(g['tex'] * 4096)], 1); q, fi, iv = np.unique(c, axis=0, return_index=True, return_inverse=True); v = q[:, 0].astype(int); pos.append(g['R0'][v]); bone.append(g['BI'][v]); wgt.append(g['BW'][v]); uv.append(g['tex'][fi]); ref.append(v + at); idx.append(iv.reshape(-1) + no); at += len(g['R0']); no += len(q)
    pos, bone, wgt, uv, ref, idx = [np.concatenate(z) for z in (pos, bone, wgt, uv, ref, idx)]; arr.update(pos=np.round(pos * 8192).astype('<i2'), bone=bone.astype('u1'), wgt=np.round(wgt * 255).astype('u1'), uv=np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'), ref=ref.astype('<u2'), idx=idx.astype('<u2'))
else: arr['ids'] = np.concatenate([g['ids'] for g in geo]).astype('<u2')
arr['stray'] = np.clip(np.round(D / LIM * 127), -127, 127).astype('i1'); arr['dir'] = np.round(Nn * 127).astype('i1'); blob = b''; head['arrays'] = {}
for k, a in arr.items(): head['arrays'][k] = [len(blob), {'<i2': 'Int16Array', '|u1': 'Uint8Array', '<u2': 'Uint16Array', '|i1': 'Int8Array'}[a.dtype.str], a.size]; blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); json.dump(dict(about='Clothes simulated by scripts/blender/cloth.py', base64=base64.b64encode(struct.pack('<I', len(h)) + h + blob).decode()), open(dst, 'w')); print(dst, os.path.getsize(dst), 'bytes', {k: a.size for k, a in arr.items()})
