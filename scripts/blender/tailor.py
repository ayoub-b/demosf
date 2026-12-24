"""Dresses the townspeople. Each garment is one seamless piece designed round the body (a distance field, turned into even triangles), hung on the standing person,
then simulated while they walk. Everything is stored in the person's resting shape: src/people.js moves it with the bones and adds the cloth's own movement.
usage: python tailor.py <ara3d-data assets folder> <work folder> <name>      then scripts/pack_people.mjs"""
import sys, os, json, struct, math, tempfile; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..')]
from build_people import *
import bpy, pymeshlab as ml
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
OUTW, NAME = sys.argv[2].rstrip('/') + '/', sys.argv[3]; SHIRT, TROUSERS, ROBE, SCARF, TUNIC = 40, 80, 120, 160, 200; KEEP = 16; FR = 32
NEW = dict(
  karim=dict(body=dict(sex='male', race=MIX, height=.1), skin='young_caucasian_male2', tone=TAN, wear=['trousers', 'tee'], hair='short01', hairtone=(.34, .28, .25), shoes='shoes04'),
  youssef=dict(body=dict(sex='male', race=(('african', .5), ('caucasian', .5)), muscle='maxmuscle'), skin='young_african_male', tone=(1.25, 1.2, 1.15), wear=['trousers', 'tee'], hair='afro01', hairtone=BLK, shoes='shoes02'),
  driss=dict(body=dict(sex='male', race=MIX, weight='maxweight'), skin='middleage_caucasian_male', tone=TAN, out=.24, wear=['trousers', 'shirt'], hair='short01', hairtone=BLK, shoes='shoes01'),
  hassan=dict(body=dict(sex='male', age='old', race=MIX), skin='old_caucasian_male', tone=TAN, out=.20, wear=['djellaba'], hair='short01', hairtone=(2.2, 2.2, 2.3), shoes='shoes01', swing=.6),
  nadia=dict(body=dict(sex='female', race=MIX), skin='young_caucasian_female', tone=TAN, wear=['trousers', 'blouse'], hair='long01', hairtone=BLK, shoes='shoes04'),
  salma=dict(body=dict(sex='female', race=MIX, height=-.1), skin='young_caucasian_female2', tone=TAN, out=.19, wear=['trousers', 'tunic', 'scarf'], shoes='shoes04'),
  khadija=dict(body=dict(sex='female', age='old', race=MIX, weight='maxweight', height=-.3), skin='middleage_caucasian_female', tone=TAN, out=.30, wear=['djellaba', 'scarf'], shoes='shoes03', swing=.55),
  imane=dict(body=dict(sex='female', race=MIX, height=.2), skin='young_caucasian_female', tone=TAN, out=.20, wear=['abaya', 'scarf'], shoes='shoes04', swing=.7))
SHEET = (1536, 1024); PLACE = dict(skin=(0, 0, 1024), hair=(1024, 0, 512), shoes=(1024, 512, 256), eyes=(1280, 512, 256), brows=(1024, 768, 256))
ix = {b: i for i, b in enumerate(BONES)}; FL = np.array([-.1, .1, -.1])
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def capsule(p, a, b, ra, rb, limit=True): d = b - a; t = (p - a) @ d / (d @ d); t = np.clip(t, 0, 1) if limit else np.clip(t, 0, 1.6); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * np.clip(t, 0, 1.3)), t
# ---- the body, in metres, facing -z, on its feet; its hands at ease
d = NEW[NAME]; pr = Person(body(**d['body'])); bod = pr.proxy('body_' + d['body']['sex'] + '_generic', 'skin'); bod['all'] = bod['tv'].copy(); pr.proxy('shoes_' + d['shoes'], 'shoes'); pr.proxy('eyes_low-poly', 'eyes'); pr.proxy('eyebrows_eyebrow0%02d' % d.get('brow', 6), 'brows')
if d.get('hair'): pr.proxy('hair_' + d['hair'], 'hair')
low = min(q['p'][:, 1].min() for q in pr.parts); J = np.array([pr.joint(b) for b in BONES])
for q in [dict(p=J)] + pr.parts: q['p'][:, 1] -= low; q['p'][:] = q['p'] * FL
def ease(P, W):
    """MakeHuman's hands are spread wide: bring the fingers together and let them curl a little."""
    P = P.copy()
    for s in 'LR':
        h = J[ix['hand' + s]]; mid = unit(J[ix['f31' + s]] - h); side = unit(J[ix['f21' + s]] - J[ix['f51' + s]]); palm = unit(np.cross(mid, side)); palm = palm if palm[1] < 0 else -palm
        for f in range(1, 6):
            Rs, at, base = np.eye(3), [], [ix[f'f{f}{j}{s}'] for j in (1, 2, 3)]; dirn = unit(J[base[1]] - J[base[0]]); want = unit(mid + side * {1: .75, 2: .10, 3: .02, 4: -.05, 5: -.12}[f] + palm * (.45 if f == 1 else 0)); T = np.eye(4)
            for j, b in enumerate(base):
                R = aim(dirn, want) if j == 0 else np.eye(3); ax = unit(np.cross(want, palm)) if f > 1 else unit(np.cross(want, side * -.6 + palm)); R = rot(ax, (14 + 3 * f, 24 + 3 * f, 16)[j] if f > 1 else (4, 14, 16)[j]) @ R; M = np.eye(4); c = J[b]; M[:3, :3] = R; M[:3, 3] = c - R @ c; T = T @ M if j else M; w = W[:, b][:, None]; at.append((w, T.copy()))
            still = 1 - sum(w for w, _ in at); P = P * still + sum(w * ((P0 := P_REST)[:, :] @ T_[:3, :3].T + T_[:3, 3]) for w, T_ in at)
    return P
