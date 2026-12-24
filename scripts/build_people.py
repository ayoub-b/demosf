"""Build the rider from MakeHuman's CC0 body data; scripts/blender/tailor.py uses the same bodies, bones and walk for the passers-by.

usage: python scripts/build_people.py <ara3d-data assets folder> <output folder> [name ...]
Writes <name>.raw (json header + arrays) and <name>.webp; scripts/pack_people.mjs then makes the light versions.
Everything is turned to face -z, in metres, standing on y = 0.
"""
import sys, json, gzip, struct, math
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
T = dict(Uint32Array='<u4', Float32Array='<f4', Uint16Array='<u2', Uint8Array='u1')
def pack(f):
    b = gzip.decompress(open(SRC + f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); base = 8 + n
    base = len(b) - max((a['offset'] + a['length'] * np.dtype(T[a['type']]).itemsize for a in h['arrays']), default=0) if (len(b) - base) else base
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], 8 + n + a['offset']) for a in h['arrays']}
BM, BA = pack('base.pack'); TM, TA = pack('targets.pack')
BASE = BA['positions'].reshape(-1, 3).astype(float)
def target(n, k=1.0):
    o, c, s = TM['targets'][n]; i = np.cumsum(TA['idx'][o:o + c].astype(np.int64)); d = np.zeros_like(BASE)
    v = np.stack([(TA[a + 'lo'][o:o + c].astype(np.uint16) | TA[a + 'hi'][o:o + c].astype(np.uint16) << 8).astype(np.int16) for a in 'xyz'], 1); v = np.cumsum(v.astype(np.int64), 0); d[i] = v * s * k; return d

BONES = ['hips', 'spine', 'chest', 'neck', 'head']; PARENT = [-1, 0, 1, 2, 3]
for s in 'LR':
    for b, p in [('clav', 'chest'), ('uarm', 'clav'), ('farm', 'uarm'), ('hand', 'farm'), ('uleg', 'hips'), ('lleg', 'uleg'), ('foot', 'lleg'), ('toe', 'foot')]:
        BONES.append(b + s); PARENT.append(BONES.index(p + s if p + s in BONES else p))
NCROWD = len(BONES)
for s in 'LR':
    for f in range(1, 6):
        for j in range(1, 4): BONES.append(f'f{f}{j}{s}'); PARENT.append(BONES.index(f'f{f}{j-1}{s}') if j > 1 else BONES.index('hand' + s))
HEADJ = dict(hips='spine05', spine='spine03', chest='spine02', neck='neck01', head='head')
for s in 'LR':
    HEADJ.update({'clav' + s: 'clavicle.' + s, 'uarm' + s: 'upperarm01.' + s, 'farm' + s: 'lowerarm01.' + s, 'hand' + s: 'wrist.' + s, 'uleg' + s: 'upperleg01.' + s, 'lleg' + s: 'lowerleg01.' + s, 'foot' + s: 'foot.' + s, 'toe' + s: 'toe1-1.' + s})
    for f in range(1, 6):
        for j in range(1, 4): HEADJ[f'f{f}{j}{s}'] = f'finger{f}-{j}.{s}'
par = {b['name']: b['parent'] for b in BM['bones']}
def main_bone(n):
    direct = {v: k for k, v in HEADJ.items()}; direct.update({'root': 'hips', 'spine04': 'spine', 'spine01': 'chest', 'neck02': 'neck', 'neck03': 'neck'})
    while n and n not in direct: n = par[n]
    return BONES.index(direct.get(n, 'hips'))
BMAP = np.array([main_bone(b['name']) for b in BM['bones']])
W = np.zeros((len(BASE), len(BONES))); vi = np.repeat(np.arange(len(BASE)), np.diff(BA['wOff'].astype(int))); np.add.at(W, (vi, BMAP[BA['wBone']]), BA['wVal']); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

