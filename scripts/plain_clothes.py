"""Makes the shirts in the people textures plain grey, so that every passer-by can wear a colour of their own (see src/people.js).
python3 scripts/plain_clothes.py <folder with the original .webp files> <output folder>"""
import sys
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]
for name in 'karim youssef driss nadia salma'.split():
    im = np.asarray(Image.open(f'{src}/{name}.webp').convert('RGB')).astype(float); cell = im[:512, 512:].copy(); mx, mn = cell.max(2), cell.min(2); sat = (mx - mn) / np.maximum(mx, 1); lum = cell @ [.3, .5, .2]
    y, x = np.mgrid[:512, :512]; blue = cell[..., 2] > cell[..., 0] + 12
    if name == 'driss': shirt = ~blue & (mx > 12); lum = 120 + (lum - lum[shirt].mean()) * 1.1
    elif name == 'youssef': shirt = (y < 214) & (sat < .2)
    else: shirt = (blue & (sat > .62)) | (cell[..., 0] > cell[..., 2] + 40) | ((y < 206) if name == 'karim' else (y < 212) | (x > 370))
    if name != 'youssef': m = lum[shirt].mean() if name != 'driss' else 120; g = np.clip(205 * (lum / m) ** (.6 if name != 'driss' else 1.2), 90, 250)
    else: g = np.clip(lum * .92, 0, 250)
    cell[shirt] = g[shirt][:, None]; im[:512, 512:] = cell; Image.fromarray(im.astype('uint8')).save(f'{out}/{name}.webp', quality=84, method=6)
    print(name, round(shirt.mean(), 2))