P_REST = bod['p'].copy(); bod['p'] = ease(bod['p'], bod['w'])
def crowd(W): W = W.copy(); [W.__setitem__((slice(None), ix['hand' + BONES[i][-1]]), W[:, ix['hand' + BONES[i][-1]]] + W[:, i]) for i in range(NCROWD, len(BONES))]; return W[:, :NCROWD]
for q in pr.parts: q['w'] = crowd(q['w'])
X, W, TR = bod['p'], bod['w'], bod['all'].copy(); TR = TR[:, [0, 1, 2]]; NV = smooth_normals(X, TR); up = NV[np.argmax(X[:, 1])][1]; NV = NV * (1 if up > 0 else -1); TR = TR if up > 0 else TR[:, ::-1]
JW = J[:NCROWD]; feet = {}; everyone = np.concatenate([q['p'] for q in pr.parts]); allw = np.concatenate([q['w'] for q in pr.parts])
for s in 'LR':
    for b in ('foot', 'toe'): m = np.where(allw[:, ix[b + s]] > .5)[0]; o = m[np.argsort(everyone[m, 1])[:14]]; feet[b + s] = everyone[np.concatenate([o, m[::25]])]
ANIM, stride = walk(JW, feet, FR, d.get('swing', 1), d.get('out', .13)); STAND = ANIM[FR]
def skin(x, w, m): A = np.einsum('vb,bij->vij', w, m); return np.einsum('vij,vj->vi', A[:, :, :3], x) + A[:, :, 3], A
def unskin(y, w, m): A = np.einsum('vb,bij->vij', w, m); I = np.linalg.inv(A[:, :, :3]); return np.einsum('vij,vj->vi', I, y - A[:, :, 3]), I
# ---- distance to the body, from points strewn over it
ar = np.linalg.norm(np.cross(X[TR[:, 1]] - X[TR[:, 0]], X[TR[:, 2]] - X[TR[:, 0]]), axis=1); rng = np.random.default_rng(4); ti = rng.choice(len(TR), 60000, p=ar / ar.sum()); r1, r2 = np.sqrt(rng.random((2, 60000))); r2 = r2 * r2; B3 = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
SP = np.einsum('nk,nkc->nc', B3, X[TR[ti]]); SN = unit(np.einsum('nk,nkc->nc', B3, NV[TR[ti]])); SW = np.einsum('nk,nkb->nb', B3, W[TR[ti]])
grp = lambda w, *names: w[:, [i for b, i in ix.items() if i < NCROWD and any(b.startswith(n) for n in names)]].sum(1)
ALL = cKDTree(SP); arm, leg, headw = grp(SW, 'uarm', 'farm', 'hand'), grp(SW, 'uleg', 'lleg', 'foot', 'toe'), grp(SW, 'head', 'neck')
torso, arms, legs = (np.clip(q, 0, 1) for q in (1 - arm - headw, 1 - headw - grp(SW, 'hand'), leg - grp(SW, 'foot', 'toe')))
def off(p, part, gap):
    """Distance to a layer `gap` above one part of the body; elsewhere the layer dives under the skin. The body is closed, so inside and outside are never mixed up."""
    D, i = ALL.query(p, k=6, workers=2); a = np.einsum('nkc,nkc->nk', p[:, None] - SP[i], SN[i]); w = 1 / (D + .002); w /= w.sum(1, keepdims=True); s = (a * w).sum(1); s = np.where(D[:, 0] > .03, np.sign(s) * D[:, 0], s); on = (part[i] * w).sum(1); return s - gap * on + .07 * (1 - on)
