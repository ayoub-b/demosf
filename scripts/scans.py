"""Turn scanned surfaces into the pictures the game uses, in place of the drawn ones of the same name.

usage: python scripts/scans.py <folder with scans> <assets folder>
The scans are from Poly Haven (polyhaven.com, public domain, CC0): <name>_diff.jpg, <name>_nor_gl.jpg and <name>_arm.jpg, 2048 pixels.
Each surface becomes tex/<name>_c.webp (colour, roughness in alpha) and tex/<name>_n.webp (normals), with 256 pixel versions in small/.
"""
import sys, numpy as np
from PIL import Image
SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
R = np.random.default_rng(5)
def load(name, n):
    f = lambda k: np.asarray(Image.open(f'{SRC}{name}_{k}.jpg').convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    return f('diff'), f('nor_gl') * 2 - 1, f('arm')
def blur(a, s):
    n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (np.pi * s) ** 2 * (f[None, :] ** 2 + f[:, None] ** 2))[..., None]; return np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * g, axes=(0, 1)).real
def even(c, k):
    """Take away k of the slow change of tone, which would give the repeat away."""
    lum = c.mean(2, keepdims=True); b = blur(lum, c.shape[0] / 12); return c * (1 - k + k * b.mean() / np.maximum(b, .02))
def tone(c, mean, sat=1., contrast=1.):
    l = c.mean(2, keepdims=True); c = l + (c - l) * sat; m = c.mean((0, 1)); c = m + (c - m) * contrast; return np.clip(c * np.array(mean) / m, 0, 1)
def save(name, c, n, rough, q=80):
    size = c.shape[0]; l = np.linalg.norm(n, axis=2, keepdims=True); n = n / np.maximum(l, .01)
    a = Image.fromarray((np.dstack([np.clip(c, 0, 1), np.clip(rough, .02, 1)]) * 255 + .5).astype(np.uint8), 'RGBA'); b = Image.fromarray(((n * .5 + .5) * 255 + .5).clip(0, 255).astype(np.uint8), 'RGB')
    for im, k in ((a, 'c'), (b, 'n')):
        if name == 'peel' and k == 'n': continue
        im.save(f'{OUT}tex/{name}_{k}.webp', quality=q, alpha_quality=60, method=5); im.resize((256, 256), Image.LANCZOS).save(f'{OUT}small/{name}_{k}.webp', quality=80, method=5)
    print(name, size, c.mean((0, 1)).round(3))
def tiles(maps, cells, count, size):
    """A bigger floor from the tiles of a small one, each picked at random and perhaps turned half round."""
    w = size // count; c, n, a = maps; k = c.shape[0] // cells; o = [np.zeros((size, size, 3), np.float32) for _ in range(3)]; pick = np.zeros((count, count), int)
    for i in range(count):
        for j in range(count):
            p = R.integers(cells * cells); pick[i, j] = p; y, x, half = p // cells * k, p % cells * k, R.random() < .5
            for q, (m, t) in enumerate(zip((c, n, a), o)):
                s = m[y:y + k, x:x + k]; s = s[::-1, ::-1] if half else s
                if q == 1 and half: s = s * [-1, -1, 1]
                s = np.asarray(Image.fromarray(((s * .5 + .5) * 65535 / 257).clip(0, 255).astype(np.uint8)).resize((w, w), Image.LANCZOS)).astype(np.float32) / 255 * 2 - 1; t[i * w:(i + 1) * w, j * w:(j + 1) * w] = s
    return o
