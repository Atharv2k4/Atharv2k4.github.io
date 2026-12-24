/* "You against the model" in the MedFusion AI section. SOURCE FILE: the site loads assets/js/spot.js.
   Draws head phantoms, lets the visitor look for a spot, then runs a small convolutional network on the same image. */
import { scan, SIZE } from './spot/phantom.mjs';
import { load, look } from './spot/net.mjs';
import { rng } from './policy/net.mjs';
import weights from './spot-weights.json';

(function () {
  const host = document.querySelector('[data-spot]');
  if (!host) return;
  const $ = (s) => host.querySelector(s), cv = $('canvas'), ctx = cv.getContext('2d');
  const none = $('[data-none]'), next = $('[data-next]'), say = $('[data-say]'), head = $('[data-round]'), tally = [...host.querySelectorAll('[data-tally]')], pi = document.querySelector('[data-pi]');
  const net = load(weights), ROUNDS = 8, NEAR = 7, small = document.createElement('canvas'); small.width = small.height = SIZE;
  let deck, round, now, mine, model, wins, aim = null, over = false;

  function begin() {
    const rand = rng((Math.random() * 1e9) | 0), empty = new Set(); while (empty.size < 2) empty.add(1 + ((rand() * (ROUNDS - 1)) | 0));
    deck = Array.from({ length: ROUNDS }, (_, i) => scan(rand, 0.07 + i * 0.018, !empty.has(i)));
    wins = [[], []]; round = -1; over = false; deal();
  }
  function deal() {
    round++; now = deck[round]; mine = model = aim = null; none.disabled = false; next.hidden = true; none.hidden = false;
    head.textContent = `Scan ${round + 1} of ${ROUNDS}`;
    say.textContent = round ? 'A bit noisier. Tap the spot, or say there is none.' : 'Tap the bright spot, or say there is none.';
    const im = small.getContext('2d').createImageData(SIZE, SIZE);
    for (let i = 0; i < SIZE * SIZE; i++) { const v = Math.max(0, Math.min(255, now.img[i] * 300 - 8)); im.data[i * 4] = v * 0.95; im.data[i * 4 + 1] = v * 0.96; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    small.getContext('2d').putImageData(im, 0, 0); score(); draw();
  }
  function score() {
    tally.forEach((el, k) => {
      el.replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => { const d = document.createElement('i'); if (i in wins[k]) d.className = wins[k][i] ? 'yes' : 'no'; return d; }));
      el.setAttribute('aria-label', `${wins[k].filter(Boolean).length} right out of ${wins[k].length}`);
    });
  }
  const dist = (p) => (now.spot ? Math.hypot(p.x - now.spot.x, p.y - now.spot.y) : 99);
  function answer(p) {
    if (mine) return;
    mine = p || { none: true }; none.disabled = true; if (pi) pi.classList.add('busy');
    say.textContent = 'Now the model.';
    setTimeout(() => {
      model = look(net, now.img); model.none = model.sure <= weights.cut;
      const a = p ? !!now.spot && dist(p) < NEAR : !now.spot, b = model.none ? !now.spot : !!now.spot && dist(model) < NEAR;
      wins[0].push(a); wins[1].push(b); if (pi) pi.classList.remove('busy');
      const sure = Math.round(model.sure * 100);
      say.textContent = now.spot
        ? (a ? 'You found it. ' : p ? 'Not there: the spot is in the white ring. ' : 'There was one, in the white ring. ') + (b ? `The model ${a ? 'did too' : 'found it'}, ${sure}% sure.` : model.none ? 'The model missed it.' : 'The model picked the wrong place.')
        : (a ? 'Right, this one is empty. ' : 'This one is empty. ') + (b ? 'The model says so too.' : `The model fell for the noise, ${sure}% sure.`);
      over = round === ROUNDS - 1; next.textContent = over ? 'Play again' : 'Next scan'; none.hidden = true; next.hidden = false; next.focus({ preventScroll: true });
      if (over) {
        const y = wins[0].filter(Boolean).length, m = wins[1].filter(Boolean).length;
        head.textContent = `You ${y}, model ${m}`;
        say.textContent += ` On 4,000 test scans the model finds ${Math.round(weights.found * 100)}% of the spots and clears ${Math.round(weights.clear * 100)}% of the empty ones.`;
      }
      score(); draw();
    }, 420);
  }

  let w = 0;
  function draw() {
    const r = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; if (!w) return;
    if (cv.width !== Math.round(w * r)) cv.width = cv.height = Math.round(w * r);
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(small, 0, 0, w, w);
    const k = w / SIZE, ring = (x, y, s, c, lw) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x * k, y * k, s * k, 0, 7); ctx.stroke(); };
    if (model) {
      const h = document.createElement('canvas'); h.width = h.height = SIZE; const im = h.getContext('2d').createImageData(SIZE, SIZE);
      for (let i = 0; i < SIZE * SIZE; i++) { im.data[i * 4] = 255; im.data[i * 4 + 1] = 177; im.data[i * 4 + 2] = 61; im.data[i * 4 + 3] = Math.min(190, model.map[i] * 260); }
      h.getContext('2d').putImageData(im, 0, 0); ctx.drawImage(h, 0, 0, w, w);
      if (!model.none) { const s = 6.4 * k, c = s * 0.55, x = model.x * k, y = model.y * k; ctx.strokeStyle = '#ffb13d'; ctx.lineWidth = 3; ctx.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + a * s, y + b * (s - c)); ctx.lineTo(x + a * s, y + b * s); ctx.lineTo(x + a * (s - c), y + b * s); } ctx.stroke(); }
      if (now.spot) ring(now.spot.x, now.spot.y, 9, '#fff', 2.5);
    }
    const p = mine && !mine.none ? mine : aim;
    if (p) { const x = p.x * k, y = p.y * k, s = 2.6 * k; ctx.strokeStyle = '#4dcdc9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke(); }
  }

  cv.addEventListener('click', (e) => { if (mine) return; const b = cv.getBoundingClientRect(); aim = null; answer({ x: (e.clientX - b.left) / b.width * SIZE, y: (e.clientY - b.top) / b.height * SIZE }); draw(); });
  cv.addEventListener('keydown', (e) => {                                 /* arrow keys move a cross, Enter places it */
    const d = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (mine) return;
    if (d) { e.preventDefault(); aim = aim || { x: SIZE / 2, y: SIZE / 2 }; aim.x = Math.max(0, Math.min(SIZE, aim.x + d[0])); aim.y = Math.max(0, Math.min(SIZE, aim.y + d[1])); draw(); }
    else if ((e.key === 'Enter' || e.key === ' ') && aim) { e.preventDefault(); const p = aim; aim = null; answer(p); draw(); }
  });
  none.addEventListener('click', () => { aim = null; answer(null); draw(); });
  next.addEventListener('click', () => (over ? begin() : deal()));
  new ResizeObserver(() => { if (cv.clientWidth !== w) draw(); }).observe(cv);
  begin();
})();
