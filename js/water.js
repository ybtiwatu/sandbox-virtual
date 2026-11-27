// Aliran air dangkal dengan "virtual pipe model" (O'Brien & Hodgins 1995; Mei dkk. 2007).
// Tiap sel punya 4 pipa (kiri, kanan, atas, bawah); fluks dipercepat oleh beda tinggi muka air.
(function (SB) {
  'use strict';

  function Water(n, dx) {
    const N = n * n;
    this.n = n;
    this.l = dx;
    this.w = new Float32Array(N);   // kedalaman air (m)
    this.fL = new Float32Array(N);  // fluks keluar (m³/s)
    this.fR = new Float32Array(N);
    this.fU = new Float32Array(N);
    this.fD = new Float32Array(N);
  }

  // Kotak pembatas sel basah non-laut. Mengembalikan false bila tidak ada air yang perlu disimulasikan.
  // Sel laut (mask = 1) punya muka air tetap, jadi tidak perlu memperluas area hitung.
  Water.prototype.wetBox = function (mask) {
    const n = this.n, w = this.w;
    let x0 = n, x1 = -1, y0 = n, y1 = -1;
    for (let y = 0; y < n; y++) {
      const o = y * n;
      for (let x = 0; x < n; x++) {
        if (w[o + x] > 0 && !(mask && mask[o + x])) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; y1 = y;
        }
      }
    }
    if (x1 < 0) return false;
    this.box = [x0, x1, y0, y1];
    return true;
  };

  // Hanya area basah (+2 sel) yang dihitung. Sel kering mendapat fluks 0 di langkah 1,
  // sehingga fluks basi di luar area tidak pernah terbaca di langkah 2.
  Water.prototype.step = function (h, dt, g, damp, mask) {
    if (!this.wetBox(mask)) return;
    const n = this.n, l = this.l, A = l * l, c = dt * g * l; // c = dt·g·A/l
    const w = this.w, fL = this.fL, fR = this.fR, fU = this.fU, fD = this.fD;
    const bx0 = Math.max(0, this.box[0] - 2), bx1 = Math.min(n - 1, this.box[1] + 2);
    const by0 = Math.max(0, this.box[2] - 2), by1 = Math.min(n - 1, this.box[3] + 2);

    // 1) Perbarui fluks keluar tiap sel, lalu batasi agar air tidak negatif.
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const i = y * n + x, H = h[i] + w[i];
        let L = x > 0 ? fL[i] * damp + c * (H - h[i - 1] - w[i - 1]) : 0;
        let R = x < n - 1 ? fR[i] * damp + c * (H - h[i + 1] - w[i + 1]) : 0;
        let U = y > 0 ? fU[i] * damp + c * (H - h[i - n] - w[i - n]) : 0;
        let D = y < n - 1 ? fD[i] * damp + c * (H - h[i + n] - w[i + n]) : 0;
        if (L < 0) L = 0; if (R < 0) R = 0; if (U < 0) U = 0; if (D < 0) D = 0;
        const s = L + R + U + D;
        if (s > 0) {
          const K = Math.min(1, (w[i] * A) / (s * dt));
          L *= K; R *= K; U *= K; D *= K;
        }
        fL[i] = L; fR[i] = R; fU[i] = U; fD[i] = D;
      }
    }

    // 2) Kekekalan volume: Δw = dt·(Σ masuk − Σ keluar)/A.
    const qx0 = Math.max(0, this.box[0] - 1), qx1 = Math.min(n - 1, this.box[1] + 1);
    const qy0 = Math.max(0, this.box[2] - 1), qy1 = Math.min(n - 1, this.box[3] + 1);
    for (let y = qy0; y <= qy1; y++) {
      for (let x = qx0; x <= qx1; x++) {
        const i = y * n + x;
        const inflow =
          (x > 0 ? fR[i - 1] : 0) + (x < n - 1 ? fL[i + 1] : 0) +
          (y > 0 ? fD[i - n] : 0) + (y < n - 1 ? fU[i + n] : 0);
        const out = fL[i] + fR[i] + fU[i] + fD[i];
        const v = w[i] + (dt * (inflow - out)) / A;
        w[i] = v > 0 ? v : 0;
      }
    }
  };

  // Laut sebagai syarat batas Dirichlet: muka air di sel laut selalu = muka laut.
  // Air sungai yang masuk ke laut "hilang" ke reservoir tak hingga.
  // idx: daftar indeks sel laut (count elemen pertama dipakai).
  Water.prototype.applySea = function (h, idx, count, sea) {
    const w = this.w;
    for (let k = 0; k < count; k++) { const i = idx[k]; w[i] = sea - h[i]; }
  };

  Water.prototype.evaporate = function (rate) {
    const w = this.w;
    for (let i = 0; i < w.length; i++) { const v = w[i] - rate; w[i] = v > 0 ? v : 0; }
  };

  Water.prototype.clear = function () {
    this.w.fill(0); this.fL.fill(0); this.fR.fill(0); this.fU.fill(0); this.fD.fill(0);
  };

  Water.prototype.volume = function (mask) {
    let s = 0;
    for (let i = 0; i < this.w.length; i++) if (!(mask && mask[i])) s += this.w[i];
    return s * this.l * this.l;
  };

  SB.Water = Water;
})(window.SB = window.SB || {});
