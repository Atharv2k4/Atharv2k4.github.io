/* Draws a head phantom: the overlapping ellipses doctors and engineers use to test scanners
   (after Shepp and Logan, 1974). Every scan is slightly different, some contain one extra spot, all are noisy.
   train.py draws the same thing for training. */
export const SIZE = 96;
/*            grey,  a,     b,     x0,    y0,     angle in degrees  (contrast raised so it reads on a screen) */
const PARTS = [
  [0.85, 0.69, 0.92, 0, 0, 0], [-0.55, 0.6624, 0.874, 0, -0.0184, 0],
  [-0.12, 0.11, 0.31, 0.22, 0, -18], [-0.12, 0.16, 0.41, -0.22, 0, 18],
  [0.08, 0.21, 0.25, 0, 0.35, 0], [0.07, 0.046, 0.046, 0, 0.1, 0], [0.07, 0.046, 0.046, 0, -0.1, 0],
  [0.07, 0.046, 0.023, -0.08, -0.605, 0], [0.07, 0.023, 0.023, 0, -0.606, 0], [0.07, 0.023, 0.046, 0.06, -0.605, 0]
];
const soft = (d) => 1 / (1 + Math.exp(d));

/* spot: null or { x, y, r, g } in pixels and grey levels */
export function scan(rand, noise, wanted) {
  const n = SIZE, img = new Float32Array(n * n), u = (s) => (rand() * 2 - 1) * s;
  const turn = u(0.14), size = 0.94 + u(0.04), mx = u(0.03), my = u(0.03), c = Math.cos(turn), s = Math.sin(turn);
  const parts = PARTS.map((p, i) => i < 2 ? p : [p[0] * (1 + u(0.35)), p[1] * (1 + u(0.18)), p[2] * (1 + u(0.18)), p[3] + u(0.03), p[4] + u(0.03), p[5] + u(8)]);
  const at = (px, py) => { const X = ((px + 0.5) / n * 2 - 1 - mx) / size, Y = (1 - (py + 0.5) / n * 2 - my) / size; return [X * c + Y * s, -X * s + Y * c]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, y] = at(i, j); let v = 0;
    for (const p of parts) {
      const t = p[5] * 0.0174533, dx = x - p[3], dy = y - p[4], a = (dx * Math.cos(t) + dy * Math.sin(t)) / p[1], b = (-dx * Math.sin(t) + dy * Math.cos(t)) / p[2];
      v += p[0] * soft((Math.hypot(a, b) - 1) * Math.min(p[1], p[2]) * 70);
    }
    img[j * n + i] = v;
  }
  let spot = null;
  if (wanted) {
    let x, y, q; do { x = rand() * n; y = rand() * n; q = at(x, y); } while ((q[0] / 0.56) ** 2 + (q[1] / 0.76) ** 2 > 1);
    spot = { x, y, r: 2.6 + rand() * 1.8, g: 0.16 + rand() * 0.07 };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) img[j * n + i] += spot.g * soft((Math.hypot(i + 0.5 - x, j + 0.5 - y) - spot.r) * 2.2);
  }
  for (let i = 0; i < img.length; i++) img[i] += noise * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(6.2831853 * rand());
  return { img, spot };
}
