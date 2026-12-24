/* Small things that make the page work better. Everything important is readable without this file. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var all = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };

  /* 1. Menu on small screens */
  var menu = doc.querySelector('.menu'), nav = doc.getElementById('nav');
  if (menu && nav) {
    var open = function (v) { nav.classList.toggle('open', v); menu.setAttribute('aria-expanded', String(v)); };
    menu.addEventListener('click', function () { open(!nav.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) open(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { open(false); menu.focus(); } });
  }

  /* 2. The light switch: header bulb and the smart home project */
  var bar = doc.querySelector('meta[name=theme-color]');
  var sync = function () {
    var day = root.dataset.light === 'day';
    all('[role=switch]').forEach(function (b) { b.setAttribute('aria-checked', String(day)); });
    if (bar) bar.content = day ? '#b7c8ea' : '#221d4d';
  };
  all('[data-lamp]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.dataset.light = root.dataset.light === 'day' ? 'night' : 'day'; sync();
      try { localStorage.setItem('light', root.dataset.light); } catch (e) { /* private window: fine */ }
    });
  });
  sync();

  /* 3. Mark the current section in the navigation */
  if ('IntersectionObserver' in window && nav) {
    var links = all('a[href^="#"]', nav), where = { work: 'work', loop: 'work', paper: 'paper', medfusion: 'work', 'smart-home': 'work', rag: 'work', background: 'background', contact: 'contact', home: '' };
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { if (a.hash === '#' + where[en.target.id]) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(where).forEach(function (id) { var el = doc.getElementById(id); if (el) io.observe(el); });
  }

  /* 4. One hundred failed prints */
  var prints = doc.querySelector('[data-prints]');
  if (prints) {
    var bed = '<path d="M4 31h24"/>', art = [
      '<path d="M9 31V20h14v11z" fill="currentColor"/><path d="M12 19c-5-3-2-8 3-7s6-5 1-6-8 4-3 7 9 0 8-4-5-1-4 3 3 5 1 7"/>',
      '<path d="M7 31v-6h12v6zM12 24v-6h12v6zM8 17v-6h12v6z" fill="currentColor"/>',
      '<path d="M7 27l8-13 13 8-5 9H12z" fill="currentColor"/><path d="M12 11c1-3 4-2 4 0s4 2 5-1"/>',
      '<path d="M7 30c-4-6 5-9 9-6s9-2 5-6-10-1-8 3 11 6 13 2-4-9-9-9-10 6-6 10 14 6 16 3"/>'
    ];

    var grid = prints.querySelector('.prints'), order = [], i, html = '';
    for (i = 0; i < 100; i++) { order.push((i * 37 + 11) % 100); html += '<svg viewBox="0 0 32 34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + bed + art[(i * 7 + ((i / 9) | 0)) % 4] + '<path class="box" d="M2 9V2h7M23 2h7v7M30 26v7h-7M9 33H2v-7"/></svg>'; }
    grid.innerHTML = html;
    var cells = all('svg', grid), show = function (n) {
      order.forEach(function (c, k) {
        cells[c].style.setProperty('--d', k >= 72 && n > 72 ? (k - 72) * 0.035 + 's' : '0s');
        cells[c].classList.toggle('hit', k < n);
      });
      all('[data-n]', prints).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.n === n)); });
      prints.querySelector('.count').textContent = n + ' of every 100 failed prints caught';
    };
    all('[data-n]', prints).forEach(function (b) { b.addEventListener('click', function () { show(+b.dataset.n); }); });
    show(72);
  }

  /* 5. Pins on the Raspberry Pi drawing */
  var pins = doc.querySelector('[data-pins]');
  if (pins) { var p = ''; for (var c = 0; c < 20; c++) p += '<path d="M' + (255 + c * 9) + ' 66h4v4h-4zM' + (255 + c * 9) + ' 74h4v4h-4z"/>'; pins.innerHTML = p; }

  /* 5b. The robot cell: 33 still images, swapped as you drag or use the slider */
  var turn = doc.querySelector('[data-turn]');
  if (turn) {
    var img = turn.querySelector('img'), range = turn.querySelector('input'), shots = [], from = null;
    var fetchAll = function () {
      if (shots.length) return;
      var size = img.clientWidth * Math.min(2, window.devicePixelRatio || 1) > 700 && !matchMedia('(pointer: coarse)').matches ? '' : 's';
      for (var i = 0; i <= 32; i++) { var im = new Image(); im.src = 'assets/img/cell/' + size + (i < 10 ? '0' : '') + i + '.webp'; shots.push(im); }
    };
    var turnTo = function (v) {
      fetchAll(); v = Math.max(0, Math.min(32, Math.round(v))); range.value = v;
      var im = shots[v]; if (!im.complete) { im.onload = function () { if (+range.value === v) turnTo(v); }; return; }
      if (im.naturalWidth) { img.removeAttribute('srcset'); img.decoding = 'sync'; img.src = im.src; }
    };
    range.addEventListener('input', function () { turnTo(+range.value); });
    img.addEventListener('pointerdown', function (e) { from = { x: e.clientX, v: +range.value }; img.setPointerCapture(e.pointerId); fetchAll(); });
    img.addEventListener('pointermove', function (e) { if (from) turnTo(from.v - (e.clientX - from.x) / img.clientWidth * 40); });
    ['pointerup', 'pointercancel'].forEach(function (n) { img.addEventListener(n, function () { from = null; }); });
    if ('IntersectionObserver' in window && !(navigator.connection || {}).saveData) {
      var near = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { near.disconnect(); setTimeout(fetchAll, 300); } }); near.observe(turn);
    }
  }

  /* 6. Ask this page: BM25 over the passages marked with data-passage */
  var ask = doc.querySelector('[data-ask]');
  if (ask) {
    var stop = ' a an and are as at be been by can could did do does for from had has have he him his how i i\'m in into is it its me my of on or she so tell than that the their them then there they this to up was what when where which who why will with you your about any much many been worked work ever '.split(' ');
    var same = { language: 'speak english german marathi hindi', languages: 'speak english german marathi hindi', deutsch: 'german', spoken: 'speak', talk: 'speak', study: 'studied coursework m.sc b.tech', studies: 'studied coursework m.sc b.tech', degree: 'm.sc b.tech cgpa', grade: 'cgpa grade', grades: 'cgpa grade', university: 'universität university m.sc b.tech', education: 'm.sc b.tech universität', school: 'm.sc b.tech university', job: 'intern werkstudent', jobs: 'intern werkstudent', internship: 'intern internship', experience: 'intern', robot: 'robot franka mujoco', robots: 'robot franka mujoco', robotics: 'robotics robot franka', paper: 'published springer conference', papers: 'published springer conference', publication: 'published springer conference', publications: 'published springer conference', published: 'published springer', research: 'published springer paper', pi: 'raspberry', programming: 'python c java', code: 'python c java', coding: 'python c java', hire: 'werkstudent hours', available: 'werkstudent hours', availability: 'werkstudent hours', hours: 'hours week', reach: 'erlangen opening', live: 'erlangen', lives: 'erlangen', based: 'erlangen', location: 'erlangen', vla: 'vision-language-action smolvla', vlas: 'vision-language-action smolvla', llm: 'llm groq', ros: 'ros', ros2: 'ros', vision: 'vision yolov8', ai: 'ml learning' };
    var stem = function (w) { return w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w; };
    var words = function (t) { return (t.toLowerCase().match(/[\wäöüß][\wäöüß.'-]*/g) || []).map(function (w) { return w.replace(/[.'-]+$/, '').replace(/'s$/, ''); }).filter(Boolean); };
    var docs = all('[data-passage]').map(function (el) {
      var parts = el.matches('dl') ? all('div', el).map(function (d) { return d.querySelector('dd').textContent.replace('to', ' to ') + ' ' + d.querySelector('dt').textContent; }).join('. ')
        : el.matches('tr') ? all('th,td', el).map(function (d, i) { return (i === 2 && d.textContent ? 'Used in ' : '') + d.textContent; }).filter(Boolean).join('. ')
        : el.matches('li') ? all('.when,h3,p.soft,p:not(.when):not(.soft)', el).map(function (d) { return d.textContent; }).join('. ')
        : all('b', el).length ? el.textContent.replace(/^\s*My part/, 'My part: ') : (el.querySelector('p') && !el.matches('.cite') ? el.querySelector('p').textContent : all('p', el).map(function (d) { return d.textContent; }).join('. ') || el.textContent);
      var text = parts.replace(/\s+/g, ' ').replace(/\.\. /g, '. ').trim(), near = el.closest('[id]');
      return { title: el.dataset.passage, text: text, href: '#' + (near ? near.id : 'main'), t: words(el.dataset.passage + ' ' + text).map(stem) };
    });
    var avg = docs.reduce(function (a, d) { return a + d.t.length; }, 0) / docs.length;
    var search = function (q) {
      var terms = {}, base = words(q).filter(function (w) { return stop.indexOf(w) < 0; });
      base.forEach(function (w) { terms[stem(w)] = 1; });
      base.forEach(function (w) { (same[w] || '').split(' ').filter(Boolean).forEach(function (v) { v = stem(v); if (!terms[v]) terms[v] = 0.6; }); });
      var keys = Object.keys(terms), hits = docs.map(function (d) {
        var s = 0;
        keys.forEach(function (k) {
          var n = docs.filter(function (o) { return o.t.indexOf(k) >= 0; }).length, f = d.t.filter(function (w) { return w === k; }).length;
          if (f) s += terms[k] * Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * d.t.length / avg));
        });
        return { d: d, s: s };
      }).filter(function (h) { return h.s > 0.25; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
      return { hits: hits, keys: keys };
    };
    var list = ask.querySelector('.found'), input = ask.querySelector('input'), told = ask.querySelector('[data-ask-say]');
    var answer = function (q) {
      var r = search(q); list.textContent = '';
      if (!r.hits.length) {
        var li = doc.createElement('li'); li.innerHTML = '<p>Nothing on this page matches that. <a href="mailto:atharvyadav04@gmail.com">Email me</a> and I\'ll answer it myself.</p>'; list.append(li);
        told.textContent = 'No matching passage.'; return;
      }
      r.hits.forEach(function (h) {
        var li = doc.createElement('li'), s = doc.createElement('small'), a = doc.createElement('a'), n = doc.createElement('span'), p = doc.createElement('p');
        a.href = h.d.href; a.textContent = h.d.title; n.textContent = 'Score ' + h.s.toFixed(1); s.append(a, n);
        h.d.text.split(/([\wäöüß][\wäöüß.'-]*)/).forEach(function (w, i) {
          var k = i % 2 ? stem(words(w)[0] || '') : '';
          if (k && r.keys.indexOf(k) >= 0) { var m = doc.createElement('mark'); m.textContent = w; p.append(m); } else p.append(w);
        });
        li.append(s, p); list.append(li);
      });
      told.textContent = r.hits.length + ' passages found. Best match: ' + r.hits[0].d.text;
    };
    ask.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); var q = input.value.trim() || input.placeholder; input.value = q; answer(q); });
    all('.tries button', ask).forEach(function (b) { b.addEventListener('click', function () { input.value = b.textContent; answer(b.textContent); }); });
  }

  /* 7. Copy the email address */
  all('[data-copy]').forEach(function (b) {
    var label = b.textContent;
    b.addEventListener('click', function () {
      var done = function (t) { b.textContent = t; setTimeout(function () { b.textContent = label; }, 2200); };
      if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(function () { done('Copied'); }, function () { done('Copying was blocked'); });
      else done('Copying was blocked');
    });
  });

  /* 8. The 3D arm: loaded after everything else, and only where it will run well.
        With reduced motion, data saver, 2 GB of memory or 2 processor cores the still image stays. */
  var scene = doc.querySelector('[data-arm]'), net = navigator.connection || {};
  var weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || net.saveData || /(^|-)2g$/.test(net.effectiveType || '');
  if (scene && !window.__NO_ARM && (window.__FORCE_ARM || (!weak && !matchMedia('(prefers-reduced-motion: reduce)').matches))) {
    root.classList.add('arm-soon');
    var load = function () { var s = doc.createElement('script'); s.src = 'assets/js/arm.js'; s.async = true; s.onerror = function () { root.classList.remove('arm-soon'); }; doc.head.appendChild(s); };
    var idle = function () { if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2000 }); else setTimeout(load, 400); };
    if (doc.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
  }
})();
