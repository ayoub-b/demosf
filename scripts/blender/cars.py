"""Bodies for the traffic: a smooth hull, with windows, lamps and grilles really cut out of it and set back, and a cabin with somebody at the wheel.
Wheels, plates, mirrors and taxi signs are added by src/cars.js. x across, y up, z from the nose (-) to the tail (+), as in the game.
usage: python cars.py <out.bin> [preview.png] [names...]"""
import bpy, bmesh, sys, os, json, struct, math, numpy as np
from mathutils import Vector, Matrix
PAINT, GLASS, DARK, METAL, CHROME, LENS, TAIL, HEAD, CLOTH, SKIN, AMBER, SHIRT = 9, 10, 2, 3, 4, 11, 12, 13, 14, 15, 16, 17
lerp = lambda a, b, t: a + (b - a) * t
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def table(t, w=.03): X, Y = zip(*t); return lambda x: sum(np.interp(np.asarray(x, float) + i * w, X, Y) * k for i, k in ((-2, .1), (-1, .25), (0, .3), (1, .25), (2, .1)))
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
# L W H; R wheel; ax axles; top: line of bonnet, belt and boot; cab: foot of windscreen, foot of rear window, front and rear edge of the roof; wb wt: half width of the cabin at belt and roof; nose, tail: how far each height lies behind the foremost point
MODELS = dict(
  sedan=dict(L=4.35, W=1.76, H=1.50, R=.315, ax=(-1.37, 1.27), top=[(-2.17, .74), (-2.0, .80), (-1.6, .875), (-1.08, .945), (.2, .965), (1.2, .985), (1.65, 1.02), (2.12, 1.005), (2.17, .97)], cab=(-1.13, 1.60, -.34, .93), wb=.775, wt=.565, pil=(.02, .60), end=.80, nose=[(0, .10), (.12, .03), (.30, 0), (.46, .012), (.55, .035), (.80, .06), (1, .14)], tail=[(0, .12), (.2, .02), (.42, 0), (.55, .03), (1, .06)], lamp=[(.38, .02), (.60, .03), (1.05, .10), (1.05, .17), (.80, .165), (.38, .115)], ly=.60, grille=[(-.36, .60), (.36, .60), (.37, .72), (-.37, .72)], tl=[(.60, .70), (1.1, .70), (1.1, .93), (.72, .91), (.62, .82)], plate=.62, bars=3),
  hatch=dict(L=4.07, W=1.74, H=1.51, R=.31, ax=(-1.27, 1.28), top=[(-2.03, .74), (-1.88, .81), (-1.5, .89), (-1.02, .955), (.2, .985), (1.2, 1.02), (2.03, 1.04)], cab=(-1.07, 1.98, -.30, 1.55), wb=.765, wt=.57, pil=(.0, .56), end=.78, nose=[(0, .10), (.12, .03), (.30, 0), (.46, .012), (.55, .04), (.80, .07), (1, .16)], tail=[(0, .10), (.2, .02), (.42, 0), (.52, .03), (1, .06)], lamp=[(.42, .03), (.62, .02), (1.05, .10), (1.05, .20), (.86, .20), (.42, .12)], ly=.60, grille=[(-.40, .61), (.40, .61), (.40, .72), (-.40, .72)], tl=[(.74, .72), (1.1, .74), (1.1, 1.04), (.80, 1.04), (.72, .86)], plate=.66, bars=2),
  box=dict(L=3.69, W=1.56, H=1.42, R=.275, ax=(-1.15, 1.21), top=[(-1.845, .72), (-1.76, .77), (-1.3, .83), (-.86, .885), (.3, .905), (1.3, .925), (1.845, .92)], cab=(-.94, 1.80, -.36, 1.44), wb=.70, wt=.585, pil=(.04, .56), end=.80, nose=[(0, .06), (.15, .01), (.40, 0), (.44, .045), (1, .075)], tail=[(0, .07), (.2, .01), (.42, 0), (.46, .04), (1, .05)], lamp=[(.50, .02), (.97, .02), (.97, .14), (.50, .14)], ly=.585, grille=[(-.36, .605), (.36, .605), (.36, .725), (-.36, .725)], tl=[(.70, .60), (1.0, .60), (1.0, .88), (.76, .88)], plate=.56, bars=5, boxy=1),
  van=dict(L=4.36, W=1.78, H=1.82, R=.32, ax=(-1.42, 1.39), top=[(-2.18, .80), (-2.05, .90), (-1.7, .99), (-1.22, 1.06), (.5, 1.08), (2.18, 1.09)], cab=(-1.36, 2.15, -.62, 2.05), wb=.80, wt=.69, pil=(-.12, .46), end=.80, nose=[(0, .10), (.12, .03), (.30, 0), (.45, .01), (.55, .03), (.80, .06), (1, .16)], tail=[(0, .08), (.2, .01), (.35, 0), (.42, .035), (1, .045)], lamp=[(.42, .02), (.64, .0), (1.05, .10), (1.05, .24), (.86, .24), (.42, .13)], ly=.67, grille=[(-.40, .66), (.40, .66), (.40, .80), (-.40, .80)], tl=[(.84, .76), (1.1, .76), (1.1, 1.30), (.86, 1.30)], plate=.60, bars=3),
  suv=dict(L=4.33, W=1.80, H=1.66, R=.355, ax=(-1.35, 1.32), top=[(-2.165, .90), (-2.02, .99), (-1.6, 1.04), (-1.04, 1.085), (.3, 1.10), (1.3, 1.125), (2.165, 1.12)], cab=(-1.08, 2.02, -.38, 1.58), wb=.785, wt=.60, pil=(.0, .56), end=.78, lift=.08, nose=[(0, .12), (.12, .03), (.30, 0), (.46, .012), (.55, .04), (.80, .05), (1, .10)], tail=[(0, .10), (.2, .01), (.42, 0), (.50, .03), (1, .05)], lamp=[(.46, .02), (1.05, .04), (1.05, .20), (.46, .16)], ly=.76, grille=[(-.42, .77), (.42, .77), (.42, .92), (-.42, .92)], tl=[(.80, .84), (1.1, .84), (1.1, 1.08), (.80, 1.08)], plate=.80, bars=4, clad=1),
  lodgy=dict(L=4.50, W=1.76, H=1.68, R=.32, ax=(-1.42, 1.39), top=[(-2.25, .80), (-2.08, .89), (-1.7, .97), (-1.24, 1.03), (.5, 1.05), (2.25, 1.06)], cab=(-1.40, 2.20, -.58, 1.90), wb=.785, wt=.63, pil=(-.12, .42), end=.80, nose=[(0, .10), (.12, .03), (.30, 0), (.46, .012), (.55, .035), (.80, .06), (1, .15)], tail=[(0, .09), (.2, .01), (.4, 0), (.5, .03), (1, .05)], lamp=[(.42, .03), (.62, .02), (1.05, .10), (1.05, .21), (.84, .21), (.42, .13)], ly=.66, grille=[(-.40, .66), (.40, .66), (.40, .79), (-.40, .79)], tl=[(.80, .80), (1.1, .80), (1.1, 1.20), (.84, 1.20)], plate=.68, bars=3))
