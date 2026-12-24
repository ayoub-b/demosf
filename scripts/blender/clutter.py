"""What lies about on the pavements, from scanned models by Poly Haven (CC0): lightened to two levels of detail, their pictures laid on one sheet.
usage: python clutter.py <folder with <name>/<name>.gltf at 1k> <out .bin> <out albedo .webp> <out normal+roughness .webp> [preview.png]"""
import bpy, bmesh, sys, os, json, struct, math, random, numpy as np
from mathutils import Vector, Matrix
from PIL import Image
src, dst, sheet, bumps = sys.argv[1:5]; SIZE = 2048; U = 256; random.seed(4)
# name: model, which of its objects (prefixes; None is all), triangles near and far, tiles on the sheet (2 is twice as fine)
A = dict(chair=('plastic_monobloc_chair_01', None, 1100, 220, 2), table=('round_wooden_table_02', None, 700, 160, 1), tea=('tea_set_01', None, 1500, 0, 1), crateb=('plastic_crate_02', None, 1000, 60, 1),
  box=('cardboard_box_01', None, 500, 60, 2), bag=('trashbag', None, 900, 120, 2), bin=('metal_trash_can', ('metal_trash_can', 'metal_trash_can_ha', 'metal_trash_can_li'), 900, 90, 1), power=('power_box_01', None, 900, 60, 1), util=('utility_box_01', None, 700, 50, 1), utilb=('utility_box_02', None, 800, 50, 1), gas=('small_lpg_tank', None, 900, 130, 1),
  basket=('wicker_basket_01', None, 1400, 90, 1), barrier=('concrete_road_barrier', None, 700, 60, 1), car=('covered_car', None, 5200, 900, 2), planter=('planter_box_02', None, 700, 60, 1), plant=('potted_plant_02', None, 4600, 800, 1), sprig=('potted_plant_04', None, 1400, 200, 1), cement=('cement_bag', None, 500, 60, 1),
  wood=('wooden_crate_01', ('wooden_crate_01',), 900, 60, 1), truck=('hand_truck', None, 1500, 150, 1), tyre=('old_tyre', None, 900, 120, 1), jerry=('plastic_jerrycan', None, 700, 70, 1), jug=('plastic_bottle_gallon', None, 420, 50, 1), broom=('plastic_broom', None, 700, 60, 1), barrel=('barrel_03', None, 900, 90, 1), stool=('painted_wooden_stool', None, 500, 60, 1), bench=('painted_wooden_bench', None, 630, 90, 1),
  board=('standing_chalkboard_01', None, 700, 60, 1), ladder=('wooden_ladder_02', None, 900, 110, 1), ball=('dirty_football', None, 420, 60, 1), apple=('food_apple_01', None, 90, 0, 1), lime=('food_lime_01', None, 80, 0, 1), pome=('food_pomegranate_01', None, 110, 0, 1), lemon=('lemon', None, 80, 0, 1), onion=('yellow_onion', None, 80, 0, 1), banana=('bananas', ('bananas_bunch',), 700, 90, 1), pot=('ceramic_pot', None, 700, 90, 1), wiremesh=('metal_stool_02', None, 900, 110, 1))
