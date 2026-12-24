"""The step-through moped that is everywhere in Morocco: pressed-steel body, leg shields, a small finned engine, chain case, rack. x across, y up, nose to -z, as in the game.
usage: python moped.py <out.bin>      two versions; each point has a colour and how much of the owner's paint it takes"""
import bpy, bmesh, sys, os, json, struct, math, numpy as np
sys.argv = [sys.argv[0]] + sys.argv[1:]; from mathutils import Vector, Matrix
BLACK, RUBBER, STEEL, CHROME, ALU, SEAT = (.022, .022, .024), (.016, .016, .017), (.42, .43, .45), (.66, .67, .69), (.30, .31, .32), (.030, .026, .024)
def build(fine):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; n = 1 if fine else 0; V, F, C = [], [], []
    def add(P, faces, col, tint=0): o = len(V); V.extend(map(tuple, P)); F.extend(tuple(i + o for i in f) for f in faces); C.extend([(*col, tint)] * len(faces))
    def tube(pts, r, col, tint=0, seg=None, sq=(1, 1), smooth=True):
        """A bent tube; r: one radius or one per point; sq: flattened across/along."""
        pts = np.array(pts, float); r = np.broadcast_to(np.array(r, float), len(pts)); t = np.linspace(0, len(pts) - 1, (len(pts) - 1) * (5 if fine else 2) + 1) if smooth and len(pts) > 2 else np.arange(len(pts))
        def cr(a, u): i = min(int(u), len(a) - 2); f = u - i; p0, p1, p2, p3 = a[max(i - 1, 0)], a[i], a[i + 1], a[min(i + 2, len(a) - 1)]; return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
        c = np.array([cr(pts, u) for u in t]); R = np.array([cr(r, u) for u in t]); m = seg or (10 if fine else 5); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); up = np.array([1., 0, 0]) if abs(d[0][0]) < .9 else np.array([0, 0, 1.]); P = []
        for i in range(len(c)): a = np.cross(d[i], up); a /= np.linalg.norm(a) + 1e-9; b = np.cross(a, d[i]); [P.append(c[i] + R[i] * (a * math.cos(k / m * math.tau) * sq[0] + b * math.sin(k / m * math.tau) * sq[1])) for k in range(m)]
        L = len(c); f = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(L - 1) for k in range(m)] + [tuple(range(m))[::-1], tuple((L - 1) * m + k for k in range(m))]; add(P, f, col, tint)
    def lathe(prof, at, col, tint=0, seg=None, axis='x', a0=0, a1=math.tau):
        """prof: (along the axle, radius)."""
        m = seg or (30 if fine else 12); full = a1 - a0 > 6.2; k = m if full else m + 1; P = []
        for x, r in prof:
            for i in range(k): a = a0 + (a1 - a0) * i / m; q = (x, r * math.sin(a), r * math.cos(a)); P.append((at[0] + q[0], at[1] + q[1], at[2] + q[2]) if axis == 'x' else (at[0] + q[1], at[1] + q[2], at[2] + q[0]) if axis == 'z' else (at[0] + q[1], at[1] + q[0], at[2] + q[2]))
        add(P, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(prof) - 1) for j in range(m)], col, tint)
    def puff(cage, faces, col, tint=0, sub=2, solid=0):
        """A soft panel from a coarse cage."""
        me = bpy.data.meshes.new('p'); me.from_pydata([tuple(p) for p in cage], [], faces); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o)
        if solid: m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = solid; m.offset = 0
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = sub if fine else max(0, sub - 1); bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); add([v.co[:] for v in e.vertices], [tuple(p.vertices) for p in e.polygons], col, tint); bpy.data.objects.remove(o)
    def loft(rings, col, tint=0, sub=2): # rings of equal count, closed at both ends
        m = len(rings[0]); P = [p for r in rings for p in r]; f = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(len(rings) - 1) for k in range(m)] + [tuple(range(m))[::-1], tuple((len(rings) - 1) * m + k for k in range(m))]; puff(P, f, col, tint, sub)
    box = lambda x, y, z, w, h, col, tint=0: loft([[(x - w, y - h, z0), (x + w, y - h, z0), (x + w, y + h, z0), (x - w, y + h, z0)] for z0 in z], col, tint, 0)
    ZF, ZR, R = -.62, .60, .285
    for z in (ZF, ZR): # wheels
        lathe([(-.020, .222), (-.032, .243), (-.030, .268), (-.014, .283), (.014, .283), (.030, .268), (.032, .243), (.020, .222)], (0, R, z), RUBBER); lathe([(-.020, .222), (-.024, .214), (-.010, .204), (.010, .204), (.024, .214), (.020, .222)], (0, R, z), CHROME); lathe([(-.055, .001), (-.055, .030), (-.040, .052), (.040, .052), (.055, .030), (.055, .001)], (0, R, z), ALU, 0, 16 if fine else 8)
        if fine:
            for i in range(28): a, b = i / 28 * math.tau, (i + (1.6 if i % 2 else -1.6)) / 28 * math.tau; s = .034 if i % 4 < 2 else -.034; tube([(s, R + .045 * math.sin(a), z + .045 * math.cos(a)), (0, R + .208 * math.sin(b), z + .208 * math.cos(b))], .0016, CHROME, 0, 3)
        else: [tube([(0, R + .2 * math.sin(a), z + .2 * math.cos(a)), (0, R - .2 * math.sin(a), z - .2 * math.cos(a))], .006, STEEL, 0, 3) for a in (0, .8, 1.6, 2.4)]
    def guard(z, a0, a1, w, r, lip): # mudguards: an arched section swept round the wheel
        m = 16 if fine else 7; prof = [(-w, r - lip), (-w, r), (-w * .7, r + .017), (0, r + .024), (w * .7, r + .017), (w, r), (w, r - lip)]; lathe(prof, (0, R, z), (1, 1, 1), 1, m, 'x', a0, a1)
    guard(ZF, .62, 3.35, .052, .308, .035); guard(ZR, -.30, 2.1, .062, .312, .02)
    for s in (-1, 1): # fork: pressed legs, leading links
        tube([(s * .040, .80, -.455), (s * .066, .56, -.530), (s * .070, .33, -.590), (s * .070, .275, -.575)], [.026, .030, .024, .018], (1, 1, 1), 1, None, (1.25, .8)); tube([(s * .070, .290, -.560), (s * .064, R, ZF)], .016, BLACK); tube([(s * .33, 1.005, -.270), (s * .20, 1.045, -.330), (s * .07, 1.02, -.390), (0, 1.0, -.400)], .0115, CHROME); tube([(s * .345, 1.0, -.262), (s * .235, 1.036, -.312)], [.0175, .0165], RUBBER)
        tube([(s * .27, 1.03, -.325), (s * .335, 1.015, -.330)], [.006, .004], CHROME, 0, 5); tube([(s * .20, 1.045, -.332), (s * .255, 1.13, -.325), (s * .275, 1.175, -.322)], .0042, CHROME, 0, 5); lathe([(-.006, .001), (-.010, .034), (.004, .046), (.010, .040), (.010, .001)], (s * .275, 1.215, -.320), BLACK, 0, 16 if fine else 8, 'z')
        tube([(s * .10, .845, -.480), (s * .135, .845, -.480)], .005, BLACK, 0, 5); lathe([(-.022, .001), (-.022, .014), (0, .021), (.018, .018), (.022, .001)], (s * .150, .845, -.490), (.62, .20, .02), 0, 12 if fine else 6, 'z')
        cage = [[(s * .035, .84, -.395), (s * .115, .815, -.385), (s * .150, .76, -.350)], [(s * .035, .66, -.395), (s * .160, .65, -.365), (s * .215, .62, -.310)], [(s * .035, .48, -.365), (s * .175, .46, -.330), (s * .235, .45, -.270)], [(s * .035, .33, -.290), (s * .160, .315, -.245), (s * .215, .315, -.190)], [(s * .035, .285, -.200), (s * .140, .275, -.150), (s * .185, .280, -.100)]]; puff([p for r in cage for p in r], [(i * 3 + k, i * 3 + k + 1, (i + 1) * 3 + k + 1, (i + 1) * 3 + k) for i in range(4) for k in range(2)], (.60, .59, .55), 0, 2, .008) # leg shields, cream
        tube([(s * .07, .235, .02), (s * .235, .235, .02)], .011, BLACK, 0, 6); tube([(s * .15, .235, .02), (s * .245, .235, .02)], .019, RUBBER, 0, 6)
        tube([(s * .115, .585, .56), (s * .118, .30, ZR)], [.020, .018], CHROME if fine else STEEL); tube([(s * .118, .48, .572), (s * .118, .33, .595)], .027, STEEL, 0, 12 if fine else 6)
        tube([(s * .085, .770, .46), (s * .085, .790, .60), (s * .085, .790, .80), (s * .05, .790, .86), (0, .790, .865)], .007, CHROME, 0, 6)
    ov = lambda z, y, h, w, m=8: [(w * math.sin(k / m * math.tau), y + h * math.cos(k / m * math.tau), z) for k in range(m)]
    loft([ov(-.445, .800, .075, .042), ov(-.40, .70, .105, .052), ov(-.30, .535, .100, .056), ov(-.16, .470, .078, .060), ov(.0, .478, .080, .068), ov(.13, .555, .120, .080), ov(.30, .610, .115, .100), ov(.50, .610, .100, .100), ov(.68, .585, .075, .078), ov(.80, .540, .040, .050)], (1, 1, 1), 1) # the pressed body, dipping where one steps through
    loft([ov(-.395, .985, .040, .040), ov(-.445, .955, .072, .072), ov(-.505, .925, .082, .080), ov(-.555, .905, .074, .072)], (1, 1, 1), 1); lathe([(-.018, .001), (-.016, .040), (-.004, .066), (.006, .072)], (0, .900, -.562), (.70, .72, .74), 0, 20 if fine else 10, 'z'); lathe([(-.006, .069), (-.010, .076), (.006, .079), (.018, .074)], (0, .900, -.560), CHROME, 0, 20 if fine else 10, 'z')
    sq = lambda z, y, h, w: [(-w, y - h, z), (w, y - h, z), (w * 1.04, y, z), (w * .80, y + h, z), (-w * .80, y + h, z), (-w * 1.04, y, z)]
    loft([sq(.085, .735, .016, .060), sq(.12, .745, .036, .105), sq(.26, .758, .040, .128), sq(.40, .772, .040, .130), sq(.52, .785, .040, .122), sq(.60, .795, .030, .095), sq(.63, .795, .012, .060)], SEAT, 0) # saddle
    for x in (-.09, -.03, .03, .09): tube([(x, .793, .60), (x, .793, .862)], .005, CHROME, 0, 5)
    for z in (.64, .75): tube([(-.09, .787, z), (.09, .787, z)], .005, CHROME, 0, 5)
    box(0, .315, (-.10, .20), .085, .080, ALU); lathe([(-.115, .001), (-.112, .060), (-.095, .085), (.095, .085), (.112, .060), (.115, .001)], (0, .300, .06), ALU, 0, 22 if fine else 10) # crankcase
    for i in range(9 if fine else 3): lathe([(-.005, .001), (-.004, .058), (.004, .058), (.005, .001)], (0, .355, -.115 - i * (.015 if fine else .045)), ALU, 0, 14 if fine else 6, 'z')
    tube([(0, .355, -.24), (0, .355, -.275)], [.044, .036], ALU, 0, 10 if fine else 6); tube([(0, .32, -.255), (.055, .235, -.215), (.105, .205, -.02), (.125, .215, .22)], .0125, CHROME); tube([(.125, .215, .20), (.128, .232, .30), (.132, .268, .62), (.133, .275, .72)], [.018, .036, .038, .030], CHROME if fine else STEEL, 0, 14 if fine else 6); tube([(.133, .275, .715), (.133, .278, .76)], .011, BLACK, 0, 6)
    loft([[(-.105 + dx, y + dy, z) for dx, dy in ((-.014, -.028), (.014, -.028), (.014, .028), (-.014, .028))] for z, y in ((.08, .315), (.22, .312), (.44, .300), (.64, .287))], (1, 1, 1), 1, 1) # chain case
    tube([(.13, .275, .62), (.10, .30, .20)], .014, BLACK, 0, 6); tube([(-.09, .26, .10), (-.12, .18, .14), (-.155, .045, .19)], .009, BLACK, 0, 6)
    loft([sq(.795, .600, .034, .046), sq(.835, .600, .036, .048), sq(.850, .600, .028, .040)], (.28, .008, .006), 0, 1); loft([[(-.085, .470, z), (.085, .470, z), (.085, .560, z), (-.085, .560, z)] for z in (.843, .849)], (.66, .66, .62), 0, 0); tube([(0, .57, .80), (0, .52, .845)], .008, BLACK, 0, 5)
    tube([(-.05, 1.02, -.39), (-.09, .93, -.50), (-.04, .80, -.46)], .0045, BLACK, 0, 5); tube([(.08, 1.03, -.38), (.11, .90, -.49), (.05, .74, -.44)], .0045, BLACK, 0, 5)
    me = bpy.data.meshes.new('m'); me.from_pydata(V, [], F); looks = list(dict.fromkeys(C)); [me.materials.append(bpy.data.materials.new(str(i))) for i in range(len(looks))]; w = {c: i for i, c in enumerate(looks)}; me.polygons.foreach_set('material_index', [w[c] for c in C]); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('m', me); sc.collection.objects.link(o)
    if not fine: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 1500 / len(me.polygons)); m.use_collapse_triangulate = True; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.remove(m); o.data = me
    g = bpy.data.meshes.new('g'); g.from_pydata([(-3, 0, -3), (3, 0, -3), (3, 0, 3), (-3, 0, 3)], [], [(0, 3, 2, 1)]); sc.collection.objects.link(bpy.data.objects.new('g', g)); sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.render.bake.target = 'VERTEX_COLORS'; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.light_settings.distance = .35; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(38)); ca = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO')
    ao = np.zeros(len(me.vertices) * 4); me.color_attributes['ao'].data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); co = np.array([v.co[:] for v in me.vertices]); N = np.array([q.vector[:] for q in me.corner_normals]); mi = np.zeros(len(me.polygons), int); me.polygons.foreach_get('material_index', mi); L = np.array(looks)[np.repeat(mi, 3)]; a = np.clip(ao[vi] * 1.3, 0, 1) * .8 + .2; return co[vi], N, np.concatenate([L[:, :3] * a[:, None], L[:, 3:]], 1)
head, blob = {}, b''
for name, fine in (('moped0', True), ('moped1', False)):
    P, N, C = build(fine); S = np.abs(P).max() / 32000; row = np.concatenate([np.round(P / S), np.round(N * 126), np.round(np.clip(C, 0, 1) * 255)], 1).astype(int); u, inv = np.unique(row, axis=0, return_inverse=True); n = len(u); I = inv.reshape(-1).astype('<u2'); z = np.zeros((n, 1), int); b = np.concatenate([u[:, :3], z], 1).astype('<i2').tobytes() + np.concatenate([u[:, 3:6], z], 1).astype('i1').tobytes() + u[:, 6:].astype('u1').tobytes() + I.tobytes(); b += b'\0' * (-len(b) % 4); head[name] = [len(blob), n, len(I), float(S)]; blob += b; print(name, n, 'points', len(I) // 3, 'triangles')
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(sys.argv[1], 'wb').write(struct.pack('<I', len(j)) + j + blob)