def fillet(nx, ny, nz, r, f):
    """A closed box with rounded edges and shared corners, each point moved by f (arrays in, arrays out)."""
    def line(n, rr): e = min(.45, 4 / n) * 2; t = np.linspace(-1, 1, n + 1); return np.where(np.abs(t) > 1 - e, np.sign(t) * (1 - rr * (1 - np.abs(t)) / e), t / (1 - e) * (1 - rr))
    X, Y, Z = line(nx, r[0]), line(ny, r[1]), line(nz, r[2]); ids, P, F = {}, [], []
    def put(*v): k = tuple(round(q, 5) for q in v); return ids.setdefault(k, len(P)) if k in ids else (P.append(v), ids.setdefault(k, len(P) - 1))[1]
    def face(A, B, fn, flip):
        for i in range(len(A) - 1):
            for j in range(len(B) - 1): q = [put(*fn(A[i], B[j])), put(*fn(A[i + 1], B[j])), put(*fn(A[i + 1], B[j + 1])), put(*fn(A[i], B[j + 1]))]; F.append(q[::-1] if flip else q)
    face(X, Y, lambda a, b: (a, b, 1), 0); face(X, Y, lambda a, b: (a, b, -1), 1); face(Z, Y, lambda c, b: (1, b, c), 1); face(Z, Y, lambda c, b: (-1, b, c), 0); face(X, Z, lambda a, c: (a, 1, c), 1); face(X, Z, lambda a, c: (a, -1, c), 0)
    v = np.array(P, float); rr = np.array(r); d = np.maximum(0, np.abs(v) - (1 - rr)) / rr; l = np.linalg.norm(d, axis=1, keepdims=True); m = d.max(1, keepdims=True); k = np.where(l > 0, m / np.where(l > 0, l, 1), 1); v = np.where(d > 0, np.sign(v) * (1 - rr + rr * d * k), v); return np.stack(f(*v.T), 1), F
