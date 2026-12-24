/* Trains the miniature network off the main thread, so the page stays smooth. */
import { train } from './policy/reach.mjs';
onmessage = ({ data: { id, demos, steps, seed } }) => {
  const g = train(demos, steps, seed);
  for (let r = g.next(); !r.done; r = g.next()) postMessage({ id, at: r.value.i, loss: r.value.loss, net: r.value.net.toJSON() });
  postMessage({ id, done: true });
};
