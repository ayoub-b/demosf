"""Cloth pictures without seams: whatever lies between the cut pieces takes the colour of the nearest piece, and piping is dyed away. usage: python dye.py <person.json> <picture.webp>..."""
import sys, json, base64, numpy as np
from PIL import Image, ImageDraw, ImageFilter
def grow(a, ok):
    a = a.copy(); ok = ok.copy(); w = a * ok[..., None]; n = ok.astype(float); lv = [(w, n)]
    while min(w.shape[:2]) > 2: w = w[::2, ::2] + w[1::2, ::2] + w[::2, 1::2] + w[1::2, 1::2]; n = n[::2, ::2] + n[1::2, ::2] + n[::2, 1::2] + n[1::2, 1::2]; lv.append((w, n))
    out = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
    for w, n in lv[-2::-1]: up = out.repeat(2, 0).repeat(2, 1); f = np.clip(n, 0, 1)[..., None]; out = np.where(n[..., None] > 0, w / np.maximum(n, 1e-6)[..., None], up)
    return np.where(ok[..., None], a, out)
b = base64.b64decode(json.load(open(sys.argv[1]))['base64']); m = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + m]); T = dict(Int16Array='<i2', Uint16Array='<u2')
get = lambda k: np.frombuffer(b, T[H['arrays'][k][1]], H['arrays'][k][2], 4 + m + H['arrays'][k][0]); tint = get('pos').reshape(-1, 4)[:, 3]; UV = get('uv').reshape(-1, 2) / 65535.; F = get('idx')[:H['lods'][0]].reshape(-1, 3); F = F[tint[F[:, 0]] > 0]
for p in sys.argv[2:]:
    im = Image.open(p).convert('RGB'); a = np.asarray(im).astype(float); n = a.shape[0]; h = n // 2; mask = Image.new('L', (n, n)); d = ImageDraw.Draw(mask)
    for f in F: d.polygon([tuple(UV[i] * n) for i in f], fill=255)
    q = a[:h, h:]; Y = np.arange(h)[:, None] / h * np.ones(h); ok = np.asarray(mask.filter(ImageFilter.MinFilter(7 if n > 1500 else 5)))[:h, h:] > 0; top = Y < .395; orange = top & (q[..., 0] > q[..., 2] + 8)
    ok &= np.asarray(Image.fromarray((orange * 255).astype('u1')).filter(ImageFilter.MaxFilter(7))) == 0; r = np.where(top[..., None], grow(q, ok & top), grow(q, ok & ~top)); a[:h, h:] = r; Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(p, quality=88, method=6); print(p)
