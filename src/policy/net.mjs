/* A small fully connected network with tanh hidden layers, plus Adam.
   No dependencies. The same file trains the policies in Node and runs them in the browser. */

export function rng(seed) {                       /* mulberry32: small, seedable */
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.283185307 * next());
  return next;
}

export class Net {
  constructor(sizes, rand) {
    this.sizes = sizes;
    this.W = []; this.b = []; this.a = [new Float32Array(sizes[0])];
    for (let l = 0; l < sizes.length - 1; l++) {
      const n = sizes[l], m = sizes[l + 1], w = new Float32Array(n * m);
      if (rand) { const s = Math.sqrt(1 / n); for (let i = 0; i < w.length; i++) w[i] = rand.normal() * s; }
      this.W.push(w); this.b.push(new Float32Array(m)); this.a.push(new Float32Array(m));
    }
  }

  /* One input vector in, one output vector out. Activations stay in this.a. */
  forward(x) {
    const { sizes, W, b, a } = this, L = W.length;
    a[0].set(x);
    for (let l = 0; l < L; l++) {
      const n = sizes[l], m = sizes[l + 1], w = W[l], bl = b[l], p = a[l], q = a[l + 1];
      for (let j = 0; j < m; j++) {
        let s = bl[j];
        for (let i = 0, k = j * n; i < n; i++, k++) s += w[k] * p[i];
        q[j] = l < L - 1 ? Math.tanh(s) : s;
      }
    }
    return a[L];
  }

  count() { return this.W.reduce((s, w, l) => s + w.length + this.b[l].length, 0); }

  toJSON() {
    const r = (v) => Array.from(v, (x) => +x.toFixed(4));
    return { sizes: this.sizes, W: this.W.map(r), b: this.b.map(r) };
  }
  static from(o) {
    const n = new Net(o.sizes);
    o.W.forEach((w, l) => n.W[l].set(w));
    o.b.forEach((w, l) => n.b[l].set(w));
    return n;
  }
}

/* Mini-batch regression with a mean squared error loss. X and Y are flat Float32Arrays. */
export class Trainer {
  constructor(net, { lr = 3e-3, batch = 128, rand }) {
    this.net = net; this.lr = lr; this.batch = batch; this.rand = rand; this.t = 0;
    const z = (list) => list.map((v) => new Float32Array(v.length));
    this.gW = z(net.W); this.gb = z(net.b);
    this.mW = z(net.W); this.vW = z(net.W); this.mb = z(net.b); this.vb = z(net.b);
    this.d = net.a.map((v) => new Float32Array(v.length));
  }

  step(X, Y, n, lr = this.lr) {
    const { net, batch, rand, d, gW, gb } = this, { sizes, W, a } = net, L = W.length;
    const nx = sizes[0], ny = sizes[L];
    let loss = 0;
    for (const g of gW) g.fill(0);
    for (const g of gb) g.fill(0);
    for (let s = 0; s < batch; s++) {
      const r = (rand() * n) | 0;
      net.forward(X.subarray(r * nx, r * nx + nx));
      const out = a[L], dl = d[L];
      for (let j = 0; j < ny; j++) { const e = out[j] - Y[r * ny + j]; dl[j] = e; loss += e * e; }
      for (let l = L - 1; l >= 0; l--) {
        const p = sizes[l], m = sizes[l + 1], w = W[l], g = gW[l], h = gb[l], up = d[l + 1], dn = d[l], ac = a[l];
        dn.fill(0);
        for (let j = 0; j < m; j++) {
          const e = up[j]; h[j] += e;
          for (let i = 0, k = j * p; i < p; i++, k++) { g[k] += e * ac[i]; dn[i] += e * w[k]; }
        }
        if (l > 0) for (let i = 0; i < p; i++) dn[i] *= 1 - ac[i] * ac[i];
      }
    }
    this.t++;
    const c1 = 1 - Math.pow(0.9, this.t), c2 = 1 - Math.pow(0.999, this.t), k = lr * Math.sqrt(c2) / c1;
    const upd = (v, g, m1, m2) => {
      for (let i = 0; i < v.length; i++) {
        const gi = g[i] / batch;
        m1[i] += 0.1 * (gi - m1[i]); m2[i] += 0.001 * (gi * gi - m2[i]);
        v[i] -= k * m1[i] / (Math.sqrt(m2[i]) + 1e-8);
      }
    };
    for (let l = 0; l < L; l++) { upd(W[l], gW[l], this.mW[l], this.vW[l]); upd(net.b[l], gb[l], this.mb[l], this.vb[l]); }
    return loss / batch / ny;
  }
}
