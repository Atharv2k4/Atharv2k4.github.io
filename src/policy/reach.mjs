/* The miniature learning loop on the home page.

   Task: a camera above the table reports where a cube is. The network answers with three joint angles.
   The answer counts as solved if the gripper would end up within 2 cm of the cube.
   A demonstration is one worked example: camera position in, correct joint angles out.
   The network is trained on nothing else, so it is only good where it has seen demonstrations. */
import { Net, Trainer, rng } from './net.mjs';
import { TABLE, CUBE, inverse, forward } from './arm-model.mjs';

export { TABLE, Net };
export const COLS = 8, ROWS = 4, CELLS = COLS * ROWS, TOL = 0.02, SIZES = [2, 32, 32, 3];
const W = TABLE.x1 - TABLE.x0, H = TABLE.z1 - TABLE.z0;

/* A wide-angle camera, mounted off-centre and slightly tilted: straight lines on the table bend in the image. */
export function camera(x, z, o) {
  const X = x + 0.10, Z = z - 0.50, depth = 0.95 + 0.18 * Z;
  const u = X / depth, v = Z / depth, k = 1 - 0.28 * (u * u + v * v);
  o[0] = u * k * 1.9; o[1] = v * k * 4;
  return o;
}

export function cellOf(x, z) {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - TABLE.x0) / W * COLS)));
  const r = Math.min(ROWS - 1, Math.max(0, Math.floor((z - TABLE.z0) / H * ROWS)));
  return r * COLS + c;
}
export function inCell(i, rand) {
  const c = i % COLS, r = (i / COLS) | 0;
  return [TABLE.x0 + (c + 0.12 + rand() * 0.76) * W / COLS, TABLE.z0 + (r + 0.12 + rand() * 0.76) * H / ROWS];
}

/* The frozen test: 128 cube positions, four per cell, identical for every model. */
export function testSet(perCell = 4, seed = 11) {
  const rand = rng(seed), s = [];
  for (let i = 0; i < CELLS; i++) for (let k = 0; k < perCell; k++) s.push(inCell(i, rand));
  return s;
}

const q = [0, 0, 0], p = [0, 0, 0], o = [0, 0];
const MID = [0, 0.62, 1.35], SPAN = [0.9, 0.55, 0.75];           /* brings the angles to roughly -1..1 */
export function answer(cube, y) { inverse(cube[0], CUBE / 2, cube[1], q); for (let i = 0; i < 3; i++) y[i] = (q[i] - MID[i]) / SPAN[i]; return y; }

/* Where the gripper ends up when the network is asked about this cube. */
export function attempt(net, cube) {
  const y = net.forward(camera(cube[0], cube[1], o));
  for (let i = 0; i < 3; i++) q[i] = y[i] * SPAN[i] + MID[i];
  forward(q, p);
  const e = Math.hypot(p[0] - cube[0], p[1] - CUBE / 2, p[2] - cube[1]);
  return { x: p[0], z: p[2], error: e, ok: e < TOL };
}
export function evaluate(net, test) { return test.map((c) => attempt(net, c)); }

/* Trains a new network from scratch. Generator, so a page can train in slices without freezing. */
export function* train(demos, steps, seed) {
  const n = demos.length, X = new Float32Array(n * 2), Y = new Float32Array(n * 3), t = [0, 0, 0];
  demos.forEach((c, i) => { camera(c[0], c[1], o); X.set(o, i * 2); Y.set(answer(c, t), i * 3); });
  const rand = rng(seed), net = new Net(SIZES, rand), tr = new Trainer(net, { rand, batch: 32 });
  let loss = 0;
  for (let i = 0; i < steps; i++) {
    const l = tr.step(X, Y, n, 8e-3 * Math.pow(0.03, i / steps));
    loss = i ? loss * 0.98 + l * 0.02 : l;
    if (i % 50 === 49) yield { i: i + 1, steps, loss, net };
  }
  return net;
}

/* Which cells to ask for: the ones where the model fails most and has seen least. */
export function weakest(test, results, demos, count) {
  const fail = new Float32Array(CELLS), all = new Float32Array(CELLS), seen = new Float32Array(CELLS);
  test.forEach((c, i) => { const k = cellOf(c[0], c[1]); all[k]++; if (!results[i].ok) fail[k]++; });
  demos.forEach((c) => { seen[cellOf(c[0], c[1])]++; });
  return Array.from(fail, (f, i) => ({ i, score: f / all[i] - 0.12 * seen[i], fail: f }))
    .filter((c) => c.fail > 0).sort((a, b) => b.score - a.score).slice(0, count).map((c) => c.i);
}

/* The gate: paired bootstrap of the change in success rate on the same test positions. */
export function compare(before, after, seed = 5, rounds = 2000) {
  const n = before.length, d = before.map((b, i) => (after[i].ok ? 1 : 0) - (b.ok ? 1 : 0)), rand = rng(seed), m = [];
  for (let r = 0; r < rounds; r++) { let s = 0; for (let i = 0; i < n; i++) s += d[(rand() * n) | 0]; m.push(s / n); }
  m.sort((a, b) => a - b);
  return { gain: d.reduce((a, b) => a + b, 0) / n, lo: m[(rounds * 0.025) | 0], hi: m[(rounds * 0.975) | 0] };
}
export { rng };
