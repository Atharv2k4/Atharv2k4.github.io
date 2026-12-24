/* Writes scans for train.py: 4 numbers (has spot, x, y, noise) and then 96 x 96 pixels, per scan. */
import { writeFileSync } from 'node:fs';
import { scan, SIZE } from './phantom.mjs';
import { rng } from '../policy/net.mjs';
const [, , count, seed, out] = process.argv, rand = rng(+seed), w = SIZE * SIZE + 4, a = new Float32Array(count * w);
for (let k = 0; k < count; k++) {
  const noise = 0.05 + rand() * 0.2, s = scan(rand, noise, rand() < 0.6);
  a.set([s.spot ? 1 : 0, s.spot ? s.spot.x : -99, s.spot ? s.spot.y : -99, noise], k * w); a.set(s.img, k * w + 4);
}
writeFileSync(out, Buffer.from(a.buffer));
