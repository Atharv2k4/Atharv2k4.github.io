/* The task behind the 3D arm: pick up one cube and put it down somewhere else.
   The network sees 14 numbers and answers with 4, thirty times a second. It never sees a plan or a path. */
import { CUBE } from './arm-model.mjs';

export const DT = 1 / 30, VMAX = 0.8, HOVER = 0.17, TIP = 0.004;   /* TIP: the tip closes just above the cube centre */
export const SIZES = [14, 64, 64, 4];
export const INPUTS = ['cube, sideways', 'cube, up', 'cube, forward', 'goal, sideways', 'goal, up', 'goal, forward', 'holding', 'grip'];

/* s: { p: [x, y, z] gripper tip, grip: 0 closed .. 1 open, held: bool, c: cube centre, g: goal centre } */
export function observe(s, o) {
  for (let i = 0; i < 3; i++) {
    const a = s.c[i] - s.p[i] + (i === 1 ? TIP : 0), b = s.g[i] - s.p[i] + (i === 1 ? TIP : 0);
    o[i] = a / 0.4; o[i + 3] = b / 0.4;                 /* far view  */
    o[i + 8] = Math.tanh(a / 0.04); o[i + 11] = Math.tanh(b / 0.04);   /* close view */
  }
  o[6] = s.held ? 1 : -1; o[7] = s.grip * 2 - 1;
  return o;
}

/* The scripted controller the network imitates. Same idea before and after the grasp:
   stay above a funnel around the target, move in, come down. */
export function expert(s, u) {
  const t = s.held ? s.g : s.c, dx = t[0] - s.p[0], dz = t[2] - s.p[2], d = Math.hypot(dx, dz);
  const floor = t[1] + TIP + Math.min(HOVER, 2.6 * Math.max(0, d - 0.004));
  const dy = floor - s.p[1], lim = (v) => Math.max(-1, Math.min(1, v));
  const slow = Math.max(0, Math.min(1, 1 - dy / 0.07));               /* below the funnel: go up first */
  const k = slow / Math.max(0.10, d);
  u[0] = dx * k; u[1] = lim(dy / 0.10); u[2] = dz * k;
  const there = d < 0.010 && Math.abs(s.p[1] - t[1] - TIP) < 0.012;
  u[3] = s.held ? (there ? 1 : -1) : (there ? -1 : 1);                /* +1 open, -1 close */
  return u;
}

/* One tick of the very simple world. Returns 'grasp', 'release' or ''. */
export function tick(s, u, dt = DT) {
  let ev = '';
  for (let i = 0; i < 3; i++) s.p[i] += Math.max(-1, Math.min(1, u[i])) * VMAX * dt;
  s.p[1] = Math.max(CUBE / 2 - 0.012, s.p[1]);
  s.grip = Math.max(0, Math.min(1, s.grip + (u[3] > 0 ? 1 : -1) * 5 * dt));
  if (!s.held && u[3] <= 0 && s.grip < 0.3) {
    if (Math.hypot(s.c[0] - s.p[0], s.c[2] - s.p[2]) < 0.022 && Math.abs(s.p[1] - s.c[1]) < 0.026) { s.held = true; ev = 'grasp'; }
  } else if (s.held && s.grip > 0.5) { s.held = false; ev = 'release'; }
  if (s.held) { s.c[0] = s.p[0]; s.c[1] = s.p[1] - TIP; s.c[2] = s.p[2]; }
  return ev;
}
