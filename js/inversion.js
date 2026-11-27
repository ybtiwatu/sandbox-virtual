// Skenario "basement tersembunyi" untuk tantangan inversi gravitasi.
// h = elevasi puncak batuan dasar (m, relatif datum). Bidang ukur (permukaan) di zobs = 2500 m,
// jadi basement terkubur sedimen sedalam (2500 − h) m. Kontras densitas basement − sedimen = Δρ.
(function (SB) {
  'use strict';

  function rng(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Step halus (tanh) untuk bidang sesar.
  const step = (u, w) => 0.5 * (1 + Math.tanh(u / w));

  const SCENARIOS = {
    basin: { name: 'Cekungan sedimen' },
    graben: { name: 'Graben (sesar normal)' },
    dome: { name: 'Kubah intrusi' },
    fractal: { name: 'Relief acak' },
  };

  function generate(kind, n, seed) {
    const r = rng(seed), h = new Float32Array(n * n), c = (n - 1) / 2;
    const ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
    const ox = (r() - 0.5) * n * 0.25, oy = (r() - 0.5) * n * 0.25, k1 = r();
    const noise = new Float32Array(n * n);
    SB.terrain.random(noise, n, (seed * 7 + 3) | 0); // 60..1310 m
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const X = x - c - ox, Y = y - c - oy;
        const u = X * ca + Y * sa, v = -X * sa + Y * ca;   // koordinat terputar
        const rough = (noise[i] - 685) * 0.12;             // ±75 m
        let z;
        if (kind === 'basin') {
          const a = n * (0.22 + 0.08 * k1), b = n * 0.14;
          z = 1300 - 900 * Math.exp(-(u * u) / (2 * a * a) - (v * v) / (2 * b * b));
        } else if (kind === 'graben') {
          const w = n * 0.09, slope = 3;  // lebar graben, lebar zona sesar (sel)
          const down = step(u + w, slope) * (1 - step(u - w, slope));
          z = 1250 - 750 * down + 0.6 * v;                 // blok turun + sedikit kemiringan
        } else if (kind === 'dome') {
          const R = n * 0.13;
          z = 500 + 950 * Math.exp(-(u * u + 0.6 * v * v) / (2 * R * R));
        } else {
          z = 250 + (noise[i] - 60) * 0.9;
        }
        h[i] = Math.max(50, Math.min(2200, z + (kind === 'fractal' ? 0 : rough)));
      }
    }
    return h;
  }

  // Derau Gaussian (Box–Muller).
  function addNoise(arr, sigma, seed) {
    if (!(sigma > 0)) return;
    const r = rng(seed ^ 0x9e3779b9);
    for (let i = 0; i < arr.length; i++) {
      const g = Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
      arr[i] += sigma * g;
    }
  }

  SB.inversion = { SCENARIOS, generate, addNoise };
})(window.SB = window.SB || {});