j = lambda b: JW[ix[b]]; neck, chest, spine, hips = j('neck'), j('chest'), j('spine'), j('hips'); hipy, kneey = j('ulegL')[1], j('llegL')[1]; female = d['body']['sex'] == 'female'; N = 48; ANG = np.arange(N) / N * math.tau; DV = np.stack([np.sin(ANG), np.cos(ANG)], 1); core = SP[(arm < .3) & (headw < .3)]; CZ = float(core[(core[:, 1] > hipy) & (core[:, 1] < chest[1]), 2].mean())
def hull(sl): h = ((sl[:, [0, 2]] - [0, CZ]) @ DV.T).max(0); c = DV @ DV.T; r = np.where(c > .2, h[None] / np.maximum(c, .2), 9).min(1); return sum(np.roll(r, k) for k in range(-2, 3)) / 5
def drape(top, bot, slack, flare, cling):
    """How far cloth falling from the chest stands from the middle, by height and direction. cling: how much it follows the waist."""
    ys = np.arange(top, bot - .03, -.02); prof = np.array([hull(core[np.abs(core[:, 1] - y) < (.04 if y > hipy else .03)]) if (np.abs(core[:, 1] - y) < .03).sum() > 5 and y > .12 else np.zeros(N) for y in ys])
    for i in range(1, len(ys)): prof[i] = np.maximum(prof[i], prof[i - 1] * (cling if ys[i] > hipy - .02 else 1.))
    for _ in range(5): prof[1:-1] = (prof[:-2] + 2 * prof[1:-1] + prof[2:]) / 4
    low = np.clip((hipy + .05 - ys) / (hipy + .05 - bot), 0, 1)[:, None]; prof = prof + slack + low * flare + low * .010 * np.sin(ANG * 7 + 1.3 * np.sin(ANG * 2 + 1))
    def f(p):
        dx, dz = p[:, 0], p[:, 2] - CZ; r = np.hypot(dx, dz); a = (np.arctan2(dx, dz) % math.tau) / math.tau * N; i = a.astype(int) % N; t = a - np.floor(a); y = np.clip((top - p[:, 1]) / .02, 0, len(ys) - 1.001); k = y.astype(int); u = y - k; g = lambda k, i: prof[k, i % N]; R = (g(k, i) * (1 - t) + g(k, i + 1) * t) * (1 - u) + (g(k + 1, i) * (1 - t) + g(k + 1, i + 1) * t) * u; return np.maximum((r - R) * .92, p[:, 1] - top)
    return f
def sleeves(p, end, r0, r1, cuff):
    """Tubes along both arms; end: 1 = elbow, 2 = wrist. Returns the field and how far each point lies inside the opening."""
    f, m = np.full(len(p), 9.), np.full(len(p), 9.)
    for s in 'LR':
        a, b, c = j('uarm' + s), j('farm' + s), j('hand' + s); u, _ = capsule(p, a, b, r0, r0 + (r1 - r0) * .5); v, _ = capsule(p, b, c + (c - b) * .3, r0 + (r1 - r0) * .5, r1); f = np.minimum(f, smin(u, v, .05) if end > 1.2 else capsule(p, a, b, r0, r1)[0])
        q, n = (a + (b - a) * end, unit(b - a)) if end <= 1 else (b + (c - b) * (end - 1), unit(c - b)); m = np.minimum(m, np.maximum(-(p - q) @ n + cuff, np.linalg.norm(np.cross(p - q, n), axis=1) - r1 - .05)) # beyond the cut, but only round this arm
    return f, m
def thick(s, a, b, share): # how thick the arm is between two of its joints
    q = SP[SW[:, ix[a + 'L']] > share] - j(a + 'L'); return np.percentile(np.linalg.norm(np.cross(q, unit(j(b + 'L') - j(a + 'L'))), axis=1), s)
def neckline(p, h, tilt, r=.20): # a slanting cut round the neck: the front hangs lower
    q = neck + [0, h, 0]; n = unit(np.array([0, 1, tilt])); return np.maximum(-(p - q) @ n, np.linalg.norm((p - q)[:, [0, 2]], axis=1) - r)
