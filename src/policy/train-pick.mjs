/* Trains the policy for the 3D arm and writes ../pick-weights.json.
   Run:  node src/policy/train-pick.mjs        (about three minutes on a laptop, no packages needed)

   Imitation learning with corrections (DAgger): first copy the scripted controller, then let the network drive,
   ask the controller what it would have done in every state the network got itself into, and train on that too. */
import { writeFileSync } from 'node:fs';
import { Net, Trainer, rng } from './net.mjs';
import { TABLE, CUBE } from './arm-model.mjs';
import { SIZES, observe, expert, tick } from './pick.mjs';

const rand = rng(42), CAP = 260000, X = new Float32Array(CAP * 14), Y = new Float32Array(CAP * 4);
let n = 0;
const spot = () => [TABLE.x0 + rand() * (TABLE.x1 - TABLE.x0), 0, TABLE.z0 + rand() * (TABLE.z1 - TABLE.z0)];
const level = () => CUBE / 2 + CUBE * (rand() < 0.5 ? 0 : (rand() * 4) | 0);
function world() {
  const c = spot(), g = spot(), p = spot();
  c[1] = level(); g[1] = level(); p[1] = 0.05 + rand() * 0.45;
  return { p, c, g, held: false, grip: rand() };
}
function episode(net, share, keep) {
  const s = world(), o = new Float32Array(14), e = [0, 0, 0, 0], u = [0, 0, 0, 0];
  let after = -1;
  for (let t = 0; t < 260; t++) {
    observe(s, o); expert(s, e);
    if (keep && n < CAP) { X.set(o, n * 14); Y.set(e, n * 4); n++; }
    if (net && rand() < share) { const y = net.forward(o); for (let i = 0; i < 4; i++) u[i] = y[i]; } else for (let i = 0; i < 4; i++) u[i] = e[i];
    const goal = Math.hypot(s.c[0] - s.g[0], s.c[2] - s.g[2]);
    if (tick(s, u) === 'release' && goal < 0.022) return t;
    if (keep) {
      if (rand() < 0.012) for (let i = 0; i < 3; i++) s.p[i] += rand.normal() * 0.09;       /* someone pushes the arm */
      if (!s.held && rand() < 0.004) { const k = spot(); s.c[0] = k[0]; s.c[2] = k[2]; }     /* someone moves the cube */
      if (s.held && rand() < 0.004) { const k = spot(); s.g[0] = k[0]; s.g[2] = k[2]; }
      s.p[1] = Math.min(0.62, s.p[1]);
    }
  }
  return -1;
}
const test = (net, k = 400) => { let ok = 0, t = 0; for (let i = 0; i < k; i++) { const r = episode(net, 1, false); if (r >= 0) { ok++; t += r; } } return [ok / k, t / Math.max(1, ok) / 30]; };

console.log('scripted controller:', test(null));
const net = new Net(SIZES, rand), tr = new Trainer(net, { rand, batch: 128 });
for (let round = 0; round < 9; round++) {
  const goal = (round + 1) * CAP / 9;
  while (n < goal) episode(round ? net : null, 0.85, true);
  const steps = round < 8 ? 6000 : 40000;
  let loss = 0;
  for (let i = 0; i < steps; i++) loss += (tr.step(X, Y, n, round < 8 ? 2e-3 : 2e-3 * Math.pow(0.02, i / steps)) - loss) * 0.005;
  const [ok, sec] = test(net);
  console.log(`round ${round}: ${n} examples, loss ${loss.toFixed(4)}, solved ${(ok * 100).toFixed(1)} %, ${sec.toFixed(1)} s each`);
}
const [ok, sec] = test(net, 2000);
console.log(`final: ${(ok * 100).toFixed(2)} % of 2000 random tasks, ${sec.toFixed(1)} s each, ${net.count()} weights`);
writeFileSync(new URL('../pick-weights.json', import.meta.url), JSON.stringify(net));