free = np.zeros((SIZE // U, SIZE // U), bool); albedo = np.zeros((SIZE, SIZE, 4), 'u1'); albedo[..., 3] = 255; nr = np.zeros((SIZE, SIZE, 3), 'u1'); nr[...] = (128, 128, 200); tiles = {}
def tile(key, k):
    if key in tiles: return tiles[key], False
    n = free.shape[0]
    for y in range(n - k + 1):
        for x in range(n - k + 1):
            if not free[y:y + k, x:x + k].any(): free[y:y + k, x:x + k] = True; tiles[key] = (x, y, k); return tiles[key], True
    raise SystemExit('the sheet is full at ' + str(key))
def picture(img, s): return np.asarray(Image.open(bpy.path.abspath(img.filepath)).convert('RGBA').resize((s, s), Image.LANCZOS)) if img else None
def linked(node, name):
    i = node.inputs.get(name); seen = set(); todo = [l.from_node for l in i.links] if i else []
    while todo:
        q = todo.pop()
        if q.type == 'TEX_IMAGE': return q.image
        if q.name in seen: continue
        seen.add(q.name); todo += [l.from_node for j in q.inputs for l in j.links]
def lay(mat, k):
    (x, y, k), new = tile(mat.name, k)
    if not new: return x, y, k
    b = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); s = k * U
    c = picture(linked(b, 'Base Color'), s) if b else None; n = picture(linked(b, 'Normal'), s) if b else None; r = picture(linked(b, 'Roughness'), s) if b else None; cut = b and b.inputs['Alpha'].is_linked
    if c is None: v = [int(255 * q ** .4545) for q in b.inputs['Base Color'].default_value[:3]] if b else [180] * 3; c = np.zeros((s, s, 4), 'u1'); c[...] = (*v, 255)
    c = c.astype(float); ao = r[..., :1] / 255. if r is not None else 1; c[..., :3] *= .45 + .55 * ao
    if not cut: c[..., 3] = 255
    if mat.name.startswith('covered_car'): g = c[..., :3].mean(2, keepdims=True); c[..., :3] = np.clip(58 + g * 2.6, 0, 235) * [1.0, .97, .91]  # a pale dust sheet
    X, Y = x * U, y * U; albedo[Y:Y + s, X:X + s] = np.clip(c, 0, 255); 
    if n is not None: nr[Y:Y + s, X:X + s, :2] = n[..., :2]
    if r is not None: nr[Y:Y + s, X:X + s, 2] = np.clip(r[..., 1], 60, 255)
    return x, y, k
def load(name):
    """All chosen objects as one mesh with coordinates on the sheet."""
    f, want, near, far, k = A[name]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/{f}/{f}.gltf'); obs = [o for o in bpy.data.objects if o.type == 'MESH' and (not want or any(o.name == w or (o.name.startswith(w) and 'rust' not in o.name and 'lid' not in o.name) for w in want))]
    for o in obs:
        me = o.data; me.transform(o.matrix_world); at = [lay(s.material, k if 'wheel' not in o.name and '.001' not in s.material.name else 1) for s in o.material_slots if s.material] or [(0, 0, 1)]; uv = me.uv_layers[0].data; 
        for p in me.polygons:
            x, y, q = at[min(p.material_index, len(at) - 1)]
            for i in p.loop_indices: a, b = uv[i].uv; a, b = min(max(a % 1 if abs(a) > 1.001 or a < -.001 else a, .004), .996), min(max(b % 1 if abs(b) > 1.001 or b < -.001 else b, .004), .996); uv[i].uv = ((x + a * q) * U / SIZE, (y + (1 - b) * q) * U / SIZE)
        o.parent = None; o.matrix_world = Matrix(); me.materials.clear(); me.uv_layers[0].name = 'UVMap'
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); return o, near, far
def slim(o, want):
    n = len(o.data.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / n); dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(50)) if hasattr(me, 'set_sharp_from_angle') else None
    v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); L = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', L); t = np.array([p.loop_indices[:] for p in me.polygons if p.loop_total == 3]); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); N = np.array([c.vector[:] for c in me.corner_normals]); t = t.ravel(); out = (v[L[t]], N[t], uv.reshape(-1, 2)[t], np.ones((len(t), 4))); o.modifiers.remove(m); return out
def lid():
    """A cast-iron cover is flat: a picture of it from above on a disc."""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/water_manhole_cover/water_manhole_cover.gltf'); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = U; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); sc.world = w; w.color = (.9, .9, .9)
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.data.type = 'ORTHO'; c.data.ortho_scale = .72; c.location = (0, 0, 2); sc.collection.objects.link(c); sc.camera = c; l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 1.6; l.rotation_euler = (.7, .5, 0); sc.collection.objects.link(l); p = os.path.splitext(dst)[0] + '-lid.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True)
    a = np.asarray(Image.open(p).convert('RGBA')); os.remove(p); (x, y, k), _ = tile('lid', 1); X, Y = x * U, y * U; albedo[Y:Y + U, X:X + U] = a; albedo[Y:Y + U, X:X + U, 3] = 255; nr[Y:Y + U, X:X + U] = (128, 128, 150); P, V = [], []
    for i in range(28):
        for q in ((0, 0), (math.cos(i / 28 * math.tau), math.sin(i / 28 * math.tau)), (math.cos((i + 1) / 28 * math.tau), math.sin((i + 1) / 28 * math.tau))): P.append((q[0] * .345, q[1] * .345, 0)); V.append(((x + .5 + q[0] * .47) * U / SIZE, (y + .5 - q[1] * .47) * U / SIZE))
    return np.array(P), np.tile([0, 0, 1.], (len(P), 1)), np.array(V), np.ones((len(P), 4))