def obj(name, P, F, mat=0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in P], [], [tuple(f) for f in F]); [me.materials.append(m) for m in MATS]; me.polygons.foreach_set('material_index', [mat] * len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); return o
def boolean(a, b, op):
    m = a.modifiers.new('b', 'BOOLEAN'); m.object = b; m.operation = op; m.solver = 'EXACT'; m.material_mode = 'INDEX'; bpy.context.view_layer.update(); e = a.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = bpy.data.meshes.new_from_object(e); a.modifiers.remove(m); return me
def prism(poly, axis, lo, hi):
    """A 2D outline pushed along an axis: side views are (z, y), front views (x, y)."""
    n = len(poly); w = (lambda p, k: (k, p[1], p[0])) if axis == 'x' else (lambda p, k: (p[0], p[1], k)); P = [w(p, lo) for p in poly] + [w(p, hi) for p in poly]; return P, [list(range(n))[::-1], [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
def rounded(poly, r=.03, n=4):
    o = []; k = len(poly)
    for i, p in enumerate(poly):
        p, a, b = np.array(p, float), np.array(poly[i - 1], float), np.array(poly[(i + 1) % k], float); u, v = a - p, b - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); q = min(r, lu * .45, lv * .45); s, e = p + u / lu * q, p + v / lv * q
        for j in range(n + 1): t = j / n; o.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e))
    return o
class Bag:
    def __init__(s): s.v, s.f, s.k, s.c, s.sm = [], [], [], [], []; s.n = 0
    def add(s, P, F, kind, col=(1, 1, 1)): s.v += [tuple(p) for p in P]; s.f += [tuple(i + s.n for i in f) for f in F]; s.k += [kind] * len(F); s.c += [col] * len(F); s.n += len(P)
    def box(s, x0, x1, y0, y1, z0, z1, kind, col, rot=0, r=.35):
        P, F = fillet(3, 3, 3, (r, r, r), lambda a, b, c: (lerp(x0, x1, (a + 1) / 2), lerp(y0, y1, (b + 1) / 2), lerp(z0, z1, (c + 1) / 2))); q = np.array([(x0 + x1) / 2, y0, (z0 + z1) / 2]); c, t = math.cos(rot), math.sin(rot); d = P - q; s.add(np.stack([d[:, 0], c * d[:, 1] - t * d[:, 2], t * d[:, 1] + c * d[:, 2]], 1) + q, F, kind, col)
    def ball(s, x, y, z, rx, ry, rz, kind, col, n=10):
        P = [(x + rx * math.sin(i / n * math.pi) * math.cos(j / n * math.pi), y + ry * math.cos(i / n * math.pi), z + rz * math.sin(i / n * math.pi) * math.sin(j / n * math.pi)) for i in range(n + 1) for j in range(2 * n)]; s.add(P, [(i * 2 * n + j, i * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + j) for i in range(n) for j in range(2 * n)], kind, col)
    def ring(s, x, y, z, R, r, tilt, kind, col, n=18, m=6):
        P = []; c, t = math.cos(tilt), math.sin(tilt)
        for i in range(n):
            for j in range(m): a, b = i / n * math.tau, j / m * math.tau; q = ((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)); P.append((x + q[0], y + c * q[1] - t * q[2], z + t * q[1] + c * q[2]))
        s.add(P, [(i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j) for i in range(n) for j in range(m)], kind, col)
def surface(me, want):
    """Faces of one material, as points, faces and smooth normals."""
    P = np.array([v.co[:] for v in me.vertices]); F = [tuple(p.vertices) for p in me.polygons if p.material_index == want]; u = sorted({i for f in F for i in f}); m = {i: k for k, i in enumerate(u)}; return (P[u] if u else np.zeros((0, 3))), [tuple(m[i] for i in f) for f in F]
def recess(bag, P, F, N, depth, kind, col, rim=DARK, rimcol=(.02, .02, .02)):
    """A piece of the hull pushed inwards, with a rim round it."""
    Q = P - N * depth; bag.add(Q, F, kind, col); e = {}
    for f in F:
        for i in range(len(f)): a, b = f[i], f[(i + 1) % len(f)]; k = (min(a, b), max(a, b)); e[k] = None if k in e else (a, b)
    E = [q for q in e.values() if q]
    if E and depth > .002: n = len(P); bag.add(np.concatenate([P, Q]), [(b, a, a + n, b + n) for a, b in E], rim, rimcol)
