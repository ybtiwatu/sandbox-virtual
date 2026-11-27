// FFT radix-2 1D/2D (in-place, kompleks). Konvensi maju: F(k) = Σ f(x) e^{-ikx}.
(function (SB) {
  'use strict';

  const cache = {};

  function tables(n) {
    if (cache[n]) return cache[n];
    const bits = Math.round(Math.log2(n));
    if (1 << bits !== n) throw new Error('Panjang FFT harus pangkat 2: ' + n);
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0, v = i;
      for (let b = 0; b < bits; b++) { r = (r << 1) | (v & 1); v >>= 1; }
      rev[i] = r;
    }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = Math.sin((2 * Math.PI * i) / n);
    }
    return (cache[n] = { rev, cos, sin });
  }

  function fft1d(re, im, inverse) {
    const n = re.length, t = tables(n), rev = t.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
        tmp = im[i]; im[i] = im[j]; im[j] = tmp;
      }
    }
    const sgn = inverse ? 1 : -1, cs = t.cos, sn = t.sin;
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cs[k], wi = sgn * sn[k];
          const a = i + j, b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inverse) {
      for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
    }
  }

  // re, im: Float64Array n*n (baris-mayor). Hasil ditulis di tempat.
  function fft2d(re, im, n, inverse) {
    const rr = new Float64Array(n), ri = new Float64Array(n);
    for (let y = 0; y < n; y++) {
      const o = y * n;
      for (let x = 0; x < n; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; }
      fft1d(rr, ri, inverse);
      for (let x = 0; x < n; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; }
    }
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) { rr[y] = re[y * n + x]; ri[y] = im[y * n + x]; }
      fft1d(rr, ri, inverse);
      for (let y = 0; y < n; y++) { re[y * n + x] = rr[y]; im[y * n + x] = ri[y]; }
    }
  }

  SB.fft1d = fft1d;
  SB.fft2d = fft2d;
})(window.SB = window.SB || {});
