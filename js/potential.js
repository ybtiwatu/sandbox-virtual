// Anomali gravitasi & magnetik dari topografi dengan deret Parker (1973) di domain bilangan gelombang.
//
//   F[Δg](k) = 2πGρ e^{-|k|d} Σ_{n=1..M} |k|^{n-1}/n! · F[h'^n](k)
//
// h' = h − h̄ (relatif terhadap elevasi rata-rata), d = jarak bidang ukur ke h̄.
// Bidang ukur berada di atas puncak tertinggi (survei udara ketinggian konstan) agar deret konvergen.
//
// Magnetik (magnetisasi induksi seragam M = χF/μ0) lewat relasi Poisson:
//   F[ΔT](k) = (χF/4π) · Θ² · |k| · S(k),   S = F[Δg]/(Gρ)
//   Θ = sin I + i·cos I·(cos D·k_utara + sin D·k_timur)/|k|     (Blakely 1995, z ke bawah)
(function (SB) {
  'use strict';

  const G = 6.674e-11, D2R = Math.PI / 180;
  let wkKey = '', K, KE, KN, MIRROR, NYQ;

  function wavenumbers(n, dx) {
    const key = n + ':' + dx;
    if (key === wkKey) return;
    const N = n * n;
    K = new Float64Array(N); KE = new Float64Array(N); KN = new Float64Array(N);
    MIRROR = new Int32Array(N);   // indeks −k untuk tiap k
    NYQ = new Uint8Array(N);      // baris/kolom Nyquist (dibuang agar spektrum Hermitian)
    const f = (2 * Math.PI) / (n * dx);
    for (let r = 0; r < n; r++) {
      const kr = (r <= n / 2 ? r : r - n) * f;      // indeks baris bertambah ke selatan
      for (let c = 0; c < n; c++) {
        const kc = (c <= n / 2 ? c : c - n) * f;    // indeks kolom bertambah ke timur
        const i = r * n + c;
        KE[i] = kc;
        KN[i] = -kr;
        K[i] = Math.hypot(kc, kr);
        MIRROR[i] = ((n - r) % n) * n + ((n - c) % n);
        NYQ[i] = r === n / 2 || c === n / 2 ? 1 : 0;
      }
    }
    wkKey = key;
  }

  // Dua FFT real sekaligus: Z = F[a + i·b] → A = (Z + Z*(−k))/2, B = (Z − Z*(−k))/(2i).
  // Hasil langsung diakumulasi ke S dengan koefisien |k|^{p}/p! untuk a dan |k|^{p+1}/(p+1)! untuk b.
  function accumulatePair(a, b, p, re, im, Sre, Sim) {
    const N = a.length;
    re.set(a); im.set(b);
    SB.fft2d(re, im, Math.round(Math.sqrt(N)), false);
    const fa = factorial(p + 1), fb = factorial(p + 2);
    for (let i = 0; i < N; i++) {
      const j = MIRROR[i];
      const zr = re[i], zi = im[i], cr = re[j], ci = -im[j];
      const ar = 0.5 * (zr + cr), ai = 0.5 * (zi + ci);
      const br = 0.5 * (zi - ci), bi = -0.5 * (zr - cr);
      const k = K[i];
      const ca = (p === 0 ? 1 : Math.pow(k, p)) / fa, cb = Math.pow(k, p + 1) / fb;
      Sre[i] += ca * ar + cb * br;
      Sim[i] += ca * ai + cb * bi;
    }
  }

  function factorial(m) { let f = 1; for (let i = 2; i <= m; i++) f *= i; return f; }

  // Spektrum S(k) = 2π e^{-|k|d} Σ |k|^{n-1}/n! F[h'^n], d = zobs − h̄ (rata-rata milik h sendiri).
  function parkerS(h, N, zobs, re, im) {
    let mean = 0;
    for (let i = 0; i < N; i++) mean += h[i];
    mean /= N;
    const d = zobs - mean;
    const h1 = new Float64Array(N), h2 = new Float64Array(N), h3 = new Float64Array(N), h4 = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const v = h[i] - mean;
      h1[i] = v; h2[i] = v * v; h3[i] = h2[i] * v; h4[i] = h2[i] * h2[i];
    }
    const Sre = new Float64Array(N), Sim = new Float64Array(N);
    accumulatePair(h1, h2, 0, re, im, Sre, Sim);   // suku n = 1, 2
    accumulatePair(h3, h4, 2, re, im, Sre, Sim);   // suku n = 3, 4
    for (let i = 0; i < N; i++) {
      const e = 2 * Math.PI * Math.exp(-K[i] * d);
      Sre[i] *= e; Sim[i] *= e;
    }
    return { Sre, Sim };
  }

  // h: Float32Array (m), sumber magnetik (batuan saja).
  // hg (opsional): topografi setara-batuan untuk gravitasi, misalnya h + (ρ_air/ρ)·kedalaman laut.
  // p: {rho, chi, F (nT), inc, dec (°), clearance (m)}.
  // Hasil: g (mGal), T (nT), zobs (m dpl), keduanya dengan rata-rata nol.
  SB.computeFields = function (h, n, dx, p, hg) {
    wavenumbers(n, dx);
    const N = n * n;
    let hmax = -Infinity;
    for (let i = 0; i < N; i++) if (h[i] > hmax) hmax = h[i];
    if (p.sea !== undefined && p.sea > hmax) hmax = p.sea;
    const zobs = p.zobs !== undefined ? p.zobs : hmax + p.clearance;   // zobs tetap untuk mode inversi

    const re = new Float64Array(N), im = new Float64Array(N);
    const Sm = parkerS(h, N, zobs, re, im);
    const Sg = hg ? parkerS(hg, N, zobs, re, im) : Sm;

    // Gabungkan Δg dan ΔT (keduanya real) dalam satu IFFT: Z = Ĝ + i·T̂ → re = Δg, im = ΔT.
    const gs = G * p.rho * 1e5;                    // m/s² → mGal
    const I = p.inc * D2R, D = p.dec * D2R;
    const a = Math.sin(I), cn = Math.cos(I) * Math.cos(D), ce = Math.cos(I) * Math.sin(D);
    const amp = (p.chi * p.F) / (4 * Math.PI);
    for (let i = 0; i < N; i++) {
      const k = K[i];
      if (k === 0 || NYQ[i]) { re[i] = 0; im[i] = 0; continue; }
      const gr = Sg.Sre[i] * gs, gi = Sg.Sim[i] * gs;
      const sr = Sm.Sre[i], si = Sm.Sim[i];
      const b = (cn * KN[i] + ce * KE[i]) / k;
      const tr = a * a - b * b, ti = 2 * a * b, m = amp * k;
      const Tr = m * (sr * tr - si * ti), Ti = m * (sr * ti + si * tr);
      re[i] = gr - Ti;
      im[i] = gi + Tr;
    }
    SB.fft2d(re, im, n, true);
    const g = Float32Array.from(re), T = Float32Array.from(im);

    return { g, T, zobs };
  };

  // Inversi Parker–Oldenburg (Oldenburg 1974): relief antarmuka h' (positif ke atas, rata-rata nol)
  // dari Δg terukur, dengan iterasi
  //
  //   F[h'] = B(k) · ( F[Δg]·e^{|k|d} / (2πGΔρ) − Σ_{n=2..4} |k|^{n-1}/n! · F[h'^n] )
  //
  // d = zobs − z_ref (kedalaman acuan antarmuka di bawah bidang ukur).
  // B(k) = filter low-pass kosinus: 1 untuk k ≤ 0,6·k_c, 0 untuk k ≥ k_c, k_c = 2π/λ_min.
  // Tanpa B, faktor e^{|k|d} memperbesar derau panjang gelombang pendek tanpa batas.
  const OMEGA = 0.5;
  SB.parkerOldenburg = function (obs, n, dx, opts) {
    wavenumbers(n, dx);
    const N = n * n;
    const re = new Float64Array(N), im = new Float64Array(N);
    re.set(obs); SB.fft2d(re, im, n, false);
    const Or = Float64Array.from(re), Oi = Float64Array.from(im);
    const h = new Float64Array(N), zeros = new Float64Array(N);
    const h2 = new Float64Array(N), h3 = new Float64Array(N), h4 = new Float64Array(N);
    const Tr = new Float64Array(N), Ti = new Float64Array(N), B = new Float64Array(N);

    function setOptions(o) {
      const kc = (2 * Math.PI) / o.lambdaMin, kl = 0.6 * kc;
      const gs = 2 * Math.PI * G * o.drho * 1e5;  // mGal per meter relief
      for (let i = 0; i < N; i++) {
        const k = K[i];
        let b = k <= kl ? 1 : k >= kc ? 0 : 0.5 * (1 + Math.cos((Math.PI * (k - kl)) / (kc - kl)));
        if (k === 0 || NYQ[i]) b = 0;
        B[i] = b;
        const e = b > 0 ? Math.exp(k * o.d) / gs : 0;
        Tr[i] = Or[i] * e; Ti[i] = Oi[i] * e;
      }
    }
    setOptions(opts);

    return {
      h,
      setOptions,
      // Satu iterasi; mengembalikan RMS perubahan h' (m).
      iterate() {
        for (let i = 0; i < N; i++) { const v = h[i]; h2[i] = v * v; h3[i] = h2[i] * v; h4[i] = h2[i] * h2[i]; }
        const Sre = new Float64Array(N), Sim = new Float64Array(N);
        accumulatePair(h2, h3, 1, re, im, Sre, Sim);     // suku n = 2, 3
        accumulatePair(h4, zeros, 3, re, im, Sre, Sim);  // suku n = 4
        for (let i = 0; i < N; i++) {
          const b = B[i];
          re[i] = b * (Tr[i] - Sre[i]);
          im[i] = b * (Ti[i] - Sim[i]);
        }
        SB.fft2d(re, im, n, true);
        // Redaman (under-relaxation) ω = 0,5: iterasi titik-tetap murni divergen bila relief
        // mendekati ~40% kedalaman d (kubah intrusi dangkal); dengan ω = 0,5 konvergen dalam ~10 iterasi.
        let s = 0;
        for (let i = 0; i < N; i++) { const dh = OMEGA * (re[i] - h[i]); s += dh * dh; h[i] += dh; }
        return Math.sqrt(s / N);
      },
    };
  };
})(window.SB = window.SB || {});