def top(p, slack, ease, sl): return smin(off(p, arms, ease), sl, .05)
def garment(kind):
    """field(p) < 0 inside; cut(p) > 0 where there is cloth."""
    if kind == 'trousers':
        slim = .010 if female else .014; r = .072 if female else .088
        def field(p):
            f = off(p, legs, slim); hip = drape(chest[1], hipy - .06, slim, 0, .93)(p); hip = np.maximum(hip, hipy - .10 - p[:, 1]); f = smin(f, hip, .03)
            for s in 'LR': k, a = j('lleg' + s), j('foot' + s); t, _ = capsule(p, k + (k - a) * .15, a + (a - k) * .2, r * 1.02, r); f = smin(f, t, .06)
            return f
        waist = hipy + .115; return field, lambda p: np.minimum(waist - p[:, 1], p[:, 1] - .068), TROUSERS, .024
    if kind in ('tee', 'shirt', 'blouse'):
        slack, hem = {'tee': (.030, hipy - .045), 'shirt': (.030, hipy - .08), 'blouse': (.022, hipy - .065)}[kind]; dr = drape(chest[1] + .03, hem - .04, slack, .012, .96 if kind != 'blouse' else .93); r, r2 = thick(80, 'uarm', 'farm', .8), thick(75, 'farm', 'hand', .8)
        end = .62 if kind == 'tee' else 2.0 if kind == 'shirt' else 1.72; ra, rb = (r + .024, r + .034) if kind == 'tee' else (r + .020, r2 + .020) if kind == 'shirt' else (r + .016, r2 + .018)
        def field(p): f, _ = sleeves(p, end, ra, rb, 0); return smin(top(p, slack, .012, f), dr(p), .05)
        return field, lambda p: np.minimum(np.minimum(sleeves(p, end, ra, rb, 0)[1], neckline(p, .040 if kind != 'blouse' else .022, -.34 if kind != 'blouse' else -.5)), p[:, 1] - hem - .02 * np.cos(np.clip(p[:, 0] / .2, -1, 1) * math.pi) * (kind == 'shirt')), SHIRT, .024
    if kind in ('djellaba', 'abaya', 'tunic'):
        hem = {'djellaba': .095, 'abaya': .085, 'tunic': kneey + .10}[kind]; slack = .045 if kind != 'tunic' else .032; dr = drape(chest[1] + .02, hem - .04, slack, {'djellaba': .075, 'abaya': .10, 'tunic': .06}[kind], .975 if kind != 'tunic' else .95); r0, r1 = {'djellaba': (.078, .100), 'abaya': (.074, .090), 'tunic': (.066, .062)}[kind]
        r, r2 = thick(80, 'uarm', 'farm', .8), thick(75, 'farm', 'hand', .8); r0, r1 = max(r + .022, r0 - .010), max(r2 + .026, r1 - .012)
        def field(p):
            f, _ = sleeves(p, 2.03, r0, r1, 0); f = smin(top(p, slack, .016, f), dr(p), .06)
            if kind == 'djellaba' and not female: q = (p - (neck + [0, -.055, .105])) / [.125, .115, .058]; f = smin(f, (np.linalg.norm(q, axis=1) - 1) * .06, .035) # the hood lies on the back
            return f
        return field, lambda p: np.minimum(np.minimum(sleeves(p, 2.03, r0, r1, 0)[1], neckline(p, .034, -.35)), p[:, 1] - hem), TUNIC if kind == 'tunic' else ROBE, .031 if kind != 'tunic' else .027
    hp = X[grp(W, 'head') > .5]; eye = next(q for q in pr.parts if q['kind'] == 'eyes')['p'].mean(0); hd = j('head'); zf = hp[:, 2].min(); keep = hp[(hp[:, 2] > zf + .035)]; from scipy.spatial import ConvexHull; ch = ConvexHull(keep); eq = ch.equations # the head without its nose, taut
    chin = hp[np.abs(hp[:, 0]) < .02]; chin = min(chin[chin[:, 2] < zf + .04][:, 1].min(), eye[1] - .112); robe = d['wear'][0] in ('djellaba', 'abaya'); mid = np.array([0, (eye[1] + chin) / 2 + .012, 0]); half = (eye[1] - chin) / 2 + .052; wide = np.percentile(np.abs(hp[:, 0]), 98)
    def field(p):
        f = np.concatenate([(q @ eq[:, :3].T + eq[:, 3]).max(1) for q in np.array_split(p, 60)]) - .011; nk = capsule(p, neck + [0, -.05, .01], hd + [0, .02, .0], .092, .080)[0]; f = smin(f, nk, .05); yoke = off(p, torso, .066 if robe else .042); yoke = np.maximum(yoke, np.maximum(np.maximum(neck[1] - .23 - p[:, 1], p[:, 1] - neck[1] - .05), np.abs(p[:, 0]) - .20)); f = smin(f, yoke, .045)
        a = np.arctan2(p[:, 0], -p[:, 2] + hd[2]); y = p[:, 1] - neck[1]; w = np.clip((.17 - np.abs(y - .02)) / .1, 0, 1); return f + w * (.0055 * np.sin((y + .045 * np.cos(a) + .02 * a) * 135) + .003 * np.sin(y * 290 + a * 3))
    def cut(p):
        x, y = p[:, 0] / (wide * .76), (p[:, 1] - mid[1]) / half; oval = (np.sqrt(x * x + y * y) - 1) * .07; face = np.maximum(oval, p[:, 2] - (hd[2] - .028)); r = np.hypot(p[:, 0], (p[:, 2] - neck[2]) * .9); return np.minimum(face, .205 - r - .30 * np.maximum(0, neck[1] - .05 - p[:, 1]) - .035 * np.abs(p[:, 0]) / .2)
    return field, cut, SCARF, .0165
