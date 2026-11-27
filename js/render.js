// Peta warna, hillshade, komposit air, dan kontur (marching squares).
(function (SB) {
  'use strict';

  const HYPS = [
    [0.0, [46, 107, 79]], [0.15, [88, 145, 85]], [0.32, [168, 182, 104]], [0.5, [214, 190, 120]],
    [0.68, [176, 128, 82]], [0.85, [132, 98, 80]], [1.0, [240, 238, 232]],
  ];
  const DIV = [
    [0.0, [33, 102, 172]], [0.25, [103, 169, 207]], [0.5, [247, 247, 247]],
    [0.75, [239, 138, 98]], [1.0, [178, 24, 43]],
  ];

  function lut(stops) {
    const out = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let s = 0;
      while (s < stops.length - 2 && t > stops[s + 1][0]) s++;
      const [t0, c0] = stops[s], [t1, c1] = stops[s + 1];
      const u = (t - t0) / (t1 - t0);
      for (let k = 0; k < 3; k++) out[i * 3 + k] = c0[k] + (c1[k] - c0[k]) * u;
    }
    return out;
  }

  const hypsLUT = lut(HYPS), divLUT = lut(DIV);

  // Lambert dengan cahaya dari barat laut, elevasi matahari 45°.
  function shade(h, n, dx, exag, out) {
    const lx = -0.5, ly = -0.5, lz = Math.SQRT1_2;
    for (let y = 0; y < n; y++) {
      const ym = y > 0 ? y - 1 : y, yp = y < n - 1 ? y + 1 : y;
      for (let x = 0; x < n; x++) {
        const xm = x > 0 ? x - 1 : x, xp = x < n - 1 ? x + 1 : x;
        const dzdx = ((h[y * n + xp] - h[y * n + xm]) / ((xp - xm) * dx)) * exag;
        const dzdy = ((h[yp * n + x] - h[ym * n + x]) / ((yp - ym) * dx)) * exag;
        const nx = -dzdx, ny = -dzdy, inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        const v = (nx * lx + ny * ly + lz) * inv;
        out[y * n + x] = v > 0 ? v : 0;
      }
    }
  }

  function buildBase(base, mode, h, sh, field, scale, maxElev) {
    const N = h.length;
    if (mode === 'topo') {
      for (let i = 0; i < N; i++) {
        let t = h[i] / maxElev; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const li = ((t * 255) | 0) * 3, f = 0.45 + 0.8 * sh[i];
        base[i * 3] = hypsLUT[li] * f; base[i * 3 + 1] = hypsLUT[li + 1] * f; base[i * 3 + 2] = hypsLUT[li + 2] * f;
      }
    } else {
      const inv = 1 / (scale || 1);
      for (let i = 0; i < N; i++) {
        let t = 0.5 + 0.5 * field[i] * inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const li = ((t * 255) | 0) * 3, f = 0.82 + 0.25 * sh[i];
        base[i * 3] = divLUT[li] * f; base[i * 3 + 1] = divLUT[li + 1] * f; base[i * 3 + 2] = divLUT[li + 2] * f;
      }
    }
  }

  function composite(data, base, w, waterAlpha) {
    const N = w.length;
    for (let i = 0; i < N; i++) {
      let r = base[i * 3], g = base[i * 3 + 1], b = base[i * 3 + 2];
      const ww = w[i];
      if (ww > 0.3) {
        const a = Math.min(0.88, 0.35 + ww / 40) * waterAlpha;
        const deep = Math.min(1, ww / 80);
        r += (70 - 45 * deep - r) * a;
        g += (150 - 75 * deep - g) * a;
        b += (222 - 50 * deep - b) * a;
      }
      const o = i * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
    }
  }

  // Marching squares untuk level k·step (k bulat). skipMultiple > 0 melewatkan level yang kelipatannya.
  // Koordinat dalam satuan sel dengan pusat sel di (x+0.5, y+0.5).
  function contours(f, n, step, skipMultiple) {
    const pos = new Path2D(), neg = new Path2D(), zero = new Path2D();
    const px = [0, 0, 0, 0], py = [0, 0, 0, 0];
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const i = y * n + x;
        const a = f[i], b = f[i + 1], c = f[i + n + 1], d = f[i + n];
        let lo = a, hi = a;
        if (b < lo) lo = b; if (b > hi) hi = b;
        if (c < lo) lo = c; if (c > hi) hi = c;
        if (d < lo) lo = d; if (d > hi) hi = d;
        if (hi === lo) continue;
        const k0 = Math.ceil(lo / step), k1 = Math.floor(hi / step);
        for (let k = k0; k <= k1; k++) {
          if (skipMultiple && k % skipMultiple === 0) continue;
          const lev = k * step;
          const A = a >= lev, B = b >= lev, C = c >= lev, D = d >= lev;
          let m = 0;
          if (A !== B) { px[m] = x + (lev - a) / (b - a); py[m] = y; m++; }       // atas
          if (B !== C) { px[m] = x + 1; py[m] = y + (lev - b) / (c - b); m++; }   // kanan
          if (D !== C) { px[m] = x + (lev - d) / (c - d); py[m] = y + 1; m++; }   // bawah
          if (A !== D) { px[m] = x; py[m] = y + (lev - a) / (d - a); m++; }       // kiri
          const path = k > 0 ? pos : k < 0 ? neg : zero;
          if (m === 2) {
            path.moveTo(px[0] + 0.5, py[0] + 0.5); path.lineTo(px[1] + 0.5, py[1] + 0.5);
          } else if (m === 4) {
            // Pelana: urutan titik atas, kanan, bawah, kiri.
            const center = (a + b + c + d) / 4 >= lev;
            if (center === A) { // a–c tersambung lewat tengah → potong sudut b dan d
              path.moveTo(px[0] + 0.5, py[0] + 0.5); path.lineTo(px[1] + 0.5, py[1] + 0.5);
              path.moveTo(px[2] + 0.5, py[2] + 0.5); path.lineTo(px[3] + 0.5, py[3] + 0.5);
            } else {             // potong sudut a dan c
              path.moveTo(px[0] + 0.5, py[0] + 0.5); path.lineTo(px[3] + 0.5, py[3] + 0.5);
              path.moveTo(px[1] + 0.5, py[1] + 0.5); path.lineTo(px[2] + 0.5, py[2] + 0.5);
            }
          }
        }
      }
    }
    return { pos, neg, zero };
  }

  function niceStep(x) {
    if (!(x > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  function niceCeil(x) {
    if (!(x > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(x)) - 1);
    return Math.ceil(x / p) * p;
  }

  SB.render = { hypsLUT, divLUT, shade, buildBase, composite, contours, niceStep, niceCeil };
})(window.SB = window.SB || {});
