// Medan awal (preset) dan longsoran pasir berbasis sudut diam (angle of repose).
(function (SB) {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Value noise dengan interpolasi smoothstep; keluaran [0,1].
  function valueNoise(n, cells, rnd) {
    const L = cells + 1, lat = new Float32Array(L * L);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      const fy = (y / (n - 1)) * cells;
      const y0 = Math.min(cells - 1, Math.floor(fy));
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < n; x++) {
        const fx = (x / (n - 1)) * cells;
        const x0 = Math.min(cells - 1, Math.floor(fx));
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = lat[y0 * L + x0], b = lat[y0 * L + x0 + 1];
        const c = lat[(y0 + 1) * L + x0], d = lat[(y0 + 1) * L + x0 + 1];
        out[y * n + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
      }
    }
    return out;
  }

  function fractal(n, seed, octaves) {
    const rnd = mulberry32(seed);
    const acc = new Float32Array(n * n);
    let amp = 1;
    for (let o = 0; o < octaves; o++) {
      const v = valueNoise(n, 2 << o, rnd);
      for (let i = 0; i < acc.length; i++) acc[i] += amp * v[i];
      amp *= 0.5;
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < acc.length; i++) { if (acc[i] < lo) lo = acc[i]; if (acc[i] > hi) hi = acc[i]; }
    for (let i = 0; i < acc.length; i++) acc[i] = (acc[i] - lo) / (hi - lo || 1);
    return acc;
  }

  SB.terrain = {
    random(h, n, seed) {
      const f = fractal(n, seed, 6);
      for (let i = 0; i < h.length; i++) h[i] = 60 + 1250 * Math.pow(f[i], 1.6);
    },

    volcano(h, n, seed) {
      const f = fractal(n, seed, 5);
      const c = (n - 1) / 2, R = n * 0.34, Rc = R * 0.13;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const r = Math.hypot(x - c, y - c);
          let z = 140 + 1300 * Math.pow(Math.max(0, 1 - r / R), 1.5);
          if (r < Rc) z -= 260 * (1 - (r / Rc) * (r / Rc));
          h[y * n + x] = z + 90 * (f[y * n + x] - 0.5);
        }
      }
    },

    flat(h) { h.fill(200); },

    // Laut = sel di bawah muka laut yang terhubung (4-arah) ke tepi peta. Flood-fill BFS.
    // Cekungan di bawah muka laut yang terkurung daratan tidak ikut tergenang.
    oceanMask(h, n, sea, mask, queue) {
      mask.fill(0);
      let head = 0, tail = 0;
      const push = (i) => { if (!mask[i] && h[i] < sea) { mask[i] = 1; queue[tail++] = i; } };
      for (let k = 0; k < n; k++) { push(k); push((n - 1) * n + k); push(k * n); push(k * n + n - 1); }
      while (head < tail) {
        const i = queue[head++], x = i % n, y = (i / n) | 0;
        if (x > 0) push(i - 1);
        if (x < n - 1) push(i + 1);
        if (y > 0) push(i - n);
        if (y < n - 1) push(i + n);
      }
      return tail;
    },

    // Transfer massa antar sel tetangga bila beda tinggi melebihi talus = tan(φ)·Δx.
    // Hanya di dalam kotak b = [x0, x1, y0, y1] (area yang baru diubah) agar DEM asli tidak ikut "melorot".
    // Tiap sisi diproses sekali, rate ≤ 0.25 menjaga kestabilan. Mengembalikan total massa yang pindah (m).
    relax(h, n, talus, rate, delta, b) {
      const [bx0, bx1, by0, by1] = b;
      for (let y = by0; y <= by1; y++) delta.fill(0, y * n + bx0, y * n + bx1 + 1);
      let moved = 0;
      for (let y = by0; y <= by1; y++) {
        const o = y * n;
        for (let x = bx0; x <= bx1; x++) {
          const i = o + x, hi = h[i];
          if (x < bx1) {
            const j = i + 1, dh = hi - h[j];
            if (dh > talus) { const m = rate * (dh - talus); delta[i] -= m; delta[j] += m; moved += m; }
            else if (-dh > talus) { const m = rate * (-dh - talus); delta[j] -= m; delta[i] += m; moved += m; }
          }
          if (y < by1) {
            const j = i + n, dh = hi - h[j];
            if (dh > talus) { const m = rate * (dh - talus); delta[i] -= m; delta[j] += m; moved += m; }
            else if (-dh > talus) { const m = rate * (-dh - talus); delta[j] -= m; delta[i] += m; moved += m; }
          }
        }
      }
      if (moved > 0) {
        for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) h[y * n + x] += delta[y * n + x];
      }
      return moved;
    },
  };
})(window.SB = window.SB || {});