def even(v, f, edge, rounds=8):
    s = ml.MeshSet(verbose=False); s.add_mesh(ml.Mesh(v, f)); s.meshing_isotropic_explicit_remeshing(iterations=rounds, targetlen=ml.PureValue(edge), checksurfdist=False, featuredeg=60, adaptive=False); s.meshing_remove_unreferenced_vertices(); m = s.current_mesh(); return np.array(m.vertex_matrix()), np.array(m.face_matrix()).astype(int)
def clip(v, f, m):
    """Keeps what lies on the side where m > 0, cut cleanly along the line."""
    v, m = list(map(tuple, v)), list(m); mid, o = {}, []
    def cross(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid: t = m[a] / (m[a] - m[b]); mid[k] = len(v); v.append(tuple(np.array(v[a]) * (1 - t) + np.array(v[b]) * t)); m.append(0)
        return mid[k]
    for t in f:
        s = [m[i] > 0 for i in t]; n = sum(s)
        if n == 3: o.append(tuple(t)); continue
        if not n: continue
        k = s.index(True) if n == 1 else s.index(False); a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; p, q = cross(a, b), cross(a, c); o += [(a, p, q)] if n == 1 else [(p, b, c), (p, c, q)]
    return np.array(v), np.array(o)
def tidy(v, f): # the largest piece, without loose points
    s = ml.MeshSet(verbose=False); s.add_mesh(ml.Mesh(v, f)); s.meshing_merge_close_vertices(threshold=ml.PureValue(.0015)); s.meshing_repair_non_manifold_edges(); s.meshing_remove_connected_component_by_diameter(mincomponentdiag=ml.PureValue(.35)); s.meshing_remove_unreferenced_vertices(); m = s.current_mesh(); return np.array(m.vertex_matrix()), np.array(m.face_matrix()).astype(int)
def rim(v, f, rounds=14): # hems made even, without drawing them tight
    e, c = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0, return_counts=True); e = e[c == 1]
    for z in range(rounds * 2 // 2 * 2): a = np.zeros_like(v); k = np.zeros(len(v)); np.add.at(a, e[:, 0], v[e[:, 1]]); np.add.at(a, e[:, 1], v[e[:, 0]]); np.add.at(k, e.ravel(), 1); q = k == 2; v[q] = v[q] + (a[q] / 2 - v[q]) * (.5 if z % 2 == 0 else -.51)
    return v
def sew(kind):
    field, cut, code, edge = garment(kind); h = .011; lo, hi = X.min(0) - .12, X.max(0) + .12
    if kind == 'scarf': lo[1] = neck[1] - .3; lo[0], hi[0] = -.32, .32; h = .0075
    if kind == 'trousers': hi[1] = hipy + .2; lo[0], hi[0] = -.4, .4
    ax = [np.arange(lo[c], hi[c], h) for c in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); V = np.concatenate([field(q) for q in np.array_split(G, 24)]).reshape([len(a) for a in ax]); v, f, _, _ = marching_cubes(V, 0., spacing=(h,) * 3); v = v + lo; f = f[:, ::-1]
    for _ in range(3): # smooth away the steps of the grid
        a, k = np.zeros_like(v), np.zeros(len(v)); [(np.add.at(a, f[:, i], v[f[:, (i + 1) % 3]]), np.add.at(k, f[:, i], 1)) for i in range(3)]; v = v * .4 + a / np.maximum(k, 1)[:, None] * .6
    v, f = even(v, f, edge * .8, 4); v, f = clip(v, f, cut(v)); v, f = tidy(v, f); v = rim(v, f, 24); v, f = even(v, f, edge); v = rim(v, f); v, f = tidy(v, f); nrm = smooth_normals(v, f); outward = np.einsum('vc,vc->v', nrm, v - SP[ALL.query(v)[1]]).mean(); f = f if outward > 0 else f[:, ::-1]
    # which bones carry it: the nearest skin, blurred over the cloth; below the hips a skirt hangs between both legs
    D, i = ALL.query(v, k=8); w = 1 / (D + .01); w /= w.sum(1, keepdims=True); full = np.einsum('vk,vkb->vb', w, SW[i]); hand = [ix['hand' + s] for s in 'LR']
    for s in 'LR': full[:, ix['farm' + s]] += full[:, ix['hand' + s]]; full[:, ix['hand' + s]] = 0
    if code in (ROBE, TUNIC, SHIRT):
        on = full[:, [i for b, i in ix.items() if i < NCROWD and b[:4] in ('uarm', 'farm', 'clav')]].sum(1); y = v[:, 1]; left = np.sign(j('ulegL')[0]); q = np.zeros_like(full); u = np.clip((y - hipy) / (spine[1] - hipy), 0, 1); c = np.clip((y - spine[1]) / (chest[1] - spine[1]), 0, 1); k = np.clip((hipy - y) / .16, 0, 1) * .85; lo_ = np.clip((kneey + .08 - y) / .16, 0, 1); lr = np.clip(.5 + left * v[:, 0] / .26, 0, 1); q[:, ix['chest']] = c; q[:, ix['spine']] = (1 - c) * u; q[:, ix['hips']] = (1 - c) * (1 - u) * (1 - k)
        for s, z in (('L', lr), ('R', 1 - lr)): q[:, ix['uleg' + s]] = k * z * (1 - lo_ * .8); q[:, ix['lleg' + s]] = k * z * lo_ * .8
        t = np.clip((chest[1] + .06 - y) / .12, 0, 1) * np.clip((.45 - on) / .3, 0, 1) if code != SHIRT else np.clip((spine[1] + .02 - y) / .1, 0, 1) * np.clip((.3 - on) / .3, 0, 1); full = full * (1 - t[:, None]) + q * t[:, None]
    if code == SCARF: full[:, ix['head']] += full[:, ix['neck']] * .3; full[:, ix['neck']] *= .7
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); cnt = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for _ in range(4): a = np.zeros_like(full); np.add.at(a, e[:, 0], full[e[:, 1]]); np.add.at(a, e[:, 1], full[e[:, 0]]); full = full * .4 + a / cnt * .6
    bi = np.argsort(-full, 1)[:, :4]; w = np.zeros_like(full); np.put_along_axis(w, bi, np.take_along_axis(full, bi, 1), 1); w = np.round(w / w.sum(1, keepdims=True) * 255) / 255; w /= w.sum(1, keepdims=True); print(NAME, kind, len(v), 'points', len(f), 'triangles', flush=True); return dict(kind=kind, v=v, f=f, w=w, code=code, field=field, cut=cut)