def build(name, c, lod):
    global MATS; fine = lod == 0
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS = [bpy.data.materials.new(str(i)) for i in range(2)]; hz, hw, lift, R = c['L'] / 2, c['W'] / 2, c.get('lift', 0), c['R']; T = table(c['top']); old = c.get('boxy', 0); B = table([(-hz, .25 + lift), (-hz + .4, .19 + lift), (hz - .5, .19 + lift), (hz, .28 + lift)]); nose, tail = table(c['nose'], .015), table(c['tail'], .015); Ra = R + .055
    zf = lambda a, t: nose(t) + (.10 + .05 * t) * np.abs(a) ** 2.4 * (.45 if old else 1); zr = lambda a, t: tail(t) + .07 * np.abs(a) ** 3 * (.5 if old else 1)
    plan = table([(-hz, .86), (-hz + .22, .945), (-hz + .6, .985), (-hz + 1.0, 1), (hz - .9, 1), (hz - .35, .975), (hz, .90)] if not old else [(-hz, .95), (-hz + .3, .985), (-hz + .9, 1), (hz - .7, 1), (hz, .955)])
    def shell(a, b, d):
        t = (b + 1) / 2; z = d * hz; step = np.where(t > .515, .016, 0) * (0 if old else 1); z = z + np.where(d < 0, step * ss(-d, .80, .9), -step * ss(d, .84, .93)); z = z + np.where(d < 0, zf(a, t) * ss(-d, .74, 1), -zr(a, t) * ss(d, .80, 1)); lo, hi = B(z), T(z); y = lo + (hi - lo) * t; w = hw * plan(z) * (1 - .06 * ss(t, .62, 1) ** 1.4 - .05 * (1 - ss(t, 0, .30))); A = np.abs(a); side = ss(A, .80, .96); s = np.sign(a); x = a * w
        mid = ss(z, c['ax'][0] + .35, c['ax'][0] + .7) * (1 - ss(z, c['ax'][1] - .7, c['ax'][1] - .35)); x = x + s * side * (.013 * ss(t, .69, .765) * (1 - ss(t, .775, .83)) * ss(z, -hz + .5, -hz + 1.1) - .016 * bump(t, .36, .11) * mid * (0 if old else 1) - (.008 * bump(t, .30, .03) * mid if old else 0))
        for ax in c['ax']: r = np.hypot(z - ax, y - R); x = x + s * side * (.026 if not old else .012) * ss(r, Ra + .12, Ra + .045)
        bon = ss(-z, -c['cab'][0] - .05, -c['cab'][0] + .3) * ss(t, .85, 1); y = y + bon * (.028 * (1 - a * a) + (.013 * ss(A, .52, .60) * (1 - ss(A, .60, .85)) if not old else 0)) + ss(z, c['cab'][1] - .1, c['cab'][1] + .1) * ss(t, .9, 1) * .012 * (1 - a * a); return x, y, z
    q = [(26, 30, 100), (10, 12, 36), (6, 6, 18)][lod]; P, F = fillet(*q, (.11, .17, .045), shell); H = obj('hull', P, F)
    z0, z1, r0, r1 = c['cab']; roof = lambda d: c['H'] - .030 * d * d - .035 * np.maximum(0, d) ** 3
    def cabin(a, b, d): v = np.clip((b + 1) / 2, 0, 1); k = (d + 1) / 2; vz = v ** 1.10; z = lerp(lerp(z0, r0, vz), lerp(z1, r1, vz), k); base = T(z) - .10; bow = .055 * (1 - a * a); return a * lerp(c['wb'], c['wt'], v * (.80 + .20 * v)) * (1 - .06 * np.maximum(0, -d) ** 4 - .06 * np.maximum(0, d) ** 4), lerp(base, roof(d), v) + .028 * (1 - a * a) * v * v, z + np.where(d < 0, -bow * ss(-d, .82, 1), bow * ss(d, .82, 1) * .6)
    q = [(20, 16, 56), (8, 7, 18), (4, 4, 8)][lod]; P, F = fillet(*q, (.13, .14, .05), cabin); K = obj('cab', P, F); me = boolean(H, K, 'UNION'); H = obj('car', [v.co[:] for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    # ---- outlines
    e = .03 + lift * 0; at = lambda k, v: (lerp(lerp(z0, r0, max(v, 0) ** 1.10), lerp(z1, r1, max(v, 0) ** 1.10), k), lerp(float(T(lerp(z0, z1, k))) + .025, c['H'] - .085, v)); k1, k2 = [(p + 1) / 2 for p in c['pil']]; a0, a3 = .075, .5 + c['end'] / 2
    def window(ka, kb, la=0, lb=0): n = 5; lo = [at(lerp(ka + la, kb + lb, i / n), 0) for i in range(n + 1)]; hi = [at(lerp(ka - la * .2, kb - lb * .2, i / n), 1 - .05 * abs(i / n * 2 - 1) ** 3) for i in range(n + 1)]; return rounded([*lo, *hi[::-1]], .035, 3)
    windows = [window(a0, k1 - .012), window(k1 + .012, k2 - .008), window(k2 + .010, a3 + .02, 0, .0)]; lamp = [(x * hw, c['ly'] + y) for x, y in c['lamp']]; tl = [(x * hw, y) for x, y in c['tl']]; w0, w1 = c['wb'], c['wt']; yb, yt = float(T(z0)) + .035, c['H'] - .075; rb = float(T(z1)) + (.05 if z1 < hz - .3 else .06)
    ws = rounded([(-w0 * .90, yb), (-w0 * .4, yb - .012), (w0 * .4, yb - .012), (w0 * .90, yb), (w1 * .90, yt), (w1 * .4, yt + .012), (-w1 * .4, yt + .012), (-w1 * .90, yt)], .05, 3); rw = rounded([(-w0 * .84, rb), (w0 * .84, rb), (w1 * .84, yt - .03), (-w1 * .84, yt - .03)], .06, 3); intake = rounded([(-hw * .60, .27 + lift), (hw * .60, .27 + lift), (hw * .52, .40 + lift), (-hw * .52, .40 + lift)], .03); g = rounded(c['grille'], .025); mir = lambda p: [(-x, y) for x, y in p][::-1]
    arch = lambda ax: [(ax + Ra * math.cos(i / 26 * math.tau), R + Ra * math.sin(i / 26 * math.tau)) for i in range(26)]
    side = [('x', w, GLASS, .013, (1, 1, 1)) for w in windows]; whole = (lambda n: rounded([at(lerp(a0 - .012, a3 + .032, i / n), -.045) for i in range(n + 1)] + [at(lerp(a0 - .008, a3 + .024, 1 - i / n), 1.035 - .05 * abs(i / n * 2 - 1) ** 3) for i in range(n + 1)], .04, 3))(12); cuts = []
    for s in (-1, 1): cuts += [(whole, 'x', *sorted((s * .30, s * 1.4)), 'frame', 0, 0)] + ([(arch(ax), 'x', *sorted((s * (hw - .26), s * 1.4)), None, 0, 0) for ax in c['ax']] if lod < 2 else [])
    lamps = [rounded(lamp, .03), rounded(mir(lamp), .03)]; tails = [rounded(tl, .03), rounded(mir(tl), .03)]
    cuts += [(ws, 'z', z0 - .25, r0 + .22, GLASS, .010, (1, 1, 1)), (rw, 'z', r1 - .2, z1 + .25, GLASS, .010, (1, 1, 1))] + [(l, 'z', -hz - .3, -hz + .62, 'lamp', 0, 0) for l in lamps] + [(l, 'z', hz - .42, hz + .3, 'tail', 0, 0) for l in tails] + [(g, 'z', -hz - .3, -hz + .4, 'grille', 0, 0), (intake, 'z', -hz - .3, -hz + .4, 'intake', 0, 0)]
    bag = Bag(); body = H; HP = np.array([v.co[:] for v in H.data.vertices]); nn = np.zeros(len(HP) * 3); H.data.vertices.foreach_get('normal', nn); H.data.polygons.foreach_set('use_smooth', [True] * len(H.data.polygons)); H.data.set_sharp_from_angle(angle=math.radians([24, 40, 60][lod])); H.data.calc_loop_triangles(); from mathutils.bvhtree import BVHTree; from mathutils.interpolate import poly_3d_calc; lt = [(tuple(t.vertices), tuple(t.loops)) for t in H.data.loop_triangles]; tree = BVHTree.FromPolygons([v.co[:] for v in H.data.vertices], [t[0] for t in lt]); cn = [Vector(q.vector) for q in H.data.corner_normals]; hv = [v.co.copy() for v in H.data.vertices]
    def true_normal(p): # the hull's own shading at a point
        q, _, i, _ = tree.find_nearest(p); a, l = lt[i]; w = poly_3d_calc([hv[j] for j in a], q); n = cn[l[0]] * w[0] + cn[l[1]] * w[1] + cn[l[2]] * w[2]; return n.normalized()
    from mathutils.kdtree import KDTree; kd = KDTree(len(HP)); [kd.insert(p, i) for i, p in enumerate(HP)]; kd.balance(); nn = nn.reshape(-1, 3)
    def norm(P): return np.array([(lambda l: (lambda n: n / (np.linalg.norm(n) + 1e-9))(sum(nn[i] / (d + .002) for _, i, d in l)))(kd.find_n(p, 4)) for p in P]) if len(P) else P
    def piece(poly, axis, lo, hi): X = obj('x', *prism(poly, axis, lo, hi), 1); P, F = surface(boolean(H, X, 'INTERSECT'), 0); bpy.data.objects.remove(X); return P, F, norm(P)
    for poly, axis, lo, hi, kind, depth, col in cuts:
        for go in range(6): # an exact cut can fail where surfaces touch: move the cutter by a hair and try again
            X = obj('x', *prism([(a + go * .0013, b + go * .0009) for a, b in poly], axis, lo, hi), 1); me = boolean(body, X, 'DIFFERENCE'); ar = lambda m_: sum(p.area for p in m_.polygons if p.material_index == 0)
            if ar(me) > ar(body.data) * .72: break
            bpy.data.objects.remove(X)
        else: print('  cut failed', name, lod, kind); continue
        nb = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(nb); body = nb; bpy.data.objects.remove(X)
        if kind is None: continue
        P, F, N = piece(poly, axis, lo, hi)
        if kind == 'frame':
            Y = obj('x', *prism(poly, axis, lo, hi), 1); me = boolean(H, Y, 'INTERSECT')
            for w in windows: a = obj('a', [v.co[:] for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); a.data.polygons.foreach_set('material_index', [p.material_index for p in me.polygons]); b = obj('b', *prism(w, axis, lo - .1, hi + .1), 1); me = boolean(a, b, 'DIFFERENCE')
            P, F = surface(me, 0); bag.add(P - norm(P) * .003, F, DARK, (.022, .022, .024))
            for w in windows: P, F, N = piece(w, axis, lo, hi); recess(bag, P, F, N, .012 if lod < 2 else .003, GLASS, (1, 1, 1))
        elif kind == GLASS: recess(bag, P, F, N, depth, GLASS, col)
        elif kind == 'tail': recess(bag, P, F, N, .004, TAIL, (1, 1, 1))
        elif kind == 'lamp':
            if not fine: recess(bag, P, F, N, .004 if lod < 2 else 0, HEAD, (.7, .7, .72)); continue
            recess(bag, P, F, N, .060, HEAD, (.40, .41, .43), HEAD, (.30, .31, .33)); bag.add(P - N * .003, F, LENS); cx = np.mean([p[0] for p in poly]); cy = np.mean([p[1] for p in poly]); s = np.sign(cx)
            for dx, r, kk in ((-.085, .048, HEAD), (.05, .042, HEAD)): x = cx + s * dx; near = P[np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - cy))]; bag.ring(x, cy + dx * .12, near[2] + .028, r + .008, .008, 0, CHROME, (.75, .76, .78), 14, 5); bag.ball(x, cy + dx * .12, near[2] + .050, r, r, .020, kk, (1, 1, 1), 7)
            x = cx + s * .16; near = P[np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - cy))]; bag.ball(x, cy + .02, near[2] + .04, .026, .030, .018, AMBER, (1, 1, 1), 6)
        else:
            recess(bag, P, F, N, .05, DARK, (.010, .010, .011), DARK, (.03, .03, .03)); ys = [p[1] for p in poly]; y0, y1 = min(ys), max(ys); nb_ = c['bars'] if kind == 'grille' else 3
            if lod == 2: continue
            if fine or kind == 'grille':
                for i in range(nb_):
                    if kind == 'intake' and i == nb_ - 1: continue
                    y = lerp(y0, y1, (i + .5) / nb_) if nb_ > 1 else (y0 + y1) / 2; h = (y1 - y0) / nb_ * (.26 if kind == 'grille' else .16); xs = [p[0] for p in poly]; xw = max(xs) - .012; P, F, N = piece([(-xw, y - h), (xw, y - h), (xw, y + h), (-xw, y + h)], 'z', -hz - .3, -hz + .4); hot = kind == 'grille' and not old; recess(bag, P, F, N, .010, CHROME if hot and i == nb_ // 2 else DARK, (.80, .81, .83) if hot and i == nb_ // 2 else (.05, .05, .055))
                if kind == 'grille': near = P[np.argmin(np.abs(P[:, 0]))]; bag.ball(0, (y0 + y1) / 2, near[2] - .004, .062, .044, .014, CHROME, (.85, .86, .88), 8 if fine else 5)
    if fine: m = body.modifiers.new('d', 'DECIMATE'); m.ratio = .50; bpy.context.view_layer.update(); body = bpy.data.objects.new('d', bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    P, F = surface(body.data, 0); bag.add(P, F, PAINT)
    def spot(y, d): # where a number plate rests: height, depth, lean
        out = BVHTree.FromPolygons([v.co[:] for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons]); hit = lambda h, x: max([H.ray_cast((x, h, d * (hz + 1)), (0, 0, -d))[1][2] * d] + [q[2] * d for q in [out.ray_cast((x, h, d * (hz + 1)), (0, 0, -d))[0]] if q]); E = [e / 100 for e in range(-7, 8)]; D = [max(hit(y + e, x) for x in (0, .09, .18, .265, -.265)) for e in E]; k = max(-.3, min(.3, float(np.polyfit(E, D, 1)[0]))); return [round(y, 4), round(d * (max(q - k * e for q, e in zip(D, E)) + .006), 4), round(-math.atan(k), 3)]
    if not lod: info[name] = dict({k: c[k] for k in ('L', 'W', 'H', 'R', 'ax', 'cab', 'wb', 'wt')}, lift=lift, clad=c.get('clad', 0), boxy=old, pil=[k1, k2], front=spot((.455 if not old else .40) + lift, -1), back=spot(c['plate'] + (.12 if not old else .10), 1), mirror=[round(float(T(z0 + .36)), 3), round(z0 + .36, 3)], handles=[[round(float(H.ray_cast((2, float(T(z)) - .125, z), (-1, 0, 0))[1][0]), 3), round(float(T(z)) - .125, 3), round(z, 3)] for z in (lerp(z0, z1, k1) - .13, min(lerp(z0, z1, k2) - .10, c['ax'][1] - .16))])
    # ---- inside
    if fine: inside(bag, c, T, k1, lift, z0, z1, hz)
    return finish(bag, lod, true_normal)
def inside(bag, c, T, k1, lift, z0, z1, hz):
    fine = True
    fl = .30 + lift; dark = (.055, .055, .06); seat = (.075, .07, .07); W = c['wb'] - .07
    bag.box(-W, W, fl - .02, fl + .03, z0 + .1, min(z1, hz - .25), DARK, dark, 0, .1); bag.box(-W, W, .70 + lift, float(T(z0)) + .02, z0 + .02, z0 + .42, DARK, (.04, .04, .045), 0, .5); d0 = lerp(z0, z1, k1) - .12
    for s in (-1, 1): bag.box(s * .36 - .23, s * .36 + .23, fl + .02, fl + .24, d0 - .42, d0 + .10, CLOTH, seat); bag.box(s * .36 - .22, s * .36 + .22, fl + .20, fl + .80, d0 + .02, d0 + .16, CLOTH, seat, .24); bag.box(s * .36 - .12, s * .36 + .12, fl + .82, fl + .98, d0 + .17, d0 + .25, CLOTH, seat, .1)
    zb = min(z1 - .55, d0 + 1.0); bag.box(-.58, .58, fl + .02, fl + .24, zb - .42, zb + .10, CLOTH, seat, 0, .2); bag.box(-.58, .58, fl + .2, fl + .78, zb + .02, zb + .16, CLOTH, seat, .28, .2)
    if fine: bag.ring(-.36, .84 + lift, d0 - .47, .185, .014, .45, DARK, (.03, .03, .03)); bag.ball(.0, c['H'] - .20, z0 + .62, .11, .032, .012, DARK, (.03, .03, .03), 5)
    sh = min(fl + .78, c['H'] - .47); y = d0 + .02 # the driver
    bag.ball(-.36, sh - .22, y, .20, .32, .125, SHIRT, (1, 1, 1), 9 if fine else 5); bag.ball(-.36, sh + .24, y - .02, .082, .115, .100, SKIN, (.42, .26, .17), 9 if fine else 5); bag.ball(-.36, sh + .285, y + .012, .088, .090, .100, SKIN, (.025, .02, .018), 8 if fine else 5); bag.ball(-.36, sh + .10, y, .055, .09, .055, SKIN, (.40, .25, .16), 6)
    if fine:
        for s in (-1, 1): a, b_ = np.array([-.36 + s * .19, sh - .04, y]), np.array([-.36 + s * .15, .88 + lift, d0 - .46]); m_ = (a + b_) / 2 + [s * .05, -.10, 0]; [bag.ball(*lerp(p0, p1, i / 5), .042, .042, .042, SHIRT if p0 is a else SKIN, (1, 1, 1) if p0 is a else (.42, .26, .17), 5) for p0, p1 in ((a, m_), (m_, b_)) for i in range(6)]
def finish(bag, lod, true_normal):
    """Shade in the corners, then triangles."""
    looks = list(dict.fromkeys(zip(bag.k, bag.c))); which = {l: i for i, l in enumerate(looks)}
    me = bpy.data.meshes.new('all'); me.from_pydata(bag.v, [], bag.f); [me.materials.append(bpy.data.materials.new(f'l{i}')) for i in range(len(looks) + 1)]; me.polygons.foreach_set('material_index', [which[l] for l in zip(bag.k, bag.c)]); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=2e-4); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    if lod:
        o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); want = (0, 3600, 760)[lod]
        for _ in range(4):
            if len(me.polygons) < want * 1.1: break
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = want / len(me.polygons); m.use_collapse_triangulate = True; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.remove(m); o.data = me
    o = bpy.data.objects.new('all', me); sc = bpy.context.scene; [bpy.data.objects.remove(q) for q in list(sc.objects)]; sc.collection.objects.link(o); gp = bpy.data.meshes.new('g'); gp.from_pydata([(-4, 0, -5), (4, 0, -5), (4, 0, 5), (-4, 0, 5)], [], [(0, 3, 2, 1)]); sc.collection.objects.link(bpy.data.objects.new('g', gp))
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.render.bake.target = 'VERTEX_COLORS'; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.light_settings.distance = .6; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(32)); ca = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO')
    ao = np.zeros(len(me.vertices) * 4); me.color_attributes['ao'].data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); co = np.array([v.co[:] for v in me.vertices]); N = np.array([q.vector[:] for q in me.corner_normals]); kk = np.zeros(len(me.polygons), int); me.polygons.foreach_get('material_index', kk); kk = np.repeat(kk, 3); kind = np.array([l[0] for l in looks])[kk]; col = np.array([l[1] for l in looks], float)[kk]; a = np.clip(ao[vi] * 1.25, 0, 1); a = np.where(np.isin(kind, (GLASS, LENS, TAIL, HEAD, AMBER, CHROME)), 1, .22 + .78 * a); X = co[vi]; mid = np.repeat(X.reshape(-1, 3, 3).mean(1), 3, 0); own = np.isin(kind, (PAINT, GLASS, LENS, TAIL)); N[own] = [true_normal(Vector(p)) for p in (X * .96 + mid * .04)[own]]; return X, N, kind, col * a[:, None], me
