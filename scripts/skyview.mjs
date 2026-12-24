// How much sky each spot of the city sees, for light in narrow streets and arcades. node scripts/skyview.mjs <file.pgm>, then turn it into assets/sky.webp (grey, quality 82).
// Left half: share of the sky seen from the street. Right half: height of what hides it, in half metres.
import { readFileSync, writeFileSync } from 'node:fs'; import { City } from '../src/city.js';
const city = new City(JSON.parse(readFileSync(new URL('../data/city.json', import.meta.url)))), [x0, z0, x1, z1] = city.bounds, C = 4, W = Math.ceil((x1 - x0) / C), H = Math.ceil((z1 - z0) / C), out = new Uint8Array(W * 2 * H), D = 16, steps = [3, 5, 8, 12, 17, 24, 34, 48, 68];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = x0 + (i + .5) * C, z = z0 + (j + .5) * C, own = city.roof(x, z); let v = 0, h = 0, w = 0;
  if (own > 2) { v = .10; h = own; } else { for (let k = 0; k < D; k++) { const a = (k + .5) / D * 6.28318, s = Math.sin(a), c = Math.cos(a); let t = 0, top = 0; for (const d of steps) { const r = city.roof(x + s * d, z + c * d), q = (r - 1.2) / d; if (q > t) { t = q; top = r; } } const see = 1 / (1 + t * t); v += see / D; h += top * (1 - see); w += 1 - see; } h = w > .01 ? h / w : 0; }
  out[j * W * 2 + i] = v * 255; out[j * W * 2 + W + i] = Math.min(255, h * 2);
}
writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P5\n${W * 2} ${H}\n255\n`), out])); console.log(W, H, x0, z0);
