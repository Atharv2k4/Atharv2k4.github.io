/* Runs the spot finder: four small convolutions, no library. Weights come from train.py. */
import { SIZE } from './phantom.mjs';
export function load(o) {
  return o.layers.map((l) => ({ ...l, w: Float32Array.from(l.w), b: Float32Array.from(l.b) }));
}
/* one image in, one number per pixel out: how sure the network is that a spot is centred there (0 to 1) */
export function look(net, img) {
  const n = SIZE, N = n * n; let x = [Float32Array.from(img, (v) => (v - 0.3) * 4)];
  net.forEach((l, d) => {
    const out = [], h = (l.k - 1) / 2 * l.dil;
    for (let o = 0; o < l.out; o++) {
      const y = new Float32Array(N).fill(l.b[o]);
      for (let c = 0; c < l.in; c++) for (let ky = 0; ky < l.k; ky++) for (let kx = 0; kx < l.k; kx++) {
        const w = l.w[((o * l.in + c) * l.k + ky) * l.k + kx], dy = ky * l.dil - h, dx = kx * l.dil - h, a = x[c];
        const y0 = Math.max(0, -dy), y1 = Math.min(n, n - dy), x0 = Math.max(0, -dx), x1 = Math.min(n, n - dx);
        for (let j = y0; j < y1; j++) for (let i = x0, p = j * n + x0, q = (j + dy) * n + x0 + dx; i < x1; i++, p++, q++) y[p] += w * a[q];
      }
      if (d < net.length - 1) for (let i = 0; i < N; i++) if (y[i] < 0) y[i] = 0;
      out.push(y);
    }
    x = out;
  });
  const y = x[0]; let best = 0;
  for (let i = 0; i < N; i++) { y[i] = 1 / (1 + Math.exp(-y[i])); if (y[i] > y[best]) best = i; }
  return { map: y, x: best % n + 0.5, y: ((best / n) | 0) + 0.5, sure: y[best] };
}