g = lambda c, k: c ** k
c, n, a = load('white_plaster_02', 1024); save('plaster', tone(even(c, .85), (.895, .888, .876), .7, 1.), n * [1.5, 1.5, 1], a[..., 1])
c, n, a = load('white_rough_plaster', 1024); l = c.mean(2); warm = c[..., 0] - c[..., 2]; bare = np.clip((.70 - l) * 5 + (warm - .12) * 4, 0, 1); save('peel', c, n, bare) # alpha: where the paint is gone
c, n, a = load('asphalt_04', 1024); save('asphalt', tone(even(c, .55), (.226, .226, .230), .5, 1.5), n * [1.4, 1.4, 1], a[..., 1])
c, n, a = tiles(load('large_floor_tiles_02', 2046), 3, 6, 1020); save('cement', tone(c, (.625, .600, .560), .45, .85), n, a[..., 1])
c, n, a = tiles(load('square_concrete_pavers', 2046), 6, 8, 1024); l = c.mean(2, keepdims=True); l = l / l.mean(); red, pale = np.array((.60, .335, .275)), np.array((.665, .640, .590)); m = np.zeros((8, 8, 1))
for i in range(8): m[i, (8 - i) % 8] = m[i, (4 - i) % 8] = 1 # two red lines aslant, as on the avenues
m = np.kron(m, np.ones((128, 128, 1))); tint = 1 + np.kron(R.normal(0, .05, (8, 8, 1)), np.ones((128, 128, 1))); save('slabs', np.clip(l ** 1.15 * tint * (red * m + pale * (1 - m)), 0, 1), n * [1.3, 1.3, 1], a[..., 1])
c, n, a = load('concrete_pavers_02', 1024); save('setts', tone(even(c, .5), (.555, .520, .475), .8, 1.25), n * [1.2, 1.2, 1], a[..., 1])
c, n, a = load('coast_sand_01', 1024); save('sand', tone(even(c, .6), (.560, .485, .370), .9, 1.15), n * [1.2, 1.2, 1], a[..., 1])
c, n, a = load('leafy_grass', 1024); l = c.mean(2, keepdims=True); c = c * [.80, 1.16, .72]; c[..., 0] = np.minimum(c[..., 0], c[..., 1] * .93); save('grass', tone(even(c, .7), (.235, .300, .112), 1., 1.25), n, a[..., 1])
# the drawn star pavement of the squares, given the grain and wear of real stone (run build_textures.py esplanade first)
d = np.asarray(Image.open(f'{OUT}tex/esplanade_c.webp').convert('RGBA').resize((2048, 2048), Image.LANCZOS)).astype(np.float32) / 255; dn = np.asarray(Image.open(f'{OUT}tex/esplanade_n.webp').convert('RGB').resize((2048, 2048), Image.LANCZOS)).astype(np.float32) / 127.5 - 1
if Image.open(f'{OUT}tex/esplanade_c.webp').size[0] < 2048:
    c, n, a = load('white_stucco_02', 1024); c, n = np.tile(c, (2, 2, 1)), np.tile(n, (2, 2, 1)); l = c.mean(2, keepdims=True); l = l / l.mean(); s, _, _ = load('large_floor_tiles_02', 2048); w = blur(s.mean(2, keepdims=True), 6); w = w / w.mean()
    save('esplanade', d[..., :3] * l ** 1.6 * w ** .5, dn + n * [.7, .7, 0], d[..., 3], 45)
