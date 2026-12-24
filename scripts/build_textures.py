"""Draw the mosque's stone, zellige, roof tiles, carved plaster, bronze and paving.

usage: python scripts/build_textures.py <output folder> [name ...]
Each surface is two pictures: name_c.webp (colour, with roughness in alpha) and name_n.webp (normals).
Everything repeats without a seam.
"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw
OUT = sys.argv[1].rstrip('/') + '/'
def noise(n, beta, seed, ax=1.0, ay=1.0):
    r = np.random.default_rng(seed); fx = np.fft.fftfreq(n)[None, :] * n * ax; fy = np.fft.fftfreq(n)[:, None] * n * ay; k = np.hypot(fx, fy); k[0, 0] = 1
    z = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) / k ** beta).real; z -= z.mean(); return z / z.std()
def blur(a, s):
    n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (math.pi * s) ** 2 * (f[None, :] ** 2 + f[:, None] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real
def save(name, col, rough, h, strength, q=82):
    """col 0-1 rgb, h in pixels of height."""
    n = h.shape[0]; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * strength; l = np.sqrt(dx * dx + dy * dy + 1)
    ao = np.clip(1 - .5 * np.clip((blur(h, n / 90) - h) * strength / 6, 0, 1), 0, 1)[..., None]; c = np.clip(col * ao, 0, 1); a = np.clip(rough, .02, 1)
    Image.fromarray((np.dstack([c, a]) * 255 + .5).astype(np.uint8), 'RGBA').save(OUT + name + '_c.webp', quality=q, alpha_quality=70, method=5)
    Image.fromarray((np.dstack([-dx / l * .5 + .5, dy / l * .5 + .5, 1 / l * .5 + .5]) * 255 + .5).astype(np.uint8), 'RGB').save(OUT + name + '_n.webp', quality=q, method=5); print(name)
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
class Pieces:
    """Cut tiles: each polygon gets its own number, colour and tilt; what is left is grout. Drawn wrapped round the edges."""
    def __init__(s, n, ss=2): s.n, s.ss = n, ss; s.im = Image.new('I', (n * ss, n * ss), 0); s.d = ImageDraw.Draw(s.im); s.cols = [(0, 0, 0)]
    def add(s, pts, col):
        i = len(s.cols); s.cols.append(col); N = s.n * s.ss
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                p = [((x + ox) * N, (y + oy) * N) for x, y in pts]
                if max(q[0] for q in p) >= 0 and min(q[0] for q in p) <= N and max(q[1] for q in p) >= 0 and min(q[1] for q in p) <= N: s.d.polygon(p, fill=i)
    def out(s, seed, grout, tilt=.9, vary=.10):
        N = s.n * s.ss; id = np.asarray(s.im).astype(int); m = (id > 0).astype(float); r = np.random.default_rng(seed); k = len(s.cols); C = np.array([c if isinstance(c, tuple) else rgb(c) for c in s.cols]); C = C * (1 + r.normal(0, vary, (k, 1))) + r.normal(0, vary * .12, (k, 3)); C[0] = rgb(grout)
        y, x = np.mgrid[0:N, 0:N] / N; ang, t = r.uniform(0, 6.28, k), r.uniform(0, tilt, k); rel = (x * np.cos(ang)[id] + y * np.sin(ang)[id]) * t[id] * s.n * .02
        h = blur(m, 2.2 * s.ss) * 2.2 + rel * m; dn = lambda a: a.reshape(s.n, s.ss, s.n, s.ss, *a.shape[2:]).mean((1, 3)); return dn(C[id]), dn(m), dn(h), dn(r.uniform(-1, 1, k)[id])
def star(cx, cy, r, n=8, k=None, rot=0):
    k = k or math.cos(math.pi / n * 2) / math.cos(math.pi / n); return [(cx + math.cos(rot + i * math.pi / n) * (r if i % 2 == 0 else r * k), cy + math.sin(rot + i * math.pi / n) * (r if i % 2 == 0 else r * k)) for i in range(2 * n)]
def shrink(p, d):
    c = np.mean(p, 0); return [tuple(c + (np.array(q) - c) * (1 - d / max(1e-6, np.linalg.norm(np.array(q) - c)))) for q in p]

def ashlar():  # 6 m of travertine blocks, eight courses
    n = 1024; r = np.random.default_rng(4); y, x = np.mgrid[0:n, 0:n] / n; R = 8; row = (y * R).astype(int) % R; u = np.zeros((n, n)); idb = np.zeros((n, n), int); hx = np.zeros((n, n)); 
    for j in range(R):
        cuts = np.sort((np.arange(5) / 5 + (j % 2) * .1 + r.uniform(-.018, .018, 5)) % 1); m = row == j; X = x[m]; i = np.searchsorted(cuts, X); idb[m] = j * 7 + i % 5; lo = np.where(i == 0, cuts[-1] - 1, cuts[(i - 1) % 5]); hi = np.where(i == 5, cuts[0] + 1, cuts[i % 5]); hx[m] = np.minimum(X - lo, hi - X)
    hy = np.minimum((y * R) % 1, 1 - (y * R) % 1) / R; d = np.minimum(hx, hy) * n; joint = np.clip(1 - d / 2.0, 0, 1); bev = np.clip(d / 6, 0, 1)
    tone = r.normal(0, 1, 80)[idb]; warm = r.normal(0, 1, 80)[idb]; veins = noise(n, 1.35, 1, ax=.32); fine = noise(n, .75, 2); pits = np.clip(noise(n, .9, 3, ax=.45) - 1.75, 0, 1.4); stain = noise(n, 1.9, 6, ay=.4)
    c = rgb('#dccbab')[None, None] * (1 + .035 * tone + .045 * veins + .018 * fine + .03 * stain)[..., None]; c = c + warm[..., None] * np.array([.012, .002, -.014]); c = c * (1 - .42 * joint - .30 * np.clip(pits, 0, 1))[..., None]
    save('ashlar', c, .66 + .05 * fine + .2 * joint + .1 * tone * .3, bev * 2.4 - pits * 1.8 + fine * .10 + veins * .12, 1.0)
G, G2, W_, O, B, K_ = '#0b5a3e', '#13755a', '#ddd6c0', '#b7832f', '#123f73', '#14201c'
def zellige():  # 3 m; an eight-fold star pattern: khatam stars, crosses and hexagons
    n = 1024; p = Pieces(n); T = 4; s = 1 / T; e = s * .018; p.add([(0, 0), (1, 0), (1, 1), (0, 1)], W_)
    for j in range(T):
        for i in range(T):
            x, y = i * s, j * s; a = (i + j) % 2; p.add(star(x, y, s * .36, 8, .765), W_); p.add(star(x, y, s * .325, 8, .765), G if a else B); p.add(star(x, y, s * .22, 8, .60), W_); p.add(star(x, y, s * .19, 8, .60), O if a else G2); p.add(star(x, y, s * .085, 8, .75), W_ if a else K_)
            X, Y = x + s / 2, y + s / 2; q = s * .30; p.add([(X - q, Y), (X - q * .42, Y - q * .42), (X, Y - q), (X + q * .42, Y - q * .42), (X + q, Y), (X + q * .42, Y + q * .42), (X, Y + q), (X - q * .42, Y + q * .42)], W_); q = s * .262; p.add([(X - q, Y), (X - q * .42, Y - q * .42), (X, Y - q), (X + q * .42, Y - q * .42), (X + q, Y), (X + q * .42, Y + q * .42), (X, Y + q), (X - q * .42, Y + q * .42)], G2 if a else G); p.add(star(X, Y, s * .12, 4, .5, math.pi / 4), O if a else W_)
            for k in range(4): # small kites between the stars
                ang = k * math.pi / 2; c, z = math.cos(ang), math.sin(ang); m = [(s * .385, 0), (s * .5, -s * .085), (s * .615, 0), (s * .5, s * .085)]
                if k < 2: p.add([(x + c * u - z * v, y + z * u + c * v) for u, v in shrink(m, e)], K_ if a else G2)
                ang += math.pi / 4; c, z = math.cos(ang), math.sin(ang); m = [(s * .345, 0), (s * .40, -s * .05), (s * .455, 0), (s * .40, s * .05)]; p.add([(x + c * u - z * v, y + z * u + c * v) for u, v in m], G if a else O)
    c, m, h, v = p.out(3, '#8f8672', .9, .09); f = noise(n, 1, 5); save('zellige', c * (1 + .03 * f)[..., None], .16 + .06 * v + .6 * (1 - m), h * 1.1 + f * .05, 1)
def bejmat():  # small green glazed bricks, herringbone, behind the net of arches
    n = 512; p = Pieces(n, 3); N = 8; s = 1 / N; e = s * .05
    for j in range(N * 2):
        for i in range(N):
            x, y = (i + j * .5) * s, j * s * .5; p.add([(x + e, y + e), (x + s - e, y + e), (x + s - e, y + s * .5 - e), (x + e, y + s * .5 - e)] if 0 else [((x % 1) + e, y + e), ((x % 1) + s - e, y + e), ((x % 1) + s - e, y + s * .5 - e), ((x % 1) + e, y + s * .5 - e)], [G, G2, '#0e6648', '#1a8263'][(i * 3 + j * 5) % 4])
    c, m, h, v = p.out(8, '#5b6a58', 1.4, .16); f = noise(n, 1, 9); save('bejmat', c * (1 + .05 * f)[..., None], .14 + .07 * v + .6 * (1 - m), h * 1.2 + f * .06, 1)
def rooftile():  # 2.4 m of green half-round tiles, eight rows of ribs, six laps
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; R, L = 8, 6; fx, fy = (x * R) % 1, (y * L) % 1; rib = np.sqrt(np.clip(1 - ((fx - .5) / .33) ** 2, 0, 1)); pan = .28 * (1 - np.sqrt(np.clip(1 - (np.minimum(fx, 1 - fx) / .22) ** 2, 0, 1))); h = np.where(rib > 0, rib, 0) * 15 + pan * 6 + fy * 4.0
    r = np.random.default_rng(2); t = r.normal(0, 1, (L, R * 2))[(y * L).astype(int) % L, ((x * R * 2 + .5).astype(int)) % (R * 2)]; f = noise(n, 1.3, 4); lap = np.clip(1 - fy / .06, 0, 1); c = rgb('#0d6644') * (1 + .14 * t + .08 * f)[..., None] + np.clip(t, 0, 2)[..., None] * np.array([-.004, .014, .012]); c = c * (1 - .55 * lap - .35 * (rib <= 0) * 1.0)[..., None]
    save('rooftile', c, .22 + .05 * t + .12 * np.clip(f, 0, 2), blur(h, .8) + f * .15, .9)
def carved():  # 2 m of cut plaster: star lattice in the front, leaf scrolls behind
    n = 1024; im = Image.new('L', (n * 2, n * 2), 0); d = ImageDraw.Draw(im); T = 4; s = 2 * n / T
    for j in range(-1, T + 1):
        for i in range(-1, T + 1):
            for (cx, cy) in ((i * s, j * s), ((i + .5) * s, (j + .5) * s)):
                for r, w in ((.40, 15), (.30, 11), (.16, 9)): p = star(cx, cy, s * r, 8, .765, math.pi / 8 * (r == .30)); d.line(p + p[:2], fill=255, width=w, joint='curve')
            for k in range(8): a = k * math.pi / 4; d.line([(i * s + math.cos(a) * s * .40, j * s + math.sin(a) * s * .40), (i * s + math.cos(a) * s * .72, j * s + math.sin(a) * s * .72)], fill=255, width=11)
    lat = blur(np.asarray(im).astype(float).reshape(n, 2, n, 2).mean((1, 3)) / 255, 1.2); im2 = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im2); q = n / 16
    for j in range(17):
        for i in range(17):
            for k in range(6): a = k * math.pi / 3 + (i + j) * .5; ox, oy = i * q, (j + .5 * (i % 2)) * q; d.ellipse([ox + math.cos(a) * q * .26 - 8, oy + math.sin(a) * q * .26 - 8, ox + math.cos(a) * q * .26 + 8, oy + math.sin(a) * q * .26 + 8], fill=255)
    leaf = blur(np.asarray(im2).astype(float) / 255, 2.4); h = np.maximum(lat * 12, leaf * 6); f = noise(n, .9, 7); deep = np.clip(1 - h / 5, 0, 1); c = rgb('#e2d3b6') * (1 - .50 * deep + .025 * f)[..., None]; save('carved', c, .78 + .05 * f, h + f * .15, .8)
def bronze():  # 3 m of cast door: interlaced twelve-pointed stars, polished edges
    n = 1024; im = Image.new('L', (n * 2, n * 2), 0); d = ImageDraw.Draw(im); s = n
    for j in range(-1, 3):
        for i in range(-1, 3):
            for (cx, cy) in ((i * s, j * s), ((i + .5) * s, (j + .5) * s)):
                for r, w in ((.42, 26), (.33, 16), (.20, 14), (.08, 30)): p = star(cx, cy, s * r, 12, .72); d.line(p + p[:2], fill=255, width=w, joint='curve')
                for k in range(12): a = k * math.pi / 6; d.line([(cx + math.cos(a) * s * .33, cy + math.sin(a) * s * .33), (cx + math.cos(a) * s * .5, cy + math.sin(a) * s * .5)], fill=255, width=16)
    m = blur(np.asarray(im).astype(float).reshape(n, 2, n, 2).mean((1, 3)) / 255, 1.6); f, g = noise(n, 1.4, 3), noise(n, .8, 12); c = (rgb('#6f4d22') * (1 - m)[..., None] + rgb('#c79a52') * m[..., None]) * (1 + .10 * f + .04 * g)[..., None]; save('bronze', c, .44 - .20 * m + .05 * g, m * 9 + g * .12, .9)
def esplanade():  # 12 m of polished slabs: pale travertine, grey bands, red-brown stars
    n = 1024; p = Pieces(n, 2); N = 12; s = 1 / N; e = .0011; cols = ['#cdbfa5', '#c6b698', '#d3c7af', '#bfb094']; r = np.random.default_rng(5); q = lambda x0, y0, x1, y1, c: p.add([(x0 + e, y0 + e), (x1 - e, y0 + e), (x1 - e, y1 - e), (x0 + e, y1 - e)], c)
    for j in range(N):
        for i in range(N):
            band = i in (0,) or j in (0,); q(i * s, j * s, (i + 1) * s, (j + 1) * s, ('#8d8a84' if (i + j) % 2 else '#9a968e') if band else cols[r.integers(4)])
    c0 = .5 + s / 2; R = s * 4.1
    for k, (rr, col) in enumerate(((1, '#7c4a3a'), (.90, '#d8ccb4'), (.62, '#8d8a84'), (.54, '#cbb994'), (.26, '#7c4a3a'))): p.add(star(c0, c0, R * rr, 8, .765, math.pi / 8 * (k > 1)), col)
    p.add(star(s / 2, s / 2, s * .42, 8, .765), '#7c4a3a'); c, m, h, v = p.out(6, '#7d7566', .25, .05); f, g, t = noise(n, 1.7, 8), noise(n, .8, 9), noise(n, 1.3, 10, ax=.4); wear = np.clip(f * .5 + .5, 0, 1); c = c * (1 + .035 * f + .025 * g + .03 * t)[..., None]; save('esplanade', c, .40 + .22 * wear + .06 * g + .25 * (1 - m), h * .7 + g * .06, .8)
def cells(n, k, seed, jitter=.9):
    """Rounded pebbles or cracks: distance to the nearest and second nearest of k*k scattered points, plus which one."""
    r = np.random.default_rng(seed); px, py, w = r.uniform(.5 - jitter / 2, .5 + jitter / 2, (3, k, k)); y, x = np.mgrid[0:n, 0:n] / n * k; ix, iy = x.astype(int), y.astype(int); d1 = np.full((n, n), 9.); d2 = d1.copy(); id = np.zeros((n, n), int)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = (ix + ox) % k, (iy + oy) % k; d = np.hypot(ix + ox + px[cy, cx] - x, iy + oy + py[cy, cx] - y); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); id = np.where(m, cy * k + cx, id); d1 = np.where(m, d, d1)
    return d1, d2, id
def asphalt():  # 4 m: stones in tar, hairline cracks, old repairs
    n = 1024; r = np.random.default_rng(21); d1, d2, id = cells(n, 190, 3); e1, e2, _ = cells(n, 5, 8); st = np.clip(1 - d1 / .62, 0, 1) ** .6; tone = r.normal(0, 1, 190 * 190)[id]; big, mid, fine = noise(n, 1.8, 1), noise(n, 1.2, 2), noise(n, .3, 5)
    wob = noise(n, 1.5, 9) * .035; crack = np.clip(1 - np.abs(e2 - e1 + wob) / .012, 0, 1) * np.clip(noise(n, 1.7, 12) - .2, 0, 1); bald = np.clip(mid * .6 + .4, 0, 1); c = .235 + .055 * st * bald * (1 + .55 * tone) + .018 * big + .012 * mid + .008 * fine; c = c * (1 - .6 * crack); warm = r.normal(0, 1, 190 * 190)[id] * st
    save('asphalt', c[..., None] * np.array([1.03, 1.0, .965]) + (warm * .008)[..., None] * np.array([1, .1, -1]), .86 - .14 * st * bald + .1 * crack, st * 1.5 * (.5 + bald) - crack * 5 + fine * .12, .8)
def slabs():  # 2.4 m of cement pavers, 30 cm, each with nine studs, the way Moroccan pavements are laid
    n = 1024; r = np.random.default_rng(31); y, x = np.mgrid[0:n, 0:n] / n; N = 8; i, j = (x * N).astype(int) % N, (y * N).astype(int) % N; fx, fy = (x * N) % 1, (y * N) % 1; d = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); joint = np.clip(1 - d / .028, 0, 1); gx, gy = (fx * 4) % 1, (fy * 4) % 1; groove = np.clip(1 - np.minimum(np.minimum(gx, 1 - gx), np.minimum(gy, 1 - gy)) / .10, 0, 1) * (d > .06)
    id = j * N + i; t = r.normal(0, 1, 64)[id]; red = ((i // 1 + j) % 4 == 0); C = np.where(red[..., None], rgb('#9a6a58'), rgb('#aca291')); big, fine, dirt = noise(n, 1.7, 2), noise(n, .7, 4), noise(n, 1.4, 6); tilt = r.normal(0, 1, (64, 2)); gone = np.clip(noise(n, 1.6, 15) - 1.2, 0, 1)
    c = C * (1 + .07 * t + .05 * big + .04 * fine)[..., None] * (1 - .42 * joint - .16 * groove - .10 * np.clip(dirt, 0, 2))[..., None]; c = c * (1 - gone[..., None] * .5) + rgb('#6f665a') * gone[..., None] * .5
    save('slabs', c, .80 + .04 * fine + .1 * joint, (1 - joint) * 3.2 - groove * 1.1 * (1 - gone) + (tilt[id, 0] * (fx - .5) + tilt[id, 1] * (fy - .5)) * 1.6 * (1 - joint) + fine * .3 - gone * 2, .8)
def setts():  # 2.4 m of worn granite, 12 cm, staggered
    n = 1024; r = np.random.default_rng(41); wx, wy = noise(n, 1.8, 1) * .0016, noise(n, 1.8, 2) * .0016; y, x = np.mgrid[0:n, 0:n] / n; x, y = x + wx, y + wy; R, Q = 20, 14; row = np.floor(y * R).astype(int) % R; off = (row % 2) * .5 + r.uniform(-.12, .12, R)[row]; u = (x * Q + off) % Q; i = u.astype(int) % Q; fx, fy = u % 1, (y * R) % 1; id = row * Q + i; k = r.uniform(.04, .1, R * Q)[id]; dx, dy = np.minimum(fx, 1 - fx) / Q, np.minimum(fy, 1 - fy) / R; d = np.minimum(dx, dy) * n; q = np.hypot(np.clip(9 - dx * n, 0, 9), np.clip(9 - dy * n, 0, 9)) / 9
    top = np.clip(1.15 - q, 0, 1) ** .5; t = r.normal(0, 1, R * Q)[id]; w = r.normal(0, 1, R * Q)[id]; fine, big = noise(n, .7, 5), noise(n, 1.7, 6); base = rgb('#8a8379') * (1 + .13 * t + .07 * fine + .05 * big)[..., None] + (w * .018)[..., None] * np.array([1, .2, -.9]); gap = np.clip((.62 - top) / .62, 0, 1)
    save('setts', base * (1 - gap)[..., None] + rgb('#4d453b') * (1 + .15 * fine)[..., None] * gap[..., None], .70 - .12 * top + .05 * fine + .2 * gap, top * 9 + fine * .5 + t * .8 * top, .62)
def plaster():  # 4 m of painted render: trowel marks, hairlines, patches that let go
    n = 1024; big, mid, fine, tro = noise(n, 1.9, 1), noise(n, 1.3, 2), noise(n, .6, 3), noise(n, 1.2, 4, ax=.35); e1, e2, _ = cells(n, 4, 6); hair = np.clip(1 - np.abs(e2 - e1 + mid * .03) / .010, 0, 1) * np.clip(noise(n, 1.7, 13) - .5, 0, 1); m = noise(n, 1.55, 17); off = np.clip((m - 99) * 5, 0, 1)
    c = .90 * (1 + .022 * big + .022 * mid + .012 * fine) * (1 - .45 * hair); c = c[..., None] * np.array([1, .995, .985]); c = c * (1 - off[..., None]) + rgb('#a8957c') * (1 + .06 * fine)[..., None] * off[..., None]; save('plaster', c, .84 + .04 * mid, tro * .9 + fine * .35 - off * 4 - hair * 3, .8)
def grass():  # 2 m, blade by blade
    n = 1024; r = np.random.default_rng(51); im = Image.new('RGB', (n, n), (70, 62, 38)); z = Image.new('L', (n, n), 0); d, dz = ImageDraw.Draw(im), ImageDraw.Draw(z); K = 26000; dry = noise(n, 1.6, 5)
    for k in range(K):
        x, y = r.uniform(0, n, 2); a = r.uniform(0, 6.28); l = r.uniform(12, 34); t = k / K; dr = dry[int(y), int(x)] * .5 + r.normal(0, .5); g = np.array([62, 92, 34]) * (.45 + .75 * t) * (1 + r.normal(0, .12)); g = g + np.clip(dr, 0, 1.6) * np.array([52, 26, 14]) * t
        for ox in (0, -n, n):
            for oy in (0, -n, n):
                X, Y = x + ox, y + oy
                if -40 < X < n + 40 and -40 < Y < n + 40: e = (X + math.cos(a) * l, Y + math.sin(a) * l); d.line([(X, Y), e], fill=tuple(int(v) for v in np.clip(g, 0, 255)), width=2); dz.line([(X, Y), e], fill=int(60 + 190 * t), width=2)
    save('grass', np.asarray(im) / 255., np.full((n, n), .82), blur(np.asarray(z) / 255., .7) * 5, .8, 78)
def cement():  # 6 m of poured pavement: bays, trowelled repairs, stains, hairlines
    n = 1024; r = np.random.default_rng(83); y, x = np.mgrid[0:n, 0:n] / n; N = 4; id = (y * N).astype(int) % N * N + (x * N).astype(int) % N; fx, fy = (x * N) % 1, (y * N) % 1; d = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); joint = np.clip(1 - d / .010, 0, 1); big, mid, fine, dirt = noise(n, 1.8, 1), noise(n, 1.2, 2), noise(n, .4, 3), noise(n, 1.5, 4); e1, e2, _ = cells(n, 5, 9); crack = np.clip(1 - np.abs(e2 - e1 + mid * .03) / .010, 0, 1) * np.clip(noise(n, 1.7, 14) - .1, 0, 1); t = r.normal(0, 1, N * N)[id]; patch = np.clip((noise(n, 1.9, 21) - 1.1) * 9, 0, 1); gum = np.clip(1 - cells(n, 34, 17)[0] / .10, 0, 1) * .6
    c = rgb('#a39a8b') * (1 + .06 * t + .05 * big + .04 * mid + .035 * fine)[..., None]; c = c * (1 - patch[..., None] * .5) + rgb('#7f7b74') * (1 + .06 * fine)[..., None] * patch[..., None] * .5; c = c * (1 - .5 * joint - .5 * crack - .14 * np.clip(dirt, 0, 2) - .3 * gum)[..., None]
    save('cement', c, .84 + .04 * fine - .06 * patch, -joint * 4 - crack * 4 + patch * 1.2 + fine * .4 + mid * .4, .8)
def sand():  # 4 m of trodden earth with stones
    n = 1024; d1, d2, id = cells(n, 46, 5, .95); r = np.random.default_rng(61); has = r.uniform(0, 1, 46 * 46)[id] > .72; sz = r.uniform(.18, .42, 46 * 46)[id]; st = np.where(has, np.clip(1 - (d1 / sz) ** 2, 0, 1), 0) ** .5; t = r.normal(0, 1, 46 * 46)[id]; big, mid, fine = noise(n, 1.8, 7), noise(n, 1.2, 8), noise(n, .5, 9); c = rgb('#a38b69') * (1 + .07 * big + .07 * mid + .05 * fine)[..., None]; s2 = (st > 0)[..., None]; c = np.where(s2, rgb('#a59a88') * (1 + .16 * t + .05 * fine)[..., None], c); save('sand', c, .9 + .03 * mid, st * 5 + mid * 1.2 + fine * .7, .7)

def shops():
    """What one sees at the back of eight kinds of shop, 4 x 2 pictures of 512 px. Drawn, lit from above."""
    r = np.random.default_rng(71); Z = 1024; A = np.zeros((Z * 2, Z * 4, 3)); warm = lambda *c: [rgb(q) for q in c]
    def shade(b, x, y, w, h, c, kind='box', gloss=.0):
        x, y, w, h = int(x), int(y), max(2, int(w)), max(2, int(h)); x0, y0, x1, y1 = max(0, x), max(0, y), min(Z, x + w), min(Z, y + h)
        if x1 <= x0 or y1 <= y0: return
        v, u = np.mgrid[y0:y1, x0:x1]; u = (u - x + .5) / w; v = (v - y + .5) / h; c = np.asarray(c, float)
        if kind == 'round': l = .42 + .72 * np.sqrt(np.clip(1 - (2 * u - .85) ** 2, 0, 1)) + gloss * np.exp(-((u - .33) / .06) ** 2); m = np.ones_like(u, bool)
        elif kind == 'ball': q = (2 * u - 1) ** 2 + (2 * v - 1) ** 2; m = q < 1; l = .45 + .7 * np.sqrt(np.clip(1 - ((2 * u - .8) ** 2 + (2 * v - .7) ** 2) * .8, 0, 1))
        elif kind == 'bottle': wd = np.where(v < .3, .34 + .1 * (v > .24), 1.0) ; m = np.abs(2 * u - 1) < wd; l = .4 + .7 * np.sqrt(np.clip(1 - ((2 * u - .85) / np.maximum(wd, .1)) ** 2, 0, 1)) + gloss * np.exp(-((u - .33) / .05) ** 2)
        elif kind == 'shirt': m = (np.abs(2 * u - 1) < np.where(v < .22, .55 + 2 * v, .78 + .1 * v)) & ~((np.abs(2 * u - 1) < .22) & (v < .06)); l = .72 + .22 * np.sin(u * 17 + v * 3) * (.3 + v) + .15 * (1 - v)
        else: l = 1.02 - .22 * v - .18 * (u > .93) - .1 * (u < .04); m = np.ones_like(u, bool)
        P = b[y0:y1, x0:x1]; P[m] = (c * l[..., None])[m] if c.ndim == 1 else P[m]
        if kind in ('box', 'round', 'bottle') and h > 26 and w > 12 and gloss >= 0: # a label
            q = (v > .48) & (v < .82) & (np.abs(u - .5) < .4) & m; lab = np.where(np.sin(v * 60) > .2, .9, .35) if h > 60 else np.full_like(v, .85); P[q] = P[q] * .35 + (np.array([.93, .9, .82]) * (lab * l)[..., None])[q] * .65
    def room(wall): v = np.mgrid[0:Z, 0:Z][0] / Z; return np.asarray(wall)[None, None] * (1.05 - .35 * v)[..., None] * np.ones((Z, Z, 1))
    def shelf(b, y, col, th=14): b[int(y):int(y) + th] = np.asarray(col) * 1.1; q = b[int(y) + th:int(y) + th + 26]; q *= np.linspace(.45, 1, 26)[:len(q), None, None]
    P = [rgb(c) for c in ('#b3261e', '#d8a126', '#1f5f9c', '#2f7a45', '#e6dfd0', '#c65a1e', '#5a2d6e', '#8a1c3a', '#e8c65a', '#3c8a94')]
    def rows(b, n, f, col, y0=60, y1=1000):
        H = (y1 - y0) / n
        for j in range(n): f(b, j, y0 + j * H + 40, H - 54); shelf(b, y0 + (j + 1) * H - 14, col)
    def grocer(b, j, y, h):
        x = 8
        while x < Z: k = r.integers(4); c = P[r.integers(len(P))] * r.uniform(.6, 1); w = r.uniform(34, 62); q = r.integers(2, 6); hh = h * r.uniform(.55, .95); [shade(b, x + i * w, y + h - hh, w - 3, hh, c, ['box', 'round', 'bottle', 'round'][k], .35) for i in range(q)]; x += q * w + 4
    def bread(b, j, y, h):
        x = 10
        while x < Z:
            k = r.integers(3); q = r.integers(3, 7); c = rgb(('#b9772e', '#c98d42', '#a8662a')[k])
            for i in range(q): w = 88 if k < 2 else 40; shade(b, x + i * w * .62, y + h - (h * .5 if k < 2 else h * .9) - (i % 2) * h * .16, w, h * .5 if k < 2 else h * .92, c * r.uniform(.8, 1.12), 'ball' if k < 2 else 'round')
            x += q * w * .62 + 40
    def pharm(b, j, y, h):
        x = 6
        while x < Z: w = r.uniform(26, 60); hh = h * r.uniform(.4, .95); c = rgb('#eceae4') * r.uniform(.85, 1.02); q = r.integers(2, 5); [(shade(b, x + i * w, y + h - hh, w - 2, hh, c, 'box', -1), shade(b, x + i * w, y + h - hh * .5, w - 2, hh * .22, a_ := P[(j * 7 + int(x) // 90) % 10], 'box', -1)) for i in range(q)]; x += q * w + 5
    def cloth(b, j, y, h):
        x = 10
        while x < Z: w = r.uniform(74, 120); shade(b, x, y - 6, w, h * r.uniform(.85, 1.02), [rgb(c) for c in ('#26344f', '#e4ddce', '#7a2630', '#4c5a3c', '#1d1d20', '#a87f4e', '#8b93a0', '#d9b9a5')][r.integers(8)] * r.uniform(.8, 1.1), 'shirt'); x += w * r.uniform(.45, .8)
    def phone(b, j, y, h):
        for i in range(11): c = P[r.integers(10)] * .8 if r.uniform() < .55 else rgb('#18191c'); shade(b, 14 + i * 92, y, 74, h * .96, rgb('#f0eee8'), 'box', -1); shade(b, 28 + i * 92, y + h * .16, 46, h * .68, c, 'box', -1)
    def tools(b, j, y, h):
        x = 8
        while x < Z: k = r.integers(3); c = P[r.integers(10)] * r.uniform(.6, 1.0); w = r.uniform(60, 110) if k == 0 else r.uniform(24, 50); hh = h * r.uniform(.6, 1); shade(b, x, y + h - hh, w, hh, c, ['round', 'round', 'box'][k], .2 if k < 2 else -1); x += w + 6
    def books(b, j, y, h):
        x = 4
        while x < Z: w = r.uniform(11, 34); hh = h * r.uniform(.7, .98); c = P[r.integers(10)] * r.uniform(.4, .95); shade(b, x, y + h - hh, w, hh, c, 'round', -1); shade(b, x + 2, y + h - hh * .8, w - 4, hh * .08, rgb('#e0cf9a'), 'box', -1); x += w + 1
    wood, white, steel = rgb('#7a5534'), rgb('#d9d6cd'), rgb('#8d9296'); kinds = [(grocer, 6, wood, '#5c4a36'), (bread, 5, wood, '#8a6a44'), (pharm, 8, white, '#cfd6d2'), (cloth, 3, steel, '#cbbfae'), (None, 0, wood, '#6b4a30'), (phone, 6, white, '#dfe4ea'), (tools, 6, steel, '#6a665e'), (books, 7, wood, '#4a3626')]
    for k, (f, n, c, w) in enumerate(kinds):
        b = room(rgb(w))
        if f: rows(b, n, f, c)
        else: # a café: panelling, a mirror, bottles, the machine, the counter
            b[560:] = room(rgb('#4a2f1c'))[560:]; [b.__setitem__((slice(560, 1024), slice(x, x + 5)), rgb('#2c1a0f')) for x in range(0, Z, 128)]; shade(b, 90, 110, 380, 300, rgb('#9fb2b8'), 'box', -1); shade(b, 74, 94, 412, 18, rgb('#b48a3c'), 'box', -1); shade(b, 74, 408, 412, 18, rgb('#b48a3c'), 'box', -1); [shade(b, 560 + i * 38, 170, 32, 130, P[(i * 3) % 10] * .7, 'bottle', .4) for i in range(11)]; shelf(b, 300, wood); [shade(b, 560 + i * 38, 340, 32, 120, P[(i * 7 + 2) % 10] * .7, 'bottle', .4) for i in range(11)]; shelf(b, 460, wood); shade(b, 0, 660, Z, 30, rgb('#d8cdb8'), 'box', -1); shade(b, 620, 540, 260, 120, rgb('#b9bec2'), 'round', .5); [shade(b, 660 + i * 90, 600, 36, 60, rgb('#2a2a2c'), 'box', -1) for i in range(2)]; [shade(b, 120 + i * 60, 625, 40, 35, rgb('#efeae0'), 'round', .3) for i in range(6)]
        A[(k // 4) * Z:(k // 4 + 1) * Z, (k % 4) * Z:(k % 4 + 1) * Z] = b
    Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).resize((2048, 1024), Image.LANCZOS).save(OUT + 'shops.webp', quality=80, method=5); print('shops')

def leaves():
    """Ficus sprays (left), a palm frond (right), with the colour bled into the clear parts so the edges stay green."""
    r = np.random.default_rng(81); n = 1024; im = Image.new('RGBA', (n * 2, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def leaf(x, y, a, l, w, c):
        L, R = [], []; ca, sa = math.cos(a), math.sin(a)
        for i in range(9): t = i / 8; h = w * math.sin(math.pi * t ** .85) * (1 - .25 * t); L.append((x + ca * l * t - sa * h, y + sa * l * t + ca * h)); R.append((x + ca * l * t + sa * h, y + sa * l * t - ca * h))
        mid = [(x + ca * l * i / 8, y + sa * l * i / 8) for i in range(9)]; f = lambda k: tuple(int(min(255, max(0, v * k))) for v in c) + (255,); d.polygon(L + mid[::-1], fill=f(1.12)); d.polygon(R + mid[::-1], fill=f(.86)); d.line(mid, fill=f(1.45), width=2)
    for k in range(9): # twigs from the middle, then leaves, dark ones first
        a = k * .7 + r.uniform(-.2, .2); d.line([(512, 512), (512 + math.cos(a) * 400, 512 + math.sin(a) * 400)], fill=(74, 62, 44, 255), width=6)
    for k in range(620): t = k / 620; q = r.uniform(0, 6.28); R = 440 * math.sqrt(r.uniform(0, 1)); x, y = 512 + math.cos(q) * R * .92, 512 + math.sin(q) * R * .92; g = (.42 + .62 * t) * r.uniform(.85, 1.15); yl = max(0, r.normal(-.4, .6)); leaf(x, y, q + r.uniform(-1.1, 1.1), r.uniform(56, 92), r.uniform(13, 20), (np.array([66, 96, 40]) + yl * np.array([40, 26, 4])) * g)
    for s in (-1, 1): # frond: rib along x from 1040 to 2030, leaflets to both sides
        for i in range(74): t = i / 73; x = 1044 + 970 * t; l = 440 * math.sin(math.pi * (.10 + .86 * t) ** .8) * r.uniform(.9, 1.05) + 24; leaf(x, 512, s * (1.15 - .75 * t) + r.uniform(-.05, .05), l, 9.5, np.array([84, 108, 52]) * r.uniform(.72, 1.18))
    d.line([(1030, 512), (2030, 512)], fill=(150, 140, 84, 255), width=11); a = np.asarray(im).astype(float) / 255; m = a[..., 3]; c = a[..., :3] * m[..., None]; f1, f2 = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n * 2)[None]; g = np.exp(-2 * (math.pi * 14) ** 2 * (f1 ** 2 + f2 ** 2)); B = lambda q: np.fft.ifft2(np.fft.fft2(q) * g).real; w = np.maximum(B(m), 1e-4); bg = np.clip(np.dstack([B(c[..., i]) / w for i in range(3)]), 0, 1); w = np.clip(w * 40, 0, 1)[..., None]; bg = bg * w + np.array([.2, .28, .12]) * (1 - w); out = np.dstack([c + bg * (1 - m)[..., None], m])
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA').save(OUT + 'leaves.webp', quality=82, method=5, exact=True); print('leaves')
def bark():  # 1.6 m round, 1.6 m up: left as cut palm boots is another picture
    n = 512; a, b = noise(n, 1.4, 1, ax=3.2), noise(n, .9, 2, ax=2.2); h = np.abs(a) * 5 + b * .8; save('bark', rgb('#8b8172') * (.72 + .12 * np.clip(np.abs(a), 0, 2) + .05 * b)[..., None], .88 + 0 * a, h, .8)
def palmbark():  # diamond scars left by the cut leaves
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; N = 6; u, v = x * N, y * N; d = np.abs(((u + v) % 1) - .5) , np.abs(((u - v) % 1) - .5); e = np.clip((.5 - np.maximum(*d)) / .12, 0, 1); id = (np.floor(u + v).astype(int) % N) * N + np.floor(u - v).astype(int) % N; r = np.random.default_rng(3); t = r.normal(0, 1, N * N)[id]; lip = ((v - u) % 1 + (v + u) % 1) / 2; f = noise(n, .9, 4, ax=2.2); save('palmbark', rgb('#80694c') * ((.45 + .62 * e) * (1 + .12 * t + .09 * f))[..., None], .9 + 0 * f, e * 9 + lip * 6 + f * .9, .7)
if __name__ == '__main__':
    for k in sys.argv[2:] or ['ashlar', 'zellige', 'bejmat', 'rooftile', 'carved', 'bronze', 'esplanade', 'asphalt', 'slabs', 'setts', 'plaster', 'grass', 'sand', 'cement', 'shops', 'leaves', 'bark', 'palmbark']: globals()[k]()