head, info, blob = {}, {}, b''
def pack(name, P, N, K, C):
    global blob
    T = K[::3]; rank = np.where(np.isin(T, (SKIN, SHIRT)), 0, np.where(np.isin(T, (GLASS, LENS)), 2, 1)); o = np.argsort(rank, kind='stable'); o = (o[:, None] * 3 + np.arange(3)).ravel(); P, N, K, C = P[o], N[o], K[o], C[o] # driver, body, glass
    S = np.abs(P).max() / 32000; row = np.concatenate([np.round(P / S), np.round(N * 63), K[:, None], np.round(np.clip(C, 0, 1) * 255)], 1).astype(int); u, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); order = np.argsort(first); place = np.empty_like(order); place[order] = np.arange(len(order)); u = u[order]; I = place[inv].reshape(-1, 3); n = len(u); assert n < 65536
    b = np.concatenate([u[:, :3], np.zeros((n, 1), int)], 1).astype('<i2').tobytes() + np.concatenate([u[:, 3:6], np.zeros((n, 1), int)], 1).astype('i1').tobytes() + np.concatenate([u[:, 7:10], u[:, 6:7]], 1).astype('u1').tobytes() + I.astype('<u2').tobytes(); b += b'\0' * (-len(b) % 4); head[name] = [len(blob), n, I.size, float(S), int((rank == 0).sum()) * 3, int((rank == 2).sum()) * 3]; blob += b; print(name, n, 'points', len(I), 'triangles', {int(k): int((K[::3] == k).sum()) for k in np.unique(K)}, flush=True)
if __name__ == '__main__':
    out = sys.argv[1]; shot = sys.argv[2] if len(sys.argv) > 2 else None; names = sys.argv[3:] or list(MODELS)
    for n in names:
        for lod in range(3): r = build(n, MODELS[n], lod); pack(n + str(lod), *r[:4])
    j = json.dumps(dict(shapes=head, models=info)).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(struct.pack('<I', len(j)) + j + blob); print(out, os.path.getsize(out), 'bytes')