# ---- hanging and walking
to = lambda p: p[:, [0, 2, 1]] * [1, -1, 1]; fro = lambda p: p[:, [0, 2, 1]] * [1, 1, -1]; SETTLE, EASE = 48, 14; START = SETTLE + EASE; END = START + FR * 2
def track(x, w):
    s = skin(x, w, STAND)[0]; a = [skin(x, w, m)[0] for m in ANIM[:FR]]; o = []
    for f in range(END + 1):
        if f <= SETTLE: o.append(to(s))
        elif f < START: t = (f - SETTLE) / EASE; o.append(to(s * (1 - t) + a[0] * t))
        else: o.append(to(a[(f - START) % FR]))
    return o
def cached(name, faces, frames):
    me = bpy.data.meshes.new(name); me.from_pydata(frames[0].tolist(), [], faces.tolist()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); p = f'{tmp}/{name}.pc2'
    with open(p, 'wb') as h: h.write(b'POINTCACHE2\0' + struct.pack('<iiffi', 1, len(frames[0]), 0., 1., len(frames))); [h.write(q.astype('<f4').tobytes()) for q in frames]
    m = o.modifiers.new('c', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = p; m.frame_start = 1; m.interpolation = 'LINEAR'; return o
def soft(v, f):
    """Irons out creases finer than the weave of points, and frayed edges."""
    v = rim(v.copy(), f, 5)
    for k in (.45, -.40, .45, -.40): a, c = np.zeros_like(v), np.zeros(len(v)); [(np.add.at(a, f[:, i], v[f[:, (i + 1) % 3]]), np.add.at(c, f[:, i], 1)) for i in range(3)]; v = v + (a / np.maximum(c, 1)[:, None] - v) * k * (~EDGE(f, len(v)))[:, None]
    return v
def EDGE(f, n): e, c = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0, return_counts=True); m = np.zeros(n, bool); m[e[c == 1].ravel()] = True; return m
def hang(g, under):
    """under: what is worn beneath it adds to the body."""
    global tmp; tmp = tempfile.mkdtemp(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = END + 1; sc.render.fps = 30; v, f, w, code = g['v'], g['f'], g['w'], g['code']; y = v[:, 1]
    fat = np.full(len(X), .004); 
    show = grp(W, 'hand') < .5; bf = TR[show[TR].all(1)]; bo = cached('body', bf, track(X + NV * fat[:, None], W)); bo.modifiers.new('s', 'COLLISION'); bo.collision.thickness_outer = .004; bo.collision.cloth_friction = 8
    for i, u in enumerate(under): co = cached(f'under{i}', u['f'], [to(q + smooth_normals(q, u['f']) * .005) for q in u['all']]); co.modifiers.new('s', 'COLLISION'); co.collision.thickness_outer = .004; co.collision.cloth_friction = 8
    o = cached('cloth', f, track(v, w)); vg = o.vertex_groups.new(name='pin'); out = grp(w, 'uarm', 'farm')
    if code == TROUSERS: pin = np.maximum(np.clip((y - hipy - .05) / .05, 0, 1), .06 + .10 * np.clip((.14 - y) / .06, 0, 1))
    elif code == SCARF: pin = np.clip(.16 + grp(w, 'head') * 1.4, 0, 1)
    else: high = chest[1] + .10; pin = np.clip((y - high) / .05, 0, 1) * (1 - np.clip(out * 1.6 - .5, 0, 1) * .85); pin = np.maximum(pin, .012)
    if code == SHIRT: pin = np.maximum(pin, .22 * np.clip((hipy + .06 - y) / .06, 0, 1) * (out < .3)) # it does not ride up
    [vg.add([i], float(q), 'REPLACE') for i, q in enumerate(pin)]
    c = o.modifiers.new('k', 'CLOTH'); q = c.settings; q.quality = 9; q.mass = .22 if code == SHIRT else .30; q.air_damping = 1.4; q.tension_stiffness = q.compression_stiffness = 16; q.shear_stiffness = 7; q.bending_stiffness = {SHIRT: .7, TROUSERS: 3., SCARF: 1.5}.get(code, 1.); q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.4; q.shrink_min = {SHIRT: -.015, TROUSERS: -.03, SCARF: 0.}.get(code, -.012); c.collision_settings.distance_min = .004; c.collision_settings.collision_quality = 5; c.collision_settings.use_self_collision = False
    bpy.ops.object.effector_add(type='WIND', location=(0, 5, 1)); wi = bpy.context.object; wi.rotation_euler = (math.radians(98), 0, 0); wi.field.strength = 0; wi.field.noise = 2; wi.field.flow = .4; wi.field.seed = 3; wi.field.keyframe_insert('strength', frame=SETTLE + 2); wi.field.strength = 30; wi.field.keyframe_insert('strength', frame=SETTLE + 12)
    c.point_cache.frame_start = 1; c.point_cache.frame_end = END + 1; dg = bpy.context.evaluated_depsgraph_get(); got = {}
    for fr in range(1, END + 2):
        sc.frame_set(fr)
        if True: me = o.evaluated_get(dg).to_mesh(); a = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', a); got[fr] = soft(fro(a.reshape(-1, 3)), f)
    g['all'] = [got[k] for k in range(1, END + 2)]
    rest, _ = unskin(got[SETTLE + 1], w, STAND); loop = []
    for k in range(FR): t = max(0, (k - FR * .66) / (FR * .34)); loop.append(got[START + 1 + FR + k] * (1 - t) + got[START + 1 + k] * t)
    D, NN = [], []
    for k in range(KEEP): m = ANIM[int(k * FR / KEEP)]; p = loop[int(k * FR / KEEP)]; r, I = unskin(p, w, m); D.append(r - rest); NN.append(unit(np.einsum('vij,vj->vi', I, smooth_normals(p, f))))
    g.update(rest=rest, D=np.array(D), N=np.array(NN), n=unit(np.einsum('vij,vj->vi', unskin(got[SETTLE + 1], w, STAND)[1], smooth_normals(got[SETTLE + 1], f)))); print(NAME, g['kind'], 'settled by', np.round(np.linalg.norm(rest - v, axis=1).mean(), 3), 'strays', np.round([np.abs(D).mean(), np.percentile(np.abs(D), 99), np.abs(D).max()], 3), flush=True); return g
def main():
    clothes = [sew(k) for k in d['wear']]; worn = []
    for i, g in enumerate(clothes): hang(g, clothes[:i]); worn.append(g['code'])
    # ---- skin and trousers that nobody can see are left out
    def hidden(p, by, deep=.03): h = np.zeros(len(p), bool); [h.__ior__((g['cut'](p) > deep) & (g['field'](p) < -.002)) for g in by]; return h
    pr.finish_body(bod); h = hidden(bod['p'], clothes, .05); k = ~h[bod['tv']].all(1); bod['tv'], bod['tu'] = bod['tv'][k], bod['tu'][k]
    if d.get('hair') and SCARF in worn: pr.parts = [q for q in pr.parts if q['kind'] != 'hair']
    if SHIRT in worn or TUNIC in worn: t = clothes[0]; h = hidden(t['v'], clothes[1:2], .13); t['f'] = t['f'][~h[t['f']].all(1)]
    P, N, U, Q, Ti, I, K, ref = [], [], [], [], [], [], [], []; base = 0; row = 0
    for q in sorted(pr.parts, key=lambda q: q['kind'] in ('hair', 'brows', 'eyes')):
        n = smooth_normals(q['p'], q['tv']); uq, inv = np.unique(np.stack([q['tv'].ravel(), q['tu'].ravel()], 1), axis=0, return_inverse=True); cx, cy, cs = PLACE[q['cell']]; uv = np.clip(q['uv'][uq[:, 1]], .003, .997)
        P.append(q['p'][uq[:, 0]]); N.append(n[uq[:, 0]]); U.append(np.stack([(cx + uv[:, 0] * cs) / SHEET[0], (cy + (1 - uv[:, 1]) * cs) / SHEET[1]], 1)); Q.append(q['w'][uq[:, 0]]); Ti.append(np.zeros(len(uq))); I.append(inv.reshape(-1, 3) + base); K.append(np.full(len(q['tv']), dict(skin=0, hair=1, brows=1, eyes=1).get(q['kind'], 2))); ref.append(np.full(len(uq), -1)); base += len(uq)
    for g in clothes: n = len(g['rest']); P.append(g['rest']); N.append(g['n']); U.append(np.stack([np.clip(np.arctan2(g['v'][:, 0], -g['v'][:, 2] + CZ) / math.tau + .5, 0, 1), np.clip(g['v'][:, 1] / 2, 0, 1)], 1)); Q.append(g['w']); Ti.append(np.full(n, g['code'])); I.append(g['f'] + base); K.append(np.full(len(g['f']), 2)); ref.append(np.arange(n) + row); base += n; row += n
    P, N, U, Q, Ti, I, K, ref = map(np.concatenate, (P, N, U, Q, Ti, I, K, ref)); headw = Q[:, [3, 4]].sum(1) > .5; ht = headw[I].all(1); o = np.argsort(ht, kind='stable'); I, K, ht = I[o], K[o], ht[o]
    t4 = np.argsort(-Q, 1)[:, :4]; w = np.take_along_axis(Q, t4, 1); w /= w.sum(1, keepdims=True); w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    sheet = Image.new('RGBA', SHEET, (255, 255, 255, 255))
    def put(cell, f, mul=None, flat=False):
        x, y, s = PLACE[cell]; im = img(f, s)
        if flat: im.putalpha(255)
        if mul: im = Image.fromarray(np.clip(np.asarray(im) * np.array([*mul, 1]), 0, 255).astype(np.uint8), 'RGBA')
        sheet.paste(im, (x, y))
    put('skin', 'skin_' + d['skin'] + '.jpg', d.get('tone')); put('shoes', 'outfit_' + d['shoes'] + '.jpg'); put('eyes', 'eyes_brown.png', None, True); put('brows', 'eyebrows_eyebrow0%02d.png' % d.get('brow', 6), (.35, .3, .3))
    if d.get('hair'): put('hair', 'hair_' + d['hair'] + '.png', d.get('hairtone'))
    sheet.save(OUTW + NAME + '.webp', quality=84, method=6); D = np.concatenate([g['D'] for g in clothes], 1); NN = np.concatenate([g['N'] for g in clothes], 1)
    top_ = float(P[:, 1].max()); head = dict(name=NAME, bones=BONES[:NCROWD], parent=PARENT[:NCROWD], joints=np.round(JW, 5).tolist(), verts=len(P), tris=len(I), height=round(top_, 3), frames=FR, stride=round(stride, 3), steps=KEEP); arrays = dict(pos=P.astype('<f4'), nrm=N.astype('<f4'), uv=U.astype('<f4'), bone=t4.astype('u1'), wgt=w8.astype('u1'), tint=Ti.astype('u1'), idx=I.astype('<u4'), kind=K.astype('u1'), anim=ANIM.astype('<f4'), ref=ref.astype('<f4'), stray=D.astype('<f4'), dir=NN.astype('<f4')); head['arrays'] = {}; blob = b''
    for k, a in arrays.items(): b = a.tobytes(); head['arrays'][k] = [len(blob), a.dtype.str, a.size]; blob += b + b'\0' * (-len(b) % 4)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(OUTW + NAME + '.raw', 'wb').write(struct.pack('<I', len(h)) + h + blob); print(NAME, len(P), 'points', len(I), 'triangles, stride', head['stride'], flush=True)
main()