G = {'lid': lid(), 'lid0': None}
for name in A: o, near, far = load(name); G[name] = slim(o, near); G[name + '0'] = slim(o, far) if far else None; print(name, len(G[name][0]) // 3, len(G[name + '0'][0]) // 3 if far else 0, flush=True)
def put(q, m, tint=(1, 1, 1)): P, N, V, C = q; R = np.array(m.to_3x3()); s = m.median_scale; return P @ R.T + np.array(m.translation), N @ (R / s).T, V, C * np.array([*tint, 1])
def join(*l): return tuple(np.concatenate(z) for z in zip(*[q for q in l if q is not None]))
def at(x=0, y=0, z=0, yaw=0, s=1, tilt=(0, 0)): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Scale(s, 4)
rnd = random.uniform
def heap(box, fruit, nx, ny, sx, sy, z, tint=(1, 1, 1), s=1, bump=.05, colour=(1, 1, 1)):
    l = [put(G[box], Matrix(), colour)]
    for i in range(nx):
        for j in range(ny): x, y = ((i + .5) / nx * 2 - 1) * sx, ((j + .5) / ny * 2 - 1) * sy; h = z + bump * (1 - (x / sx) ** 2) * (1 - (y / sy) ** 2); k = rnd(.86, 1.06); l.append(put(G[fruit], at(x + rnd(-.008, .008), y + rnd(-.008, .008), h + rnd(-.008, .008), rnd(0, 6.3), s * rnd(.92, 1.08), (rnd(-1.4, 1.4), rnd(-1.4, 1.4))), tuple(c * k for c in tint)))
    hi = join(*l); lo = list(put(G[box + '0'], Matrix(), colour)); q = [(-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)]; V = G[fruit][2]; u0 = V.mean(0); f = np.array([[*q[i], z + .02] for i in (0, 1, 2, 0, 2, 3)]); lo = join(tuple(lo), (f, np.tile([0, 0, 1.], (6, 1)), np.tile(u0, (6, 1)) + np.random.rand(6, 2) * .004, np.ones((6, 4)) * np.array([*tint, 1]) * [.8, .8, .8, 1])); return hi, lo
for k in ('bin', 'bin0'): G[k] = put(G[k], at(-.5)) # it stood beside its own middle
O = {}
for k in ('chair', 'table', 'crateb', 'box', 'bin', 'power', 'util', 'utilb', 'barrier', 'car', 'lid', 'plant', 'sprig', 'wood', 'truck', 'tyre', 'jerry', 'broom', 'barrel', 'stool', 'bench', 'board', 'ladder', 'ball', 'pot', 'wiremesh'): O[k] = (G[k], G[k + '0'])
O['tea'] = (put(G['tea'], at(0, 0, .75, .4, .8)), None)
two = lambda f: (f(''), f('0'))
O['bags'] = two(lambda e: join(put(G['bag' + e], at(0, 0, 0, .3, 1.25)), put(G['bag' + e], at(.55, .12, 0, 2.1, 1.1)), put(G['bag' + e], at(.24, .1, .42, 4.0, .95, (.3, .2))), put(G['box' + e], at(-.5, .1, 0, .7, 1.15))))
O['bagsb'] = two(lambda e: join(put(G['bag' + e], at(0, 0, 0, 1.3, 1.2)), put(G['bag' + e], at(-.5, -.05, 0, 3.6, 1.35)), put(G['bag' + e], at(.5, .1, 0, 5., 1.)), put(G['bag' + e], at(-.2, .4, .05, 2., 1.2)), put(G['jug' + e], at(.35, -.38, .05, .4, 1, (1.5, 0))), put(G['box' + e], at(.3, .5, .3, 1.9, 1.05, (.2, .1)))))
O['gas'] = two(lambda e: join(*[put(G['gas' + e], at((i - 1.5) * .44 + rnd(-.02, .02), rnd(-.04, .04), 0, rnd(0, 6), 1), c) for i, c in enumerate(((.55, .72, 1.), (.55, .72, 1.), (1., .62, .5), (.55, .72, 1.)))]))
O['jugs'] = two(lambda e: join(*[put(G['jug' + e], at((i % 4 - 1.5) * .19, (i // 4 - .5) * .16, 0, rnd(-.3, .3), 1.1)) for i in range(8)]))
O['cement'] = two(lambda e: join(*[put(G['cement' + e], at((i % 2 - .5) * .52 + rnd(-.03, .03), rnd(-.05, .05), (i // 2) * .15, rnd(-.12, .12) + (i // 2 % 2) * 3.14, 1)) for i in range(7)]))
O['boxes'] = two(lambda e: join(put(G['box' + e], at(0, 0, 0, .1, 1.5)), put(G['box' + e], at(.62, .05, 0, 1.5, 1.35)), put(G['box' + e], at(.1, .02, .5, -.3, 1.2)), put(G['box' + e], at(-.5, .1, 0, .6, .9))))
O['stack'] = two(lambda e: join(*[put(G['crateb' + e], at(rnd(-.015, .015), rnd(-.015, .015), i * .235, rnd(-.05, .05))) for i in range(4)]))
O['stackb'] = two(lambda e: join(*[put(G['crateb' + e], at((k - .5) * .53, rnd(-.01, .01), i * .235, rnd(-.04, .04))) for k in range(2) for i in range(5 - k * 2)]))
O['chairs'] = two(lambda e: join(*[put(G['chair' + e], at(0, i * .055, i * .075, 0)) for i in range(5)]))
def planted(e):
    l = [G['planter' + e]]; P = G['plant' + e]; top = P[0][:, 2] > .27; tri = np.repeat(top.reshape(-1, 3).all(1), 3); leaves = tuple(q[tri] for q in P); return join(*l, *[put(leaves, at((i - .5) * .52, -.05, .02, i * 2.1, 1.05)) for i in range(2)])
O['planter'] = two(planted)
O['oranges'] = heap('crateb', 'lemon', 6, 5, .20, .15, .21, (1.05, .56, .10), 1.12); O['lemons'] = heap('crateb', 'lemon', 6, 5, .20, .15, .21); O['apples'] = heap('crateb', 'apple', 5, 4, .19, .145, .19); O['onions'] = heap('crateb', 'onion', 6, 5, .20, .15, .21); O['limes'] = heap('crateb', 'lime', 6, 5, .20, .15, .22, s=.9); O['pomes'] = heap('crateb', 'pome', 4, 3, .17, .13, .18)
O['bananas'] = (join(G['crateb'], *[put(G['banana'], at((i - .5) * .2, 0, .24, i * 2.6 + .4, .95)) for i in range(2)]), join(G['crateb0'], *[put(G['banana0'], at((i - .5) * .2, 0, .24, i * 2.6 + .4, .95)) for i in range(2)]))
O['basket'] = heap('basket', 'lemon', 4, 3, .13, .10, .09, (1.05, .56, .10), 1.1, .04)
# ---- pack
head, blob = {}, b''
def pack(name, q):
    global blob
    P, N, V, C = q; P = P[:, [0, 2, 1]] * [1, 1, -1]; N = N[:, [0, 2, 1]] * [1, 1, -1]; N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); S = np.abs(P).max() / 32000
    row = np.concatenate([np.round(P / S), np.round(N * 126), np.round(V * 65535), np.round(np.clip(C / 1.1, 0, 1) * 255)], 1).astype(int); u, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); u = u[order]; I = rank[inv].reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; n = len(u); assert n < 65536, name
    b = np.concatenate([u[:, :3], np.zeros((n, 1), int)], 1).astype('<i2').tobytes() + np.concatenate([u[:, 3:6], np.zeros((n, 1), int)], 1).astype('i1').tobytes() + u[:, 6:8].astype('<u2').tobytes() + u[:, 8:12].astype('u1').tobytes() + I.astype('<u2').tobytes(); b += b'\0' * (-len(b) % 4); head[name] = [len(blob), n, I.size, float(S)]; blob += b
for k, (a, b) in O.items():
    pack(k, a)
    if b is not None and len(b[0]): pack(k + '0', b)
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(dst, 'wb').write(struct.pack('<I', len(j)) + j + blob); Image.fromarray(albedo).save(sheet, quality=82, method=6); Image.fromarray(nr).save(bumps, quality=80, method=6)
print(os.path.getsize(dst), os.path.getsize(sheet), os.path.getsize(bumps), 'bytes;', len(O), 'things;', int(free.sum()), 'tiles of', free.size, {k: len(a[0]) // 3 for k, (a, b) in O.items()})