def body(sex, age='young', muscle='averagemuscle', weight='averageweight', race=(('caucasian', 1),), height=0.0, extra=()):
    v = BASE + target(f'macrodetails/universal-{sex}-{age}-{muscle}-{weight}')
    for r, k in race: v = v + target(f'macrodetails/{r}-{sex}-{age}', k)
    v = v + target(f'macrodetails/proportions/{sex}-{age}-{muscle}-{weight}-idealproportions', .6)
    if height: v = v + target(f"macrodetails/height/{sex}-{age}-{muscle}-{weight}-{'max' if height > 0 else 'min'}height", abs(height))
    for n, k in extra: v = v + target(n, k)
    return v

def smooth_normals(p, tris):
    n = np.zeros_like(p); a, b, c = p[tris[:, 0]], p[tris[:, 1]], p[tris[:, 2]]; f = np.cross(b - a, c - a)
    for i in range(3): np.add.at(n, tris[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def tri(sizes, a):
    o, out = 0, []
    if len(sizes) and (sizes == 4).all(): q = a.reshape(-1, 4); return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    for s in sizes:
        for i in range(1, s - 1): out.append((a[o], a[o + i], a[o + i + 1]))
        o += s
    return np.array(out)

# where each picture sits on the shared sheet: x, y, size (of 1024)
CELL = dict(skin=(0, 0, 512), outfit=(512, 0, 512), hair=(0, 512, 512), shoes=(512, 512, 256), eyes=(768, 512, 256), brows=(512, 768, 256), cloth=(768, 768, 256))
class Person:
    def __init__(self, v): self.v = v; self.parts = []; self.gone = np.zeros(len(BASE), bool)
    def proxy(self, f, cell, tint=0, hide=True):
        m, a = pack('proxies/' + f + '.pack'); r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); v = self.v
        sc = np.array([abs(v[p][i] - v[q][i]) / d for i, (p, q, d) in enumerate(m['scale'])])
        p = (v[r] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * sc; bw = np.maximum((W[r] * w[..., None]).sum(1), 0); bw /= bw.sum(1, keepdims=True)
        tv, tu = tri(a['faceSizes'], a['faceVerts']), tri(a['faceSizes'], a['faceUVs']); 
        if hide and len(a.get('deleteVerts', [])): self.gone[a['deleteVerts']] = True
        self.parts.append(dict(p=p, w=bw, tv=tv, tu=tu, uv=a['uvs'].reshape(-1, 2), cell=cell, tint=tint, refs=r, kind=cell, two=m.get('material', {}).get('doubleSided', False))); return self.parts[-1]
    def finish_body(self, part):  # drop skin that is hidden under clothes
        hid = self.gone[part['refs']].all(1); k = ~hid[part['tv']].any(1) if hid.any() else np.ones(len(part['tv']), bool); part['tv'], part['tu'] = part['tv'][k], part['tu'][k]
    def joint(self, b): return self.v[BM['joints'][HEADJ[b] + '____head']].mean(0)

def rot(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); x, y, z = axis; C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def aim(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); x = np.cross(a, b); s = np.linalg.norm(x); return np.eye(3) if s < 1e-8 else rot(x / s, math.degrees(math.atan2(s, a @ b)))
curve = lambda k, t: np.interp(t % 1, [p[0] for p in k], [p[1] for p in k])
HIP = [(0, 28), (.1, 25), (.2, 17), (.3, 7), (.4, -3), (.5, -10), (.6, -6), (.7, 12), (.8, 26), (.9, 31), (1, 28)]; KNEE = [(0, 4), (.07, 13), (.15, 18), (.3, 9), (.4, 5), (.5, 11), (.6, 34), (.68, 56), (.75, 59), (.85, 35), (.95, 7), (1, 4)]; ANK = [(0, 0), (.07, -6), (.3, 6), (.45, 10), (.55, -2), (.63, -17), (.75, -3), (.9, 1), (1, 0)]
X = np.array([1., 0, 0]); Y = np.array([0, 1., 0]); Z = np.array([0, 0, 1.])
# after the walking cycle: 0 stand, 1-2 wave, 3 stand, 4-5 talk with the hands, 6 sit, 7 sit and drink, 8 look at a phone.
# each: (upper arm, forearm) directions for the left, then the right arm, x away from the body, y up, z forward; then hip and head angles
A0 = ((.13, -1, .05), (.02, -1, .12)); POSES = [(A0, A0, 0, 0), (A0, ((.95, .25, .2), (.30, 1, .1)), 0, 0), (A0, ((.95, .32, .2), (-.35, 1, .1)), 0, 0), (A0, A0, 0, 0), (A0, ((.25, -1, .25), (.25, .15, .95)), 0, 4), (((.22, -1, .2), (.2, .1, .95)), ((.3, -1, .35), (.05, .55, .85)), 0, -4), (((.2, -1, .45), (-.25, -.02, 1)), ((.2, -1, .45), (-.2, -.02, 1)), 86, 3), (((.2, -1, .45), (-.25, -.02, 1)), ((.35, -.7, .6), (-.45, .8, .35)), 86, 0), (A0, ((.10, -1, .28), (-.30, .45, .85)), 0, 20)]
def walk(J, ground, frames, swing=1.0, out=.13):
    """Skin matrices for one walking cycle from textbook joint angles, then the poses in POSES."""
    ix = {b: i for i, b in enumerate(BONES)}; rows, feet = [], []
    for f in range(frames + len(POSES)):
        idle = f >= frames; po = POSES[max(0, f - frames)]; t = f / frames; R = [np.eye(3)] * NCROWD; c2 = 0 if idle else math.cos(2 * math.pi * t); sw = 0 if idle else 1
        R[0] = rot(Y, 5 * c2) @ rot(X, -2); R[1] = rot(Y, 1 * c2) @ rot(X, -2.5); R[2] = rot(Y, -6 * c2) @ rot(X, -3); R[3] = rot(Y, -2 * c2); R[4] = rot(X, -po[3]) if idle else np.eye(3)
        for s, ph in (('L', 0), ('R', .5)):
            u = t + ph; h, k, a = (curve(HIP, u) * sw, curve(KNEE, u) * sw, curve(ANK, u) * sw) if not idle else (po[2], po[2] * 1.02 + 2, 0); sg = np.sign(J[ix['uleg' + s]][0])
            straight = aim(J[ix['lleg' + s]] - J[ix['uleg' + s]], np.array([-.03 * sg, -1, 0])); R[ix['uleg' + s]] = rot(X, h) @ straight; sl = aim(J[ix['foot' + s]] - J[ix['lleg' + s]], np.array([-.03 * sg, -1, .02])); R[ix['lleg' + s]] = rot(X, h - k) @ sl; fo = rot(X, h - k + a); R[ix['foot' + s]] = fo; R[ix['toe' + s]] = fo if .1 < 0 else rot(X, max(0, 0 - (h - k + a)) * .75) @ fo if (h - k + a) < -8 else fo
            arm = -curve(HIP, u) * .75 * swing * sw + 4; el = 14 + (0 if idle else max(0, arm) * .7 + 6); R[ix['clav' + s]] = R[2]
            R[ix['uarm' + s]] = rot(X, arm) @ aim(J[ix['farm' + s]] - J[ix['uarm' + s]], np.array([out * sg, -1, 0.02])); R[ix['farm' + s]] = rot(X, arm + el) @ aim(J[ix['hand' + s]] - J[ix['farm' + s]], np.array([(out * .5 - .045) * sg, -1, 0])); R[ix['hand' + s]] = R[ix['farm' + s]]
            if idle: (ux, uy, uz), (fx, fy, fz) = po[0 if s == 'L' else 1]; ux, fx = max(ux, out), max(fx, out * .5 - .045) if fx >= 0 else fx; R[ix['uarm' + s]] = aim(J[ix['farm' + s]] - J[ix['uarm' + s]], np.array([ux * sg, uy, -uz])); R[ix['farm' + s]] = aim(J[ix['hand' + s]] - J[ix['farm' + s]], np.array([fx * sg, fy, -fz])); R[ix['hand' + s]] = R[ix['farm' + s]]
        p = [None] * NCROWD; p[0] = J[0].copy()
        for i in range(1, NCROWD): q = PARENT[i]; p[i] = p[q] + R[q] @ (J[i] - J[q])
        lo = min(min((p[ix[b + s]] + R[ix[b + s]] @ (g - J[ix[b + s]]))[1] for g in ground[b + s]) for s in 'LR' for b in ('foot', 'toe')); 
        for q in p: q[1] -= lo
        rows.append([np.concatenate([R[i], (p[i] - R[i] @ J[i])[:, None]], 1) for i in range(NCROWD)]); feet.append(p[ix['footL']][2])
    fz = np.array(feet[:frames]); a, b = int(.12 * frames), int(.45 * frames); return np.array(rows, '<f4'), float(abs(fz[b] - fz[a]) / ((b - a) / frames))

PLAIN = {'outfit_male_casualsuit04': [(.555, .16, .085, .17, .16)], 'outfit_male_casualsuit02': [(.555, .16, .085, .17, .16)], 'outfit_male_casualsuit06': [(.58, .17, .14, .5, .32), (.24, .15, .09, .5, .32)], 'outfit_female_casualsuit01': [(.80, .30, .115, .30, .28)], 'outfit_female_casualsuit02': [(.80, .30, .115, .30, .28)]}
def img(f, size):
    im = Image.open(SRC + 'textures/' + f).convert('RGBA'); w = im.width
    for x, y, r, a, b in PLAIN.get(f.split('.')[0].replace('_solid', '').replace('_dye', ''), []):
        r = int(r * w); p = im.crop((int(a * w) - r, int(b * w) - r, int(a * w) + r, int(b * w) + r)); g = np.hypot(*np.meshgrid(np.linspace(-1, 1, 2 * r), np.linspace(-1, 1, 2 * r))); im.paste(p, (int(x * w) - r, int(y * w) - r), Image.fromarray((np.clip((1 - g) * 6, 0, 1) * 255).astype(np.uint8)))
    return im.resize((size, size), Image.LANCZOS)
def build(name, d, fine=False):
    pr = Person(body(**d['body'])); bod = pr.proxy('body_' + d['body']['sex'] + '_generic', 'skin'); bod['all_tv'] = bod['tv'].copy(); bod['n'] = smooth_normals(bod['p'], bod['tv'])
    if d.get('outfit'): pr.proxy('outfit_' + d['outfit'], 'outfit', d.get('tint', .55))
    pr.proxy('shoes_' + d.get('shoes', 'shoes02'), 'shoes'); pr.proxy('eyes_low-poly', 'eyes'); pr.proxy('eyebrows_eyebrow0%02d' % d.get('brow', 6), 'brows')
    if d.get('hair'): pr.proxy('hair_' + d['hair'], 'hair')
    pr.finish_body(bod)
    # one mesh, split where the picture has a seam
    P, N, U, Q, Ti, I, K = [], [], [], [], [], [], []; base = 0; order = sorted(pr.parts, key=lambda q: q['kind'] in ('hair', 'brows', 'eyes'))
    for q in order:
        if not len(q['tv']): continue
        n = smooth_normals(q['p'], q['tv']); pairs = np.stack([q['tv'].ravel(), q['tu'].ravel()], 1); uq, inv = np.unique(pairs, axis=0, return_inverse=True); cx, cy, cs = CELL[q['cell']]; uv = np.clip(q['uv'][uq[:, 1]], .003, .997)
        P.append(q['p'][uq[:, 0]]); N.append(n[uq[:, 0]]); U.append(np.stack([(cx + uv[:, 0] * cs) / 1024, (cy + (1 - uv[:, 1]) * cs) / 1024], 1)); Q.append(q['w'][uq[:, 0]]); Ti.append(np.full(len(uq), q['tint'])); t = inv.reshape(-1, 3) + base; I.append(t); K.append(np.full(len(t), dict(skin=0, hair=1, brows=1, eyes=1).get(q['kind'], 2))); base += len(uq)
    P, N, U, Q, Ti, I, K = map(np.concatenate, (P, N, U, Q, Ti, I, K)); J = np.array([pr.joint(b) for b in BONES])
    F = np.array([-.1, .1, -.1]); lo = P[:, 1].min(); P[:, 1] -= lo; J[:, 1] -= lo; P, J, N = P * F, J * F, N * np.array([-1, 1, -1])
    head = Q[:, [3, 4]].sum(1) > .5; ht = head[I].all(1); o = np.argsort(ht, kind='stable'); I, K, ht = I[o], K[o], ht[o]
    nb = len(BONES) if fine else NCROWD
    if not fine:
        for i in range(NCROWD, len(BONES)): Q[:, BONES.index('hand' + BONES[i][-1])] += Q[:, i]
        Q = Q[:, :NCROWD]
    top = np.argsort(-Q, 1)[:, :4]; w = np.take_along_axis(Q, top, 1); w /= w.sum(1, keepdims=True); w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    sheet = Image.new('RGBA', (1024, 1024), (255, 255, 255, 255)); S = 2 if fine else 1; sheet = sheet.resize((1024 * S, 1024 * S))
    def put(cell, f, mul=None, flat=False):
        x, y, s = CELL[cell]; im = img(f, s * S)
        if flat: im.putalpha(255)
        if mul: im = Image.fromarray(np.clip(np.asarray(im) * np.array([*mul, 1]), 0, 255).astype(np.uint8), 'RGBA')
        sheet.paste(im, (x * S, y * S))
    put('skin', 'skin_' + d['skin'] + '.jpg', d.get('tone')); put('shoes', 'outfit_' + d.get('shoes', 'shoes02') + '.jpg', d.get('shoetone')); put('eyes', 'eyes_brown.png', None, True); put('brows', 'eyebrows_eyebrow0%02d.png' % d.get('brow', 6), (.35, .3, .3))
    if d.get('outfit'): put('outfit', 'outfit_' + d['outfit'] + '.' + d.get('ext', 'jpg'), d.get('dye'))
    if d.get('hair'): put('hair', 'hair_' + d['hair'] + '.png', d.get('hairtone'))
    x, y, s = CELL['cloth']; r = np.random.default_rng(1); g = np.clip(226 + r.normal(0, 7, (s * S, s * S)) + 2.5 * np.sin(np.arange(s * S) * .9)[None, :], 0, 255); stripe = d.get('stripe'); 
    if stripe: g = g * (1 - .16 * ((np.arange(s * S) // (4 * S)) % 4 == 0))[None, :]
    sheet.paste(Image.fromarray(np.dstack([g, g, g, np.full_like(g, 255)]).astype(np.uint8), 'RGBA'), (x * S, y * S)); sheet.save(OUT + name + '.webp', quality=84, method=6)
    head = dict(name=name, bones=BONES[:nb], parent=PARENT[:nb], joints=np.round(J[:nb], 5).tolist(), verts=len(P), tris=len(I), bodyTris=int((~ht).sum()), height=round(float(P[:, 1].max()), 3)); arrays = dict(pos=P.astype('<f4'), nrm=N.astype('<f4'), uv=U.astype('<f4'), bone=top.astype('u1'), wgt=w8.astype('u1'), tint=(Ti * 255).astype('u1'), idx=I.astype('<u4'), kind=K.astype('u1'))
    if not fine:
        gr = {}
        for s in 'LR':
            for b in ('foot', 'toe'): m = np.where((Q[:, BONES.index(b + s)] > .5))[0]; m = m[np.argsort(P[m, 1])[:14]]; m = np.concatenate([m, np.where(Q[:, BONES.index(b + s)] > .5)[0][:: 25]]); gr[b + s] = P[m]
        A, stride = walk(J[:NCROWD], gr, 32, d.get('swing', 1)); arrays['anim'] = A; head.update(frames=32, stride=round(stride, 3))
    head['arrays'] = {}; blob = b''
    for k, a in arrays.items(): b = a.tobytes(); head['arrays'][k] = [len(blob), a.dtype.str, a.size]; blob += b + b'\0' * (-len(b) % 4)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(OUT + name + '.raw', 'wb').write(struct.pack('<I', len(h)) + h + blob); print(name, len(P), 'verts', len(I), 'tris', head.get('stride'), head['height'])

MIX = (('caucasian', .75), ('african', .25)); TAN = (.90, .80, .71); BLK = (.22, .19, .18)
CAST = {
    'rider': dict(body=dict(sex='male', race=MIX), skin='young_caucasian_male', tone=TAN, outfit='male_casualsuit04', hair='short02', hairtone=BLK, shoes='shoes02')}
if __name__ == '__main__':
    for n in sys.argv[3:] or CAST: build(n, CAST[n], n == 'rider')
