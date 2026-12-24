/* The miniature learning loop in the AUTODIDACT section. SOURCE FILE: the site loads assets/js/loop.js.
   Nothing here is prerecorded: every cycle trains a new network from scratch on this device. */
import * as R from './policy/reach.mjs';
import { inverse, BASE, L1, CUBE } from './policy/arm-model.mjs';

(function () {
  const host = document.querySelector('[data-loop]');
  if (!host) return;
  const $ = (s) => host.querySelector(s), cv = $('canvas'), ctx = cv.getContext('2d');
  const runB = $('[data-run]'), resetB = $('[data-reset]'), say = $('[data-say]'), log = $('[data-log]'), rows = [...host.querySelectorAll('[data-step]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TEST = R.testSet(), N = TEST.length, ASK = 8;

  let rand, demos, fresh, mine, kept, results, shown, asked, busy = false, cycle, hover = null, best = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
  const solved = (r) => r.reduce((a, b) => a + (b.ok ? 1 : 0), 0);

  /* ---------- training, in a worker if there is one ---------- */
  let worker = null, jobs = 0;
  try { worker = new Worker(new URL('loop-worker.js', document.querySelector('script[src*="loop.js"]').src)); worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
  function train(list, steps, seed, each) {
    const id = ++jobs;
    const local = async () => {
      const g = R.train(list, steps, seed); let r = g.next(), net;
      while (!r.done) { net = r.value.net; each(r.value.i, net); await new Promise((f) => setTimeout(f)); r = g.next(); }
      return net;
    };
    if (!worker) return local();
    return new Promise((resolve) => {
      let net = null, heard = false; const queue = []; let ended = false;
      const guard = setTimeout(() => { if (!heard) { worker = null; local().then(resolve); } }, 4000);
      worker.onmessage = ({ data }) => { if (data.id !== id) return; heard = true; clearTimeout(guard); data.done ? (ended = true) : queue.push(data); };
      const every = calm ? 0 : Math.max(16, 1500 / (steps / 50));
      (function next() {                                              /* show the training at a pace the eye can follow */
        if (!worker) return;
        const d = queue.shift();
        if (d) { net = R.Net.from(d.net); each(d.at, net); }
        if (ended && !queue.length) return resolve(net);
        setTimeout(next, d ? every : 16);
      })();
    });
  }

  /* ---------- drawing: the table from above, robot at the top ---------- */
  let w = 0, h = 0, k = 1, ox = 0, oy = 0;
  const X = (x) => ox + x * k, Y = (z) => oy + z * k;
  const T = R.TABLE, cw = (T.x1 - T.x0) / R.COLS, ch = (T.z1 - T.z0) / R.ROWS;
  function size() {
    w = cv.clientWidth; const r = Math.min(2, devicePixelRatio || 1);
    k = w / (T.x1 - T.x0 + 0.10); h = Math.round(k * (T.z1 + 0.14)); cv.style.height = h + 'px';
    cv.width = w * r; cv.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0); ox = w / 2; oy = k * 0.09; draw();
  }
  function draw(flash = 0) {
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    const u = Math.max(0.62, Math.min(1.15, w / 760));
    ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(X(T.x0), Y(T.z0), (T.x1 - T.x0) * k, (T.z1 - T.z0) * k);
    if (asked) for (const i of asked) {
      ctx.fillStyle = 'rgba(255,177,61,.30)'; ctx.fillRect(X(T.x0 + (i % R.COLS) * cw) + 1, Y(T.z0 + ((i / R.COLS) | 0) * ch) + 1, cw * k - 2, ch * k - 2);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let c = 0; c <= R.COLS; c++) { const x = Math.round(X(T.x0 + c * cw)) + 0.5; ctx.moveTo(x, Y(T.z0)); ctx.lineTo(x, Y(T.z1)); }
    for (let r = 0; r <= R.ROWS; r++) { const y = Math.round(Y(T.z0 + r * ch)) + 0.5; ctx.moveTo(X(T.x0), y); ctx.lineTo(X(T.x1), y); }
    ctx.stroke();
    /* misses first, hits on top */
    if (shown) {
      ctx.lineCap = 'round';
      TEST.forEach((c, i) => {
        const r = shown[i]; if (r.ok) return;
        const x = X(c[0]), y = Y(c[1]), dx = r.x * k + ox - x, dy = Y(r.z) - y, l = Math.hypot(dx, dy), m = Math.min(1, 0.11 * k / (l || 1));
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.3 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * m, y + dy * m); ctx.stroke();
        ctx.fillStyle = '#4b1030'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * u; ctx.beginPath(); ctx.arc(x, y, 3.6 * u, 0, 7); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = '#fff';
      TEST.forEach((c, i) => { if (shown[i].ok) { ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), 5.4 * u, 0, 7); ctx.fill(); } });
    }
    const mark = (c, s, col) => { const x = X(c[0]), y = Y(c[1]); ctx.strokeStyle = col; ctx.lineWidth = 2.6 * u; ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke(); };
    demos.forEach((c) => mark(c, 4.2 * u, '#ffb13d'));
    fresh.concat(mine).forEach((c) => mark(c, (5.5 + 5 * flash) * u, '#ffd488'));
    robot(u);
  }
  const q = [0, 0, 0];
  function robot(u) {                                                 /* where the current model would send the arm */
    const net = kept; let tip = [0.05, 0.245], ok = true;
    if (hover && net) { const a = R.attempt(net, hover); tip = [a.x, a.z]; ok = a.ok; }
    inverse(tip[0], CUBE / 2, tip[1], q);
    const e = L1 * Math.cos(q[1]), ex = Math.sin(q[0]) * e, ez = Math.cos(q[0]) * e;
    if (hover) { ctx.fillStyle = ok ? '#4dcdc9' : 'rgba(77,205,201,.55)'; const s = CUBE * k; ctx.fillRect(X(hover[0]) - s / 2, Y(hover[1]) - s / 2, s, s); }
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(20,8,28,.28)'; ctx.lineWidth = 0.075 * k; ctx.beginPath(); ctx.moveTo(X(0) + 5, Y(0) + 7); ctx.lineTo(X(ex) + 5, Y(ez) + 7); ctx.lineTo(X(tip[0]) + 3, Y(tip[1]) + 4); ctx.stroke();
    ctx.strokeStyle = '#f4f2fa'; ctx.lineWidth = 0.075 * k; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(ex), Y(ez)); ctx.stroke();
    ctx.strokeStyle = '#e2deef'; ctx.lineWidth = 0.052 * k; ctx.beginPath(); ctx.moveTo(X(ex), Y(ez)); ctx.lineTo(X(tip[0]), Y(tip[1])); ctx.stroke();
    const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    dot(X(0), Y(0), 0.085 * k, '#f4f2fa'); dot(X(0), Y(0), 0.05 * k, '#ffb13d'); dot(X(ex), Y(ez), 0.03 * k, '#221d4d'); dot(X(tip[0]), Y(tip[1]), 0.024 * k, ok ? '#221d4d' : '#ff7a7a');
  }

  /* ---------- text ---------- */
  const note = (i, t) => { rows[i].querySelector('span').textContent = t; };
  const on = (i) => rows.forEach((r, j) => { r.toggleAttribute('data-now', j === i); });
  const pct = (v) => (v > 0 ? '+' : v < 0 ? '\u2013' : '') + Math.abs(v).toFixed(2);
  function bars() {
    log.replaceChildren(...best.map((b, i) => {
      const li = document.createElement('li'), bar = document.createElement('i'), t = document.createElement('span');
      li.className = b.kept ? 'kept' : 'out'; bar.style.setProperty('--v', b.n / N); t.textContent = `Model ${i + 1}: ${b.n} of ${N}, ${i ? (b.kept ? 'kept' : 'rejected') : 'starting point'}`;
      li.append(bar, t); return li;
    }));
  }

  async function begin() {
    busy = true; runB.disabled = resetB.disabled = true;
    rand = R.rng(3); demos = []; fresh = []; mine = []; asked = null; cycle = 0; best = []; kept = null; shown = null;
    for (let i = 0; i < 14; i++) demos.push(R.inCell([1, 2, 9, 10, 17, 18, 25][i % 7], rand));
    rows.forEach((r, i) => note(i, '')); on(-1); bars(); draw();
    say.textContent = 'Training the first model on 14 demonstrations.';
    kept = await train(demos, 3000, 1, (i, net) => { kept = net; shown = R.evaluate(net, TEST); draw(); });
    results = shown = R.evaluate(kept, TEST); best = [{ n: solved(results), kept: true }]; bars(); draw();
    say.textContent = `The first model solves ${best[0].n} of ${N} positions, nearly all of them close to where it saw demonstrations. Run a cycle, or tap the table to choose the next demonstrations yourself.`;
    busy = false; runB.disabled = resetB.disabled = false;
  }

  async function run() {
    if (busy) return; busy = true; runB.disabled = resetB.disabled = true; hover = null; rows.forEach((r, i) => note(i, ''));
    cycle++;
    const n0 = solved(results);
    on(0); note(0, `${n0} of ${N} solved`); shown = results; asked = null; draw(); await wait(500);
    on(1);
    let own = mine.length;
    if (!own) {
      asked = R.weakest(TEST, results, demos, ASK);
      if (!asked.length) { note(1, 'No gaps left'); say.textContent = 'Every test position is solved, so there is nothing left to ask for. Start over to watch it again.'; on(-1); asked = null; draw(); busy = false; resetB.disabled = false; runB.disabled = false; return; }
      note(1, `${asked.length} weak areas`); draw(); await wait(900);
    } else note(1, 'You chose the spots');
    on(2);
    if (own) { fresh = mine; mine = []; } else for (const c of asked) { fresh.push(R.inCell(c, rand)); draw(1); await wait(110); }
    note(2, `${fresh.length} new, ${demos.length + fresh.length} in total`); draw(); await wait(500);
    on(3);
    const steps = +host.querySelector('input[name=steps]:checked').value, all = demos.concat(fresh), old = kept;
    say.textContent = 'Training a new model from scratch on this device.';
    const net = await train(all, steps, cycle + 1, (i, m) => { note(3, `${i.toLocaleString('en')} of ${steps.toLocaleString('en')} steps`); kept = m; shown = R.evaluate(m, TEST); draw(); });
    const after = R.evaluate(net, TEST), n1 = solved(after); shown = after; kept = net; asked = null; draw(); await wait(500);
    on(4);
    const g = R.compare(results, after), pass = g.lo > 0;
    note(4, `${pct(g.gain)} (95% CI ${pct(g.lo)} to ${pct(g.hi)})`);
    best.push({ n: n1, kept: pass }); bars(); await wait(700);
    if (pass) { results = after; say.textContent = `Kept. The new model solves ${n1} of ${N}, up from ${n0}, and the whole confidence interval is above zero.`; }
    else {
      kept = old; shown = results;
      say.textContent = n1 > n0 ? `Rejected. ${n1} instead of ${n0} looks better, but the confidence interval includes zero, so it could be luck. The old model stays; the new demonstrations are kept for next time.`
        : `Rejected. The new model solves ${n1}, the old one ${n0}. The old model stays; the new demonstrations are kept for next time.`;
    }
    demos = all; fresh = []; on(-1); draw(); busy = false; runB.disabled = resetB.disabled = false;
  }

  runB.addEventListener('click', run);
  resetB.addEventListener('click', () => { if (!busy) begin(); });
  const at = (e) => { const b = cv.getBoundingClientRect(), x = (e.clientX - b.left - ox) / k, z = (e.clientY - b.top - oy) / k; return x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1 ? [x, z] : null; };
  cv.addEventListener('pointermove', (e) => { if (busy || e.pointerType === 'touch') return; hover = at(e); draw(); });
  cv.addEventListener('pointerleave', () => { hover = null; if (demos) draw(); });
  cv.addEventListener('click', (e) => {
    const c = at(e); if (busy || !c) return;
    mine.push(c); hover = c; draw();
    say.textContent = `${mine.length} demonstration${mine.length > 1 ? 's' : ''} added by you. Run one cycle to train on ${mine.length > 1 ? 'them' : 'it'}.`;
  });

  demos = []; fresh = []; mine = [];
  new ResizeObserver(() => { if (cv.clientWidth !== w) size(); }).observe(cv);
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); begin(); } }, { rootMargin: '200px' }); io.observe(host);
  host.classList.add('ready');
})();
