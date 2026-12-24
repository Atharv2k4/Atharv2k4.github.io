/* The robot arm at the top of the home page. SOURCE FILE: the site loads the bundle assets/js/arm.js.
   Rebuild after editing:  npm run build   (in src/)

   Everything you see is built from simple shapes; there are no model files.
   Every movement comes from the network in pick-weights.json. This file only tells it which cube to
   fetch and where to put it, and draws the result. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Vector2, Vector3, Color, Raycaster, Plane, PMREMGenerator,
  LatheGeometry, BoxGeometry, CircleGeometry, RingGeometry, SphereGeometry,
  MeshStandardMaterial, MeshBasicMaterial, SpotLight, HemisphereLight, DirectionalLight,
  PCFShadowMap, NeutralToneMapping, SRGBColorSpace
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Net } from './policy/net.mjs';
import { observe, tick, DT } from './policy/pick.mjs';
import { inverse, BASE, L1, L2, TOOL, CUBE, TABLE } from './policy/arm-model.mjs';
import weights from './pick-weights.json';

(function () {
  const host = document.querySelector('[data-arm]');
  if (!host) return;
  const cv = host.querySelector('canvas'), root = document.documentElement;
  const still = window.__ARM_STILL;                       /* used only to export the static images */
  const coarse = matchMedia('(pointer: coarse)').matches;
  let gl;
  try { gl = new WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: !!still }); }
  catch (e) { document.documentElement.classList.remove('arm-soon'); return; }   /* no WebGL: the static image stays */
  gl.outputColorSpace = SRGBColorSpace;
  gl.toneMapping = NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const pm = new PMREMGenerator(gl);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();

  /* ---------- light: the page's night and day themes ---------- */
  const NIGHT = { table: 0x8a1c4a, env: 0.22, key: 23, hemi: 0.30, fill: 0.9, keyC: 0xffe3bd, fillC: 0x7a86ff, exp: 1.0 };
  const DAY = { table: 0xa51f52, env: 0.42, key: 20, hemi: 0.95, fill: 0.6, keyC: 0xfff6ea, fillC: 0xbcd0ff, exp: 1.0 };
  const key = new SpotLight(NIGHT.keyC, 1, 0, 0.42, 0.75, 1.5);
  key.position.set(-1.5, 2.9, 2.1); key.target.position.set(0.05, 0, 0.42);
  key.castShadow = true; key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  key.shadow.camera.near = 1.5; key.shadow.camera.far = 6; key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
  scene.add(key, key.target);
  const fill = new DirectionalLight(NIGHT.fillC, 1); fill.position.set(2.2, 1.4, -1.2); scene.add(fill);
  const hemi = new HemisphereLight(0xdfe0ff, 0x4a1030, 1); scene.add(hemi);
  let mix = root.dataset.light === 'day' ? 1 : 0, mixTo = mix;
  const ca = new Color(), cb = new Color();
  function light() {
    const v = (k) => NIGHT[k] + (DAY[k] - NIGHT[k]) * mix, c = (k, t) => t.copy(ca.setHex(NIGHT[k]).lerp(cb.setHex(DAY[k]), mix));
    scene.environmentIntensity = v('env'); key.intensity = v('key'); hemi.intensity = v('hemi'); fill.intensity = v('fill');
    c('keyC', key.color); c('fillC', fill.color); c('table', tableM.color); gl.toneMappingExposure = v('exp');
  }

  /* ---------- materials and shapes ---------- */
  const M = (color, roughness, metalness = 0, o) => new MeshStandardMaterial({ color, roughness, metalness, ...o });
  const white = M(0xf1f0f6, 0.32), black = M(0x1b1a26, 0.42, 0.2), steel = M(0x9a9db2, 0.28, 0.85), tableM = M(NIGHT.table, 0.62);
  const amber = M(0xffa51f, 0.4, 0, { emissive: 0xff9a10, emissiveIntensity: 0.9 });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  /* a turned part from [radius, height] points, with every corner rounded a little */
  function turned(pts, bevel = 0.008, seg = 44) {
    const out = [];
    pts.forEach((p, i) => {
      const a = pts[i - 1], b = pts[i + 1];
      if (!a || !b) { out.push(new Vector2(p[0], p[1])); return; }
      const cut = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), k = Math.min(bevel, l * 0.45) / l; return [p[0] + dx * k, p[1] + dy * k]; };
      const s = cut(a), e = cut(b);
      for (let t = 0; t <= 4; t++) { const u = t / 4, w = 1 - u; out.push(new Vector2(w * w * s[0] + 2 * w * u * p[0] + u * u * e[0], w * w * s[1] + 2 * w * u * p[1] + u * u * e[1])); }
    });
    return new LatheGeometry(out, seg);
  }
  const drum = (r, len, bevel) => turned([[0, -len / 2], [r, -len / 2], [r, len / 2], [0, len / 2]], bevel);
  /* a joint: white drum on the sideways axis with dark end caps */
  function joint(parent, r, len, x) {
    const g = new Group(); g.position.x = x; g.rotation.z = Math.PI / 2; parent.add(g);
    add(g, drum(r, len, 0.014), white);
    for (const s of [-1, 1]) add(g, drum(r * 0.78, 0.012, 0.004), black, 0, s * (len / 2 + 0.002), 0);
    return g;
  }
  /* a link along +z with a slight waist */
  function tube(parent, r0, r1, len, x, from = 0) {
    const w = Math.min(r0, r1) * 0.93, m = add(parent, turned([[r0, 0], [w, len * 0.35], [w, len * 0.65], [r1, len]], 0.05), white, x, 0, from);
    m.rotation.x = Math.PI / 2; return m;
  }

  /* ---------- table ---------- */
  const table = add(scene, new BoxGeometry(11, 0.07, 4.2), tableM, 0, -0.035, 0.85); table.castShadow = false;
  const paint = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
  const flat = (geo, x, z, mat = paint) => { const m = new Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0012, z); scene.add(m); return m; };
  for (const x of [TABLE.x0 - 0.05, TABLE.x1 + 0.05]) for (const z of [TABLE.z0 - 0.05, TABLE.z1 + 0.05]) {
    const sx = x < 0 ? 1 : -1, sz = z < 0.5 ? 1 : -1;
    const a = new BoxGeometry(0.07, 0.006, 0.0005), b = new BoxGeometry(0.006, 0.07, 0.0005);
    flat(a, x + sx * 0.035, z); flat(b, x, z + sz * 0.035);
  }
  const STACK = [0.34, 0.58];
  flat(new RingGeometry(0.072, 0.077, 4, 1, Math.PI / 4), STACK[0], STACK[1], new MeshBasicMaterial({ color: 0xffb13d, transparent: true, opacity: 0.85, depthWrite: false }));

  /* ---------- arm ---------- */
  const side = 0.105;
  add(scene, turned([[0, 0], [0.125, 0], [0.125, 0.016], [0.1, 0.022], [0, 0.022]], 0.004), steel);
  add(scene, turned([[0.098, 0.02], [0.09, 0.06], [0.082, 0.135], [0, 0.135]], 0.016), white);
  const led = add(scene, drum(0.0835, 0.007, 0.002), amber, 0, 0.139, 0); led.castShadow = false;
  const yaw = new Group(); scene.add(yaw);
  add(yaw, turned([[0, 0.143], [0.082, 0.143], [0.08, BASE + 0.03], [0.045, BASE + 0.082], [0, BASE + 0.085]], 0.03), white);
  const shoulder = new Group(); shoulder.position.y = BASE; yaw.add(shoulder);
  joint(shoulder, 0.076, 0.135, side + 0.012);
  tube(shoulder, 0.060, 0.052, L1, side);
  const elbow = new Group(); elbow.position.z = L1; shoulder.add(elbow);
  joint(elbow, 0.066, 0.125, side + 0.008);
  joint(elbow, 0.058, 0.10, -0.004);
  tube(elbow, 0.048, 0.040, L2, 0);
  const wrist = new Group(); wrist.position.z = L2; elbow.add(wrist);
  joint(wrist, 0.047, 0.105, 0);
  const tool = new Group(); wrist.add(tool);                           /* turns around its own axis to stay square to the table */
  const body = add(tool, turned([[0.040, 0.03], [0.040, 0.066], [0, 0.066]], 0.008), white); body.rotation.x = Math.PI / 2;
  const flange = add(tool, drum(0.033, 0.012, 0.003), steel, 0, 0, 0.071); flange.rotation.x = Math.PI / 2;
  add(tool, new RoundedBoxGeometry(0.112, 0.056, 0.052, 3, 0.012), black, 0, 0, 0.1);
  const fingers = [-1, 1].map((s) => {
    const g = new Group(); tool.add(g); g.userData.s = s;
    add(g, new RoundedBoxGeometry(0.016, 0.03, 0.07, 2, 0.005), black, s * 0.009, 0, 0.15);
    add(g, new RoundedBoxGeometry(0.007, 0.026, 0.036, 2, 0.002), steel, 0, 0, TOOL - 0.016);
    return g;
  });
  const q = [0, 0, 0];
  function pose(p, grip) {
    inverse(p[0], p[1], p[2], q);
    yaw.rotation.y = q[0]; shoulder.rotation.x = -q[1]; elbow.rotation.x = q[2]; wrist.rotation.x = q[1] - q[2] + Math.PI / 2;
    tool.rotation.z = q[0];
    for (const f of fingers) f.position.x = f.userData.s * (CUBE / 2 + 0.0035 + grip * 0.018);
  }

  /* ---------- cubes ---------- */
  const cubeG = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 4, 0.008);
  const cubes = [[0x17b8b4, -0.42, 0.46], [0x6a3df0, -0.12, 0.70], [0xffc91f, 0.10, 0.42]].map(([c, x, z]) => {
    const m = add(scene, cubeG, M(c, 0.38), x, CUBE / 2, z);
    m.userData = { c: [x, CUBE / 2, z], fall: 0 }; return m;
  });
  const inStack = (m) => Math.hypot(m.userData.c[0] - STACK[0], m.userData.c[2] - STACK[1]) < 0.035;
  function restHeight(m) {                                            /* on the table, or on top of another cube */
    let y = CUBE / 2;
    for (const k of cubes) {
      if (k === m || k === carried) continue;
      const a = m.userData.c, b = k.userData.c;
      if (Math.max(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2])) < CUBE * 0.8 && b[1] < a[1] - CUBE * 0.4) y = Math.max(y, b[1] + CUBE);
    }
    return y;
  }

  /* ---------- the task list: stack all three, take them down again, repeat ---------- */
  const net = Net.from(weights), obs = new Float32Array(14), out = [0, 0, 0, 0];
  const s = { p: [0.02, 0.34, 0.52], c: [0, 0, 0], g: [0, 0, 0], held: false, grip: 1 };
  let job = null, carried = null, building = true, wait = 0, drag = null, age = 0, seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function freeSpot() {
    let best = null, far = -1;
    for (let i = 0; i < 24; i++) {
      const c = [TABLE.x0 + 0.04 + rnd() * 0.86, 0, TABLE.z0 + 0.03 + rnd() * 0.5];
      const d = Math.min(Math.hypot(c[0] - STACK[0], c[2] - STACK[1]), ...cubes.map((m) => Math.hypot(c[0] - m.userData.c[0], c[2] - m.userData.c[2])));
      if (d > 0.17) return c; if (d > far) { far = d; best = c; }
    }
    return best;
  }
  function choose() {
    age = 0;
    const loose = cubes.filter((m) => !inStack(m)), pile = cubes.filter(inStack).sort((a, b) => b.userData.c[1] - a.userData.c[1]);
    if (building && !loose.length) { building = false; wait = 1.1; }
    if (!building && !pile.length) { building = true; wait = 0.5; }
    if (building) {
      /* a cube with nothing on top of it, nearest first */
      const m = loose.filter((k) => !cubes.some((j) => j !== k && j.userData.c[1] > k.userData.c[1] + 0.04 && Math.hypot(j.userData.c[0] - k.userData.c[0], j.userData.c[2] - k.userData.c[2]) < CUBE))
        .sort((a, b) => dist(a) - dist(b))[0];
      if (m) job = { m, g: [STACK[0], CUBE / 2 + CUBE * pile.length, STACK[1]] };
    } else if (pile[0]) { const f = freeSpot(); job = { m: pile[0], g: [f[0], CUBE / 2, f[2]] }; }
  }
  const dist = (m) => Math.hypot(m.userData.c[0] - s.p[0], m.userData.c[2] - s.p[2]);

  function step() {
    for (const m of cubes) {                                          /* cubes fall onto whatever is below them */
      const u = m.userData; if (m === carried || (drag && drag.m === m)) { u.fall = 0; continue; }
      const y = restHeight(m);
      if (u.c[1] > y + 1e-4) { u.fall += 9 * DT; u.c[1] = Math.max(y, u.c[1] - u.fall * DT); } else { u.c[1] = y; u.fall = 0; }
    }
    if (wait > 0) { wait -= DT; return; }
    if (!job) choose();
    if (!job) return;
    for (let i = 0; i < 3; i++) { s.c[i] = job.m.userData.c[i]; s.g[i] = job.g[i]; }
    const y = net.forward(observe(s, obs));
    for (let i = 0; i < 4; i++) out[i] = y[i];
    if (drag && drag.hand) { out[0] = out[1] = out[2] = 0; if (!s.held) out[3] = 1; }
    if (drag && drag.m === job.m) out[3] = 1;                         /* you are holding it: the gripper cannot */
    const ev = tick(s, out);
    if (ev === 'grasp') carried = job.m;
    if (s.held) for (let i = 0; i < 3; i++) job.m.userData.c[i] = s.c[i];
    if (ev === 'release') { carried = null; job = null; }
    if ((age += DT) > 14 && !s.held) job = null;
  }

  /* ---------- camera: the scene is pinned to the page layout, so the static image lines up exactly ---------- */
  const cam = new PerspectiveCamera(30, 1, 0.3, 14), D = 3.1, look = new Vector3(0, 0.30, 0.18);
  let W = 0, H = 0, tall = false, yawC = 0, yawTo = 0, over = 0, ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75);
  function frame() {
    const ppm = tall ? W / 1.5 : H / 1.76;                            /* pixels per metre at the arm */
    const ax = tall ? W * 0.5 : W / 2 + H * 0.27, ay = tall ? W * 1.16 : H * 0.55;
    const pitch = (tall ? 0.40 : 0.36) + over * 0.75, a = (tall ? -0.06 : -0.13) + yawC;
    cam.position.set(look.x + Math.sin(a) * Math.cos(pitch) * D, look.y + Math.sin(pitch) * D, look.z + Math.cos(a) * Math.cos(pitch) * D);
    cam.lookAt(look);
    cam.fov = 2 * Math.atan(H / 2 / ppm / D) * 57.29578; cam.aspect = W / H;
    cam.setViewOffset(W, H, W / 2 - ax, H / 2 - ay, W, H);
  }
  function resize() {
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
    tall = matchMedia('(max-width: 860px)').matches;
    gl.setPixelRatio(ratio); gl.setSize(W, H, false); draw(1);
  }
  const shown = s.p.slice(); let gripShown = 1;
  function draw(k) {
    for (let i = 0; i < 3; i++) shown[i] += (s.p[i] - shown[i]) * k;
    gripShown += (s.grip - gripShown) * k;
    pose(shown, s.held ? 0 : gripShown);
    for (const m of cubes) {
      const c = m.userData.c;
      if (m === carried) m.position.set(shown[0], shown[1] - 0.004, shown[2]); else m.position.set(c[0], c[1], c[2]);
    }
    light(); frame(); gl.render(scene, cam);
  }

  /* ---------- start ---------- */
  root.classList.add('arm-ready');
  for (let i = 0; i < 40; i++) step();                                /* the pose in the static image */
  resize(); draw(1);
  host.classList.add('live');
  if (still) { window.__armDraw = (day) => { mix = day ? 1 : 0; resize(); draw(1); }; return; }

  /* ---------- the panel that shows the network working ---------- */
  const panel = document.querySelector('[data-net]'), nc = panel && panel.querySelector('canvas'), ctx = nc && nc.getContext('2d');
  function drawNet() {
    if (!ctx || !panel.open) return;
    const w = nc.clientWidth, h = nc.clientHeight, r = Math.min(2, devicePixelRatio || 1);
    if (nc.width !== (w * r | 0)) { nc.width = w * r; nc.height = h * r; }
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, w, h);
    const cols = [[8, 1], [64, 4], [64, 4], [4, 1]], gap = 22, unit = (w - gap * 3) / 10; let x = 0;
    cols.forEach(([n, c], l) => {
      const rows = n / c, ch = h / rows, cw = c === 1 ? unit : unit;
      for (let i = 0; i < n; i++) {
        const v = Math.max(-1, Math.min(1, net.a[l][i])), a = Math.abs(v);
        ctx.fillStyle = v > 0 ? `rgba(255,177,61,${0.1 + 0.9 * a})` : `rgba(77,205,201,${0.1 + 0.9 * a})`;
        ctx.fillRect(x + (i % c) * cw, ((i / c) | 0) * ch, cw - 1.5, ch - 1.5);
      }
      x += c * cw + gap;
    });
  }

  /* ---------- loop: 60 frames a second where possible, less where not, and off if even that is too much ---------- */
  let raf = 0, last = 0, acc = 0, visible = true, paused = false, every = 1, count = 0, cost = 0, dead = false;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (every > 1 && ++count % every) return;
    const gap = Math.min(0.1, (t - last) / 1000); last = t;
    acc += gap; let n = 0;
    while (acc >= DT && n++ < 4) { step(); acc -= DT; }
    yawC += (yawTo - yawC) * Math.min(1, gap * 5); mix += (mixTo - mix) * Math.min(1, gap * 7);
    draw(1 - Math.exp(-gap * 16)); if (n) drawNet();
    cost = cost * 0.95 + gap * 0.05;
    if (++age2 > 60 && cost > 0.040 && !window.__FORCE_ARM) {                                /* step down: resolution, frame rate, then the still image */
      age2 = 0; cost = 0.02;
      if (ratio > 1) { ratio = 1; resize(); } else if (gl.shadowMap.enabled) { gl.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
      else if (++strikes > 1) quit();
    }
  }
  let age2 = 0, strikes = 0;
  const play = () => { if (!raf && visible && !paused && !dead && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  function quit() { stop(); dead = true; host.classList.remove('live'); root.classList.remove('arm-ready', 'arm-soon'); gl.dispose(); }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); quit(); });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; visible ? play() : stop(); }).observe(host);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
  new ResizeObserver(resize).observe(cv);
  addEventListener('scroll', () => { over = Math.max(0, Math.min(1, scrollY / (H || 1))); if (paused && visible) draw(1); }, { passive: true });
  new MutationObserver(() => { mixTo = root.dataset.light === 'day' ? 1 : 0; if (paused) { mix = mixTo; draw(1); } }).observe(root, { attributes: true, attributeFilter: ['data-light'] });

  /* ---------- hands on: drag a cube, or pull the gripper away ---------- */
  const ray = new Raycaster(), ndc = new Vector2(), hitP = new Vector3(), floor = new Plane(new Vector3(0, 1, 0), -CUBE / 2), upright = new Plane();
  const aim = (e) => { const b = cv.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ndc, cam); };
  const grab = (e) => {
    aim(e); const slack = coarse ? 0.075 : 0.058; let best = null, near = 1e9;
    for (const m of cubes) { if (m === carried) continue; const d = ray.ray.distanceToPoint(m.position); if (d < slack && d < near) { near = d; best = { m }; } }
    hitP.set(shown[0], shown[1] + 0.07, shown[2]); const h = ray.ray.distanceToPoint(hitP);
    if (h < (coarse ? 0.10 : 0.085) && h < near + 0.02) best = { hand: true };
    return best;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  cv.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && !dead && grab(e.touches[0])) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', (e) => {
    if (dead || paused || (drag = grab(e)) === null) return;
    cv.setPointerCapture(e.pointerId); host.classList.add('dragging'); host.classList.add('touched');
    if (drag.hand) { cam.getWorldDirection(hitP); hitP.y = 0; upright.setFromNormalAndCoplanarPoint(hitP.normalize(), new Vector3(shown[0], shown[1], shown[2])); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse' && !dead) { yawTo = ((e.clientX / innerWidth) - 0.5) * 0.22; cv.style.cursor = grab(e) ? 'grab' : ''; }
      return;
    }
    aim(e);
    if (drag.m) {
      if (!ray.ray.intersectPlane(floor, hitP)) return;
      const c = drag.m.userData.c; c[0] = clamp(hitP.x, TABLE.x0, TABLE.x1); c[2] = clamp(hitP.z, TABLE.z0, TABLE.z1); c[1] = 1; c[1] = restHeight(drag.m) + 0.012;
    } else if (ray.ray.intersectPlane(upright, hitP)) {
      const r = Math.hypot(hitP.x, hitP.z), k = r > 0.92 ? 0.92 / r : r < 0.24 ? 0.24 / Math.max(r, 0.01) : 1;
      s.p[0] = hitP.x * k; s.p[2] = Math.max(0.12, hitP.z * k); s.p[1] = clamp(hitP.y - 0.07, 0.05, 0.62);
    }
  });
  const drop = () => { if (!drag) return; if (drag.m && job && job.m !== drag.m && !s.held) job = null; drag = null; host.classList.remove('dragging'); };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  cv.addEventListener('pointerleave', () => { yawTo = 0; });

  const pauseB = document.querySelector('[data-arm-pause]'), mixB = document.querySelector('[data-arm-shuffle]');
  if (pauseB) pauseB.addEventListener('click', () => {
    paused = !paused; pauseB.textContent = paused ? 'Resume' : 'Pause'; paused ? stop() : play();
  });
  if (mixB) mixB.addEventListener('click', () => {
    if (paused) pauseB.click();
    building = true; if (!s.held) job = null;
    for (const m of cubes) if (m !== carried) { const f = freeSpot(); m.userData.c = [f[0], 0.32 + rnd() * 0.12, f[2]]; m.userData.fall = 0; }
  });
  if (window.__FORCE_ARM) window.__arm = {                             /* for testing: step the scene by hand */
    s, cubes, stop: () => { stop(); visible = false; }, run: (n) => { for (let i = 0; i < n; i++) step(); draw(1); drawNet(); },
    at: (p) => { const v = new Vector3(p[0], p[1], p[2]).project(cam), b = cv.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }
  };
  play();
})();