c, n, a = load('bark_willow_02', 512); save('bark', tone(even(c, .6), (.44, .40, .345), .6, 1.1), n * [1.3, 1.3, 1], a[..., 1])
# leaf cards: four sprays grown from eight photographed leaves (model island_tree_01), on the left half of leaves.webp; the drawn palm frond stays on the right
def sprays(src):
    from PIL import ImageDraw, ImageFilter
    r = np.random.default_rng(7); sheet = Image.open(src).convert('RGB').resize((1024, 1024), Image.LANCZOS); m = np.asarray(sheet).astype(np.float32).max(2); lab = (np.clip((m - 16) / 14, 0, 1) * 255).astype(np.uint8); leaves = []
    for x0, x1 in ((0, 163), (163, 355), (355, 505), (505, 685), (685, 860)):
        leaves.append((x0, 0, x1, 415))
    for x0, x1 in ((0, 200), (205, 380), (420, 590)): leaves.append((x0, 585, x1, 1020))
    cut = []
    for b in leaves:
        im = sheet.crop(b).convert('RGBA'); im.putalpha(Image.fromarray(lab).crop(b)); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 128)).getbbox()); a = np.asarray(im).astype(np.float32); c = a[..., :3] / 255; g = c.mean(2, keepdims=True); c = np.clip((c * .55 + g * np.array([.80, 1.16, .50]) * .45) * 1.25, 0, 1); cut.append(Image.fromarray(np.dstack([c * 255, a[..., 3:]]).astype(np.uint8), 'RGBA'))
    N = 1024; out = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    for q in range(4):
        im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); twigs = []; n = 15 + q % 2
        for k in range(n):
            a = k / n * 2 * np.pi + r.uniform(-.25, .25); L = (r.uniform(.40, .72) if k % 2 else r.uniform(.74, .99)) * N * .44; bend = r.uniform(-.7, .7); p = [(N / 2, N / 2)]; 
            for i in range(14): d = a + bend * i / 14; p.append((p[-1][0] + np.cos(d) * L / 14, p[-1][1] + np.sin(d) * L / 14))
            twigs.append(p)
        for layer in range(4):
            tone = (.34, .58, .85, 1.12)[layer]; lay = Image.new('RGBA', (N, N), (0, 0, 0, 0)); D = ImageDraw.Draw(lay)
            for p in twigs:
                if layer in (1, 2): D.line(p, fill=tuple(int(v * tone) for v in (104, 86, 62)) + (255,), width=5 - layer)
                for i in range(1, 15):
                    if r.random() > (.95, .85, .62, .42)[layer]: continue
                    x, y = p[min(i, 14)]; d = np.arctan2(p[min(i, 14)][1] - p[i - 1][1], p[min(i, 14)][0] - p[i - 1][0]) + r.choice([-1, 1]) * r.uniform(.3, 1.35); lf = cut[r.integers(8)]; h = r.uniform(74, 118) * (1 - .25 * i / 14); w = h * lf.width / lf.height * r.uniform(.45, 1.1)
                    t = lf.resize((max(4, int(w)), int(h)), Image.LANCZOS); g = tone * r.uniform(.78, 1.18); c = np.asarray(t).astype(np.float32); c[..., :3] = np.clip(c[..., :3] * g * np.array([1, 1, 1]) * (1 + (.16 if r.random() < .5 else -.06) * np.linspace(-1, 1, c.shape[1])[None, :, None]), 0, 255); t = Image.fromarray(c.astype(np.uint8), 'RGBA')
                    box = Image.new('RGBA', (t.width, t.height * 2), (0, 0, 0, 0)); box.paste(t, (0, 0)); box = box.rotate(-np.degrees(d) - 90, expand=True, resample=Image.BICUBIC); lay.alpha_composite(box, (int(np.clip(x - box.width / 2, 0, N - box.width)), int(np.clip(y - box.height / 2, 0, N - box.height))))
            if layer: # each layer darkens the one under it
                sh = lay.getchannel('A').filter(ImageFilter.GaussianBlur(7)); b = np.asarray(im).astype(np.float32); b[..., :3] *= 1 - .5 * np.asarray(sh, np.float32)[..., None] / 255; im = Image.fromarray(b.astype(np.uint8), 'RGBA')
            im.alpha_composite(lay)
        out.paste(im, (q % 2 * N, q // 2 * N))
    # colour bleeds into the clear parts, so that small pictures keep their green
    a = np.asarray(out).astype(np.float32); al = a[..., 3:] / 255; c = a[..., :3]; b, w = c * al, al
    soft = lambda v, k: np.asarray(Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(k))).astype(np.float32)
    for k in (4, 16, 64): B = np.dstack([soft(b[..., i], k) for i in range(3)]); W = soft(w[..., 0] * 255, k)[..., None] / 255; c = np.where(al > .5, c, np.where(W > .01, B / np.maximum(W, .01), c)); b, w = np.where(w > .5, b, B), np.maximum(w, W)
    left = Image.fromarray(np.dstack([np.clip(c, 0, 255), a[..., 3]]).astype(np.uint8), 'RGBA')
    for d, s in ((OUT + 'tex/', 1024), (OUT + 'small/', 256)):
        old = Image.open(d + 'leaves.webp').convert('RGBA'); s = old.height; o = old.copy(); o.paste(left.resize((s, s), Image.LANCZOS), (0, 0)); o.save(d + 'leaves.webp', quality=80, method=5, exact=True)
    print('sprays', round(float(al.mean()), 2))
if len(sys.argv) > 3: sprays(sys.argv[3])
