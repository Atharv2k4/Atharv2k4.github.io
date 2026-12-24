/* Geometry of the robot arm: a turning base, shoulder, elbow, and a wrist that keeps the gripper pointing down.
   Metres. x points right, y up, z towards the viewer. The base stands at x = 0, z = 0. */
export const BASE = 0.30, L1 = 0.55, L2 = 0.50, TOOL = 0.19, CUBE = 0.075;
export const TABLE = { x0: -0.62, x1: 0.62, z0: 0.26, z1: 0.80 };

/* Joint angles that put the gripper tip at (x, y, z). */
export function inverse(x, y, z, q) {
  const r = Math.hypot(x, z), h = y + TOOL - BASE;
  const d = Math.min(Math.hypot(r, h), L1 + L2 - 1e-3);
  const e = Math.acos(Math.max(-1, Math.min(1, (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2))));
  q[0] = Math.atan2(x, z);
  q[1] = Math.atan2(h, r) + Math.atan2(L2 * Math.sin(e), L1 + L2 * Math.cos(e));
  q[2] = e;
  return q;
}
/* Where the gripper tip ends up for given joint angles. */
export function forward(q, p) {
  const r = L1 * Math.cos(q[1]) + L2 * Math.cos(q[1] - q[2]);
  const h = L1 * Math.sin(q[1]) + L2 * Math.sin(q[1] - q[2]);
  p[0] = Math.sin(q[0]) * r; p[1] = BASE + h - TOOL; p[2] = Math.cos(q[0]) * r;
  return p;
}
