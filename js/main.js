// Orkestrasi: interaksi, loop simulasi, gambar peta, profil, readout, DEM, dan laut.
(function (SB) {
  'use strict';

  const N = 256;
  const SIZE_KM = 20;
  const DX = (SIZE_KM * 1000) / N;              // 78.125 m per sel
  const TALUS = Math.tan((35 * Math.PI) / 180) * DX;
  const RHO_SEA = 1030;

  const h = new Float32Array(N * N);
  const relaxTmp = new Float32Array(N * N);
  const sh = new Float32Array(N * N);
  const base = new Uint8ClampedArray(N * N * 3);
  const mask = new Uint8Array(N * N), oldMask = new Uint8Array(N * N), queue = new Int32Array(N * N);
  const water = new SB.Water(N, DX);

  const state = {
    mode: 'topo', tool: 'raise', size: 12, strength: 0.5,
    contours: true, rain: false, repose: true,
    sea: true, seaLevel: 0, autoGeo: true, loc: null,
    overlay: 'off', ovOpacity: 0.6, split: 0.5, bmSrc: 'esri',
    painting: false, invert: false, hover: false,
    gx: N / 2, gy: N / 2, row: N >> 1, seed: 7,
  };
  const params = { rho: 2670, chi: 0.01, F: 44800, inc: -32, dec: 1, clearance: 100 };

  // Tantangan inversi: basement tersembunyi, data Δg berderau, model = h (dibentuk kuas atau inversi).
  const inv = {
    on: false, kind: 'basin', seed: 1, zobs: 2500, zref: 0, drhoTrue: 400, drho: 400, lambda: 3000, noise: 0.2,
    truth: null, shTruth: null, obsC: null, obsPad: null, obs: null, pred: null, resid: null, err: null,
    scale: 1, residScale: 1, errScale: 100, rms: 0, rmsErr: 0, corr: 0,
    view: 'obs', revealed: false, running: false, iter: 0, solver: null, optsDirty: true, modelEdited: true,
    lastStep: 0, saved: null,
  };
  const flatSh = new Float32Array(N * N).fill(Math.SQRT1_2);

  let maxElev = 1600, oceanCount = 0, reposeBox = null, reposeAge = 0;
  let fields = null, scaleG = 1, scaleT = 1;
  let terrainDirty = true, fieldsDirty = true, baseDirty = true;
  let topoContourDirty = true, anomContourDirty = true;
  let lastFieldT = -1e9, lastTopoContourT = -1e9;
  let topoMinor = null, topoMajor = null, coastPath = null, anomPaths = null;
  let frameNo = 0, demBusy = false;
  let basemap = null, basemapKey = '', bmToken = 0;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('map'), ctx = canvas.getContext('2d');
  const buf = document.createElement('canvas');
  buf.width = buf.height = N;
  const bctx = buf.getContext('2d');
  const img = bctx.createImageData(N, N);
  const prof = $('profile'), pctx = prof.getContext('2d');
  const cbar = $('colorbar'), cctx = cbar.getContext('2d');
  const fmt = (v, d) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

  let cssVars = {};
  function readVars() {
    const s = getComputedStyle(document.documentElement);
    const v = (k) => s.getPropertyValue(k).trim();
    cssVars = { text: v('--text'), muted: v('--muted'), line: v('--line'), ground: v('--ground'), grav: v('--grav'), mag: v('--mag') };
  }
  readVars();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readVars);

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    for (const c of [canvas, prof, cbar]) {
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
    }
    ovlDirty = true;
    drawColorbar();
  }
  new ResizeObserver(resize).observe(document.body);

  // ---------- Medan ----------
  function updateElevScale() {
    let mx = 0;
    for (let i = 0; i < h.length; i++) if (h[i] > mx) mx = h[i];
    maxElev = Math.max(1000, Math.ceil(mx / 500) * 500);
    drawColorbar();
  }

  function setTerrain(kind) {
    if (inv.on) stopInversion();
    if (kind === 'random') { state.seed = (Math.random() * 1e9) | 0; SB.terrain.random(h, N, state.seed); }
    else if (kind === 'volcano') SB.terrain.volcano(h, N, state.seed);
    else SB.terrain.flat(h);
    water.clear();
    state.loc = null;
    state.overlay = 'off';
    updateLocationUI();
    history.replaceState(null, '', location.pathname);
    updateElevScale();
    terrainDirty = true;
  }

  function applyTool() {
    const r = state.size, sig2 = 2 * (r / 2) * (r / 2), gx = state.gx, gy = state.gy;
    const x0 = Math.max(0, Math.floor(gx - r)), x1 = Math.min(N - 1, Math.ceil(gx + r));
    const y0 = Math.max(0, Math.floor(gy - r)), y1 = Math.min(N - 1, Math.ceil(gy + r));
    const s = state.strength, sign = state.invert ? -1 : 1;
    let tool = state.tool;
    if (tool === 'raise' && state.invert) tool = 'lower';
    else if (tool === 'lower' && state.invert) tool = 'raise';
    const w = water.w;
    if (inv.on && tool === 'water') return;
    const hiLim = inv.on ? inv.zobs - 50 : 6000, loLim = inv.on ? 0 : -6000;
    if (inv.on) { inv.modelEdited = true; inv.running = false; }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        if (d2 > r * r) continue;
        const wt = Math.exp(-d2 / sig2), i = y * N + x;
        if (tool === 'raise') h[i] = Math.min(hiLim, h[i] + 7 * s * wt);
        else if (tool === 'lower') h[i] = Math.max(loLim, h[i] - 7 * s * wt);
        else if (tool === 'smooth') {
          if (x === 0 || y === 0 || x === N - 1 || y === N - 1) continue;
          const avg = (h[i - 1] + h[i + 1] + h[i - N] + h[i + N] + h[i]) / 5;
          h[i] += (avg - h[i]) * Math.min(1, 0.6 * s * wt);
        } else if (tool === 'water') {
          if (!mask[i]) w[i] = Math.max(0, w[i] + sign * 3 * s * wt);
        }
      }
    }
    if (tool !== 'water') {
      terrainDirty = true;
      const b = [Math.max(0, x0 - 6), Math.min(N - 1, x1 + 6), Math.max(0, y0 - 6), Math.min(N - 1, y1 + 6)];
      reposeBox = reposeBox
        ? [Math.min(reposeBox[0], b[0]), Math.max(reposeBox[1], b[1]), Math.min(reposeBox[2], b[2]), Math.max(reposeBox[3], b[3])]
        : b;
    }
  }

  // ---------- Laut ----------
  let coastDirty = true;
  const applySea = () => { if (state.sea && oceanCount) water.applySea(h, queue, oceanCount, state.seaLevel); };
  function updateOcean() {
    oldMask.set(mask);
    oceanCount = state.sea ? SB.terrain.oceanMask(h, N, state.seaLevel, mask, queue) : (mask.fill(0), 0);
    const w = water.w;
    for (let i = 0; i < w.length; i++) {
      if (oldMask[i] !== mask[i]) {
        coastDirty = true;
        if (oldMask[i]) w[i] = 0; // laut surut: kosongkan
      }
    }
    applySea();
  }

  // ---------- Medan potensial ----------
  // Dihitung di grid kasar 128² (rata-rata 2×2), dipadding cermin ke 256² agar FFT tidak melihat
  // loncatan di tepi (domain periodik), lalu bagian tengah dipotong dan di-upsample bilinear ke 256².
  const FN = N / 2, PAD = FN / 2, PN = FN + 2 * PAD;
  const hc = new Float32Array(FN * FN), hp = new Float32Array(PN * PN), hgp = new Float32Array(PN * PN);
  const hgFine = new Float32Array(N * N);

  function coarsen(src, dst) {
    for (let y = 0; y < FN; y++) {
      for (let x = 0; x < FN; x++) {
        const i = 2 * y * N + 2 * x;
        dst[y * FN + x] = 0.25 * (src[i] + src[i + 1] + src[i + N] + src[i + N + 1]);
      }
    }
  }
  const mir = (i) => (i < 0 ? -i - 1 : i >= FN ? 2 * FN - i - 1 : i);
  function mirrorPad(src, dst) {
    for (let y = 0; y < PN; y++) {
      const sy = mir(y - PAD) * FN;
      for (let x = 0; x < PN; x++) dst[y * PN + x] = src[sy + mir(x - PAD)];
    }
  }
  function cropUpsample(src, stride, off) {
    const dst = new Float32Array(N * N);
    const at = (cy, cx) => src[(cy + off) * stride + cx + off];
    for (let y = 0; y < N; y++) {
      let v = (y - 0.5) / 2; v = v < 0 ? 0 : v > FN - 1 ? FN - 1 : v;
      const y0 = Math.min(FN - 2, Math.floor(v)), ty = v - y0;
      for (let x = 0; x < N; x++) {
        let u = (x - 0.5) / 2; u = u < 0 ? 0 : u > FN - 1 ? FN - 1 : u;
        const x0 = Math.min(FN - 2, Math.floor(u)), tx = u - x0;
        const top = at(y0, x0) + (at(y0, x0 + 1) - at(y0, x0)) * tx;
        const bot = at(y0 + 1, x0) + (at(y0 + 1, x0 + 1) - at(y0 + 1, x0)) * tx;
        dst[y * N + x] = top + (bot - top) * ty;
      }
    }
    return dst;
  }

  function maxAbs(f) {
    let m = 0;
    for (let i = 0; i < f.length; i++) { const v = f[i] < 0 ? -f[i] : f[i]; if (v > m) m = v; }
    return m;
  }

  // fast = true saat sedang menggambar: tanpa padding (≈4× lebih cepat). Versi penuh dihitung saat kuas dilepas.
  const hgc = new Float32Array(FN * FN);
  let needFull = false;
  function cropCoarse(src) {
    const dst = new Float32Array(FN * FN);
    for (let y = 0; y < FN; y++) for (let x = 0; x < FN; x++) dst[y * FN + x] = src[(y + PAD) * PN + x + PAD];
    return dst;
  }

  // Δg dari relief basement (grid halus) di bidang ukur tetap; hasil di grid kasar 128².
  function basementGravityC(src, drho) {
    coarsen(src, hc); mirrorPad(hc, hp);
    const c = SB.computeFields(hp, PN, DX * 2, { rho: drho, chi: 0, F: 0, inc: 90, dec: 0, zobs: inv.zobs });
    return { gC: cropCoarse(c.g), gPad: c.g };
  }

  function updateInversionFields(now) {
    const { gC, gPad } = basementGravityC(h, inv.drho);
    const residC = new Float32Array(FN * FN);
    let s = 0;
    for (let i = 0; i < residC.length; i++) { const r = inv.obsC[i] - gC[i]; residC[i] = r; s += r * r; }
    inv.rms = Math.sqrt(s / residC.length);
    inv.pred = cropUpsample(gPad, PN, PAD);
    inv.resid = cropUpsample(residC, FN, 0);
    inv.residScale = SB.render.niceCeil(Math.max(maxAbs(inv.resid), 2 * inv.noise, 0.1));
    if (inv.revealed) {
      const e = new Float32Array(N * N);
      let se = 0, sm = 0, st = 0, smm = 0, stt = 0, smt = 0;
      for (let i = 0; i < e.length; i++) {
        const m = h[i], t = inv.truth[i];
        e[i] = m - t; se += e[i] * e[i];
        sm += m; st += t; smm += m * m; stt += t * t; smt += m * t;
      }
      const n = e.length, cov = smt / n - (sm / n) * (st / n);
      const vm = smm / n - (sm / n) ** 2, vt = stt / n - (st / n) ** 2;
      inv.err = e;
      inv.rmsErr = Math.sqrt(se / n);
      inv.corr = vm > 0 && vt > 0 ? cov / Math.sqrt(vm * vt) : 0;
      inv.errScale = SB.render.niceCeil(Math.max(maxAbs(e), 50));
    }
    fieldsDirty = false;
    lastFieldT = now;
    anomContourDirty = true;
    baseDirty = true;
    updateInvStats();
  }

  function updateFields(now, fast) {
    if (inv.on) { updateInversionFields(now); return; }
    const p = Object.assign({}, params, state.sea ? { sea: state.seaLevel } : {});
    let hgFineReady = false;
    if (oceanCount > 0) {
      // Topografi setara-batuan: kolom air laut setebal w "dipadatkan" menjadi (ρ_laut/ρ)·w batuan.
      const f = RHO_SEA / params.rho;
      for (let i = 0; i < h.length; i++) hgFine[i] = mask[i] ? h[i] + f * (state.seaLevel - h[i]) : h[i];
      hgFineReady = true;
    }
    let c;
    if (fast) {
      coarsen(h, hc);
      if (hgFineReady) coarsen(hgFine, hgc);
      c = SB.computeFields(hc, FN, DX * 2, p, hgFineReady ? hgc : undefined);
      fields = { g: cropUpsample(c.g, FN, 0), T: cropUpsample(c.T, FN, 0), zobs: c.zobs };
    } else {
      coarsen(h, hc); mirrorPad(hc, hp);
      if (hgFineReady) { coarsen(hgFine, hgc); mirrorPad(hgc, hgp); }
      c = SB.computeFields(hp, PN, DX * 2, p, hgFineReady ? hgp : undefined);
      fields = { g: cropUpsample(c.g, PN, PAD), T: cropUpsample(c.T, PN, PAD), zobs: c.zobs };
    }
    needFull = fast;
    scaleG = SB.render.niceCeil(maxAbs(fields.g));
    scaleT = SB.render.niceCeil(maxAbs(fields.T));
    fieldsDirty = false;
    lastFieldT = now;
    anomContourDirty = true;
    if (state.mode !== 'topo') baseDirty = true;
    $('hud-z').textContent = fmt(fields.zobs, 0) + ' m';
  }

  function currentField() {
    if (!fields || state.mode === 'topo') return null;
    return state.mode === 'grav' ? { f: fields.g, s: scaleG, unit: 'mGal' } : { f: fields.T, s: scaleT, unit: 'nT' };
  }

  // Apa yang sedang digambar di peta: kind 'topo' (relief + hillshade) atau 'div' (medan divergen).
  function display() {
    if (inv.on) {
      const v = inv.view;
      if (v === 'model') return { kind: 'topo', arr: h, sh, title: 'Relief basement (model)' };
      if (v === 'truth') return { kind: 'topo', arr: inv.truth, sh: inv.shTruth, title: 'Relief basement (jawaban)' };
      const f = { obs: inv.obs, pred: inv.pred, resid: inv.resid, error: inv.err }[v];
      if (!f) return null;
      const s = v === 'resid' ? inv.residScale : v === 'error' ? inv.errScale : inv.scale;
      const title = { obs: 'Data Δg terukur', pred: 'Δg prediksi model', resid: 'Residu (data − model)', error: 'Galat (model − jawaban)' }[v];
      return { kind: 'div', arr: f, s, unit: v === 'error' ? 'm' : 'mGal', title, sh: flatSh };
    }
    if (state.mode === 'topo') return { kind: 'topo', arr: h, sh, title: 'Elevasi' };
    const cf = currentField();
    if (!cf) return null;
    return { kind: 'div', arr: cf.f, s: cf.s, unit: cf.unit, sh, title: state.mode === 'grav' ? 'Anomali gravitasi Δg' : 'Anomali magnetik ΔT' };
  }
  let dispKind = 'topo';

  // ---------- Gambar ----------
  function drawColorbar() {
    const W = cbar.width, H = cbar.height;
    if (!W) return;
    const d = display();
    const lutArr = !d || d.kind === 'topo' ? SB.render.hypsLUT : SB.render.divLUT;
    for (let x = 0; x < W; x++) {
      const li = Math.round((x / (W - 1)) * 255) * 3;
      cctx.fillStyle = `rgb(${lutArr[li]},${lutArr[li + 1]},${lutArr[li + 2]})`;
      cctx.fillRect(x, 0, 1, H);
    }
    if (!d) return;
    $('lg-title').textContent = d.title;
    if (d.kind === 'topo') {
      $('lg-min').textContent = '0 m';
      $('lg-mid').textContent = fmt(maxElev / 2, 0) + ' m';
      $('lg-max').textContent = fmt(maxElev, 0) + ' m';
    } else {
      const dd = d.s < 10 ? 1 : 0;
      $('lg-min').textContent = fmt(-d.s, dd) + ' ' + d.unit;
      $('lg-mid').textContent = '0';
      $('lg-max').textContent = '+' + fmt(d.s, dd) + ' ' + d.unit;
    }
  }

  // Kontur & garis pantai di-cache di canvas terpisah; digambar ulang hanya bila path berubah.
  const ovl = document.createElement('canvas'), octx = ovl.getContext('2d');
  let ovlDirty = true;
  function drawOverlay() {
    const W = canvas.width, H = canvas.height, dpr = window.devicePixelRatio || 1;
    if (ovl.width !== W || ovl.height !== H) { ovl.width = W; ovl.height = H; }
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, W, H);
    const s = W / N, px = dpr / s, c = octx;
    c.setTransform(s, 0, 0, H / N, 0, 0);
    c.setLineDash([]);
    if (state.contours) {
      if (dispKind === 'topo' && topoMinor) {
        c.strokeStyle = 'rgba(45,28,12,0.32)'; c.lineWidth = 0.7 * px; c.stroke(topoMinor.pos);
        c.strokeStyle = 'rgba(45,28,12,0.62)'; c.lineWidth = 1.4 * px; c.stroke(topoMajor.pos);
        c.strokeStyle = 'rgba(12,40,80,0.28)'; c.lineWidth = 0.7 * px; c.stroke(topoMinor.neg);
        c.strokeStyle = 'rgba(12,40,80,0.45)'; c.lineWidth = 1.2 * px; c.stroke(topoMajor.neg);
      } else if (dispKind === 'div' && anomPaths) {
        c.strokeStyle = 'rgba(20,20,20,0.5)'; c.lineWidth = 0.9 * px;
        c.stroke(anomPaths.pos);
        c.setLineDash([4 * px, 3 * px]); c.stroke(anomPaths.neg);
        c.setLineDash([]); c.lineWidth = 1.6 * px; c.strokeStyle = 'rgba(20,20,20,0.7)'; c.stroke(anomPaths.zero);
      }
    }
    if (!inv.on && state.sea && oceanCount > 0 && coastPath) {
      c.strokeStyle = dispKind === 'topo' ? 'rgba(255,255,255,0.9)' : 'rgba(10,40,90,0.9)';
      c.lineWidth = 1.5 * px; c.stroke(coastPath);
    }
    ovlDirty = false;
  }

  function drawMap() {
    const W = canvas.width, H = canvas.height, dpr = window.devicePixelRatio || 1;
    SB.render.composite(img.data, base, water.w, dispKind === 'topo' ? 1 : 0.3);
    bctx.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(buf, 0, 0, W, H);

    // Peta asli: ditumpuk transparan, atau dibelah (kiri sandbox, kanan peta asli).
    const showBm = !inv.on && basemap && state.loc && state.overlay !== 'off';
    const splitX = Math.round(state.split * W);
    if (showBm) {
      if (state.overlay === 'blend') {
        ctx.globalAlpha = state.ovOpacity;
        ctx.drawImage(basemap.canvas, 0, 0, W, H);
        ctx.globalAlpha = 1;
      } else {
        const sx = (splitX / W) * basemap.canvas.width;
        ctx.drawImage(basemap.canvas, sx, 0, basemap.canvas.width - sx, basemap.canvas.height, splitX, 0, W - splitX, H);
      }
    }

    if (ovlDirty) drawOverlay();
    ctx.drawImage(ovl, 0, 0);

    if (showBm && state.overlay === 'split') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(splitX - 2 * dpr, 0, 4 * dpr, H);
      ctx.fillStyle = '#fff'; ctx.fillRect(splitX - 1 * dpr, 0, 2 * dpr, H);
    }

    const s = W / N, px = dpr / s;
    ctx.setTransform(s, 0, 0, H / N, 0, 0);

    // Garis profil
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2 * px;
    ctx.beginPath(); ctx.moveTo(0, state.row + 0.5); ctx.lineTo(N, state.row + 0.5); ctx.stroke();
    ctx.setLineDash([]);

    // Kuas
    if (state.hover || state.painting) {
      ctx.beginPath();
      ctx.arc(state.gx + 0.5, state.gy + 0.5, state.size, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 3 * px; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.4 * px; ctx.stroke();
    }
  }

  // Profil mode inversi: relief basement (model, dan jawaban bila sudah diungkap) + Δg data vs model.
  function drawProfileInv() {
    const W = prof.width, H = prof.height, dpr = window.devicePixelRatio || 1;
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, W, H);
    const pl = 52 * dpr, pr = 14 * dpr, pt = 10 * dpr, pb = 24 * dpr;
    const pw = W - pl - pr, ph = H - pt - pb, o = state.row * N, zmax = inv.zobs, zmin = 0;
    const X = (x) => pl + ((x + 0.5) / N) * pw;
    const Y = (z) => pt + (ph * (zmax - z)) / (zmax - zmin);

    pctx.font = `${11 * dpr}px system-ui, sans-serif`;
    pctx.fillStyle = cssVars.muted; pctx.strokeStyle = cssVars.line; pctx.lineWidth = dpr;
    pctx.textAlign = 'right'; pctx.textBaseline = 'middle';
    for (const z of [0, 1250, 2500]) {
      const yy = Y(z);
      pctx.beginPath(); pctx.moveTo(pl, yy); pctx.lineTo(W - pr, yy); pctx.stroke();
      pctx.fillText(fmt(inv.zobs - z, 0) + ' m', pl - 6 * dpr, yy);   // label = kedalaman dari permukaan
    }
    pctx.textAlign = 'center'; pctx.textBaseline = 'top';
    for (let km = 0; km <= SIZE_KM; km += 5) pctx.fillText(km + ' km', pl + (km / SIZE_KM) * pw, H - pb + 6 * dpr);

    // Sedimen (atas) dan basement model (bawah)
    pctx.fillStyle = 'rgba(214,190,120,0.35)';
    pctx.fillRect(pl, Y(zmax), pw, Y(zmin) - Y(zmax));
    pctx.beginPath(); pctx.moveTo(X(0), Y(zmin));
    for (let x = 0; x < N; x++) pctx.lineTo(X(x), Y(h[o + x]));
    pctx.lineTo(X(N - 1), Y(zmin)); pctx.closePath();
    pctx.fillStyle = cssVars.ground; pctx.fill();
    if (inv.revealed) {
      pctx.setLineDash([5 * dpr, 4 * dpr]); pctx.strokeStyle = cssVars.text; pctx.lineWidth = 1.6 * dpr;
      pctx.beginPath();
      for (let x = 0; x < N; x++) { const yy = Y(inv.truth[o + x]); if (x === 0) pctx.moveTo(X(x), yy); else pctx.lineTo(X(x), yy); }
      pctx.stroke(); pctx.setLineDash([]);
    }

    // Δg: data (titik) dan prediksi model (garis), skala sama
    const mid = pt + ph * 0.3, amp = ph * 0.27, s = inv.scale;
    pctx.fillStyle = cssVars.grav;
    for (let x = 1; x < N; x += 4) {
      pctx.beginPath(); pctx.arc(X(x), mid - (inv.obs[o + x] / s) * amp, 1.6 * dpr, 0, Math.PI * 2); pctx.fill();
    }
    if (inv.pred) {
      pctx.beginPath();
      for (let x = 0; x < N; x++) { const yy = mid - (inv.pred[o + x] / s) * amp; if (x === 0) pctx.moveTo(X(x), yy); else pctx.lineTo(X(x), yy); }
      pctx.strokeStyle = cssVars.mag; pctx.lineWidth = 2 * dpr; pctx.stroke();
    }
  }

  function drawProfile() {
    const W = prof.width, H = prof.height, dpr = window.devicePixelRatio || 1;
    if (!W) return;
    if (inv.on) { drawProfileInv(); return; }
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, W, H);
    const pl = 52 * dpr, pr = 14 * dpr, pt = 10 * dpr, pb = 24 * dpr;
    const pw = W - pl - pr, ph = H - pt - pb, o = state.row * N;
    let zmin = 0, zmax = 400;
    for (let x = 0; x < N; x++) {
      zmin = Math.min(zmin, h[o + x]);
      zmax = Math.max(zmax, h[o + x] + water.w[o + x]);
    }
    if (state.sea) zmax = Math.max(zmax, state.seaLevel);
    zmin = Math.floor(zmin / 200) * 200;
    zmax = Math.ceil((zmax + (zmax - zmin) * 0.08) / 200) * 200;
    const X = (x) => pl + ((x + 0.5) / N) * pw;
    const Y = (z) => pt + (ph * (zmax - z)) / (zmax - zmin);

    pctx.font = `${11 * dpr}px system-ui, sans-serif`;
    pctx.fillStyle = cssVars.muted; pctx.strokeStyle = cssVars.line; pctx.lineWidth = dpr;
    pctx.textAlign = 'right'; pctx.textBaseline = 'middle';
    for (let k = 0; k <= 2; k++) {
      const z = zmin + ((zmax - zmin) * k) / 2, yy = Y(z);
      pctx.beginPath(); pctx.moveTo(pl, yy); pctx.lineTo(W - pr, yy); pctx.stroke();
      pctx.fillText(fmt(z, 0) + ' m', pl - 6 * dpr, yy);
    }
    pctx.textAlign = 'center'; pctx.textBaseline = 'top';
    for (let km = 0; km <= SIZE_KM; km += 5) pctx.fillText(km + ' km', pl + (km / SIZE_KM) * pw, H - pb + 6 * dpr);

    // Air (di bawah) lalu tanah
    pctx.beginPath(); pctx.moveTo(X(0), Y(zmin));
    for (let x = 0; x < N; x++) pctx.lineTo(X(x), Y(h[o + x] + water.w[o + x]));
    pctx.lineTo(X(N - 1), Y(zmin)); pctx.closePath();
    pctx.fillStyle = 'rgba(70,140,215,0.75)'; pctx.fill();
    pctx.beginPath(); pctx.moveTo(X(0), Y(zmin));
    for (let x = 0; x < N; x++) pctx.lineTo(X(x), Y(h[o + x]));
    pctx.lineTo(X(N - 1), Y(zmin)); pctx.closePath();
    pctx.fillStyle = cssVars.ground; pctx.fill();

    if (state.sea && oceanCount > 0) {
      pctx.setLineDash([5 * dpr, 4 * dpr]); pctx.strokeStyle = 'rgba(40,110,200,0.9)'; pctx.lineWidth = 1.2 * dpr;
      pctx.beginPath(); pctx.moveTo(pl, Y(state.seaLevel)); pctx.lineTo(W - pr, Y(state.seaLevel)); pctx.stroke();
      pctx.setLineDash([]);
    }

    if (fields) {
      const mid = pt + ph / 2, amp = (ph / 2) * 0.92;
      const line = (f, s, color) => {
        pctx.beginPath();
        for (let x = 0; x < N; x++) {
          const yy = mid - (f[o + x] / s) * amp;
          if (x === 0) pctx.moveTo(X(x), yy); else pctx.lineTo(X(x), yy);
        }
        pctx.strokeStyle = color; pctx.lineWidth = 2 * dpr; pctx.stroke();
      };
      line(fields.g, scaleG, cssVars.grav);
      line(fields.T, scaleT, cssVars.mag);
    }
  }

  function cellLatLon(x, y) {
    const L = state.loc, half = SIZE_KM * 500;
    const north = half - (y + 0.5) * DX, east = (x + 0.5) * DX - half;
    return {
      lat: L.lat + north / SB.dem.M_PER_DEG,
      lon: L.lon + east / (SB.dem.M_PER_DEG * Math.cos((L.lat * Math.PI) / 180)),
    };
  }

  function updateReadout() {
    const x = Math.min(N - 1, Math.max(0, Math.round(state.gx)));
    const y = Math.min(N - 1, Math.max(0, Math.round(state.gy)));
    const i = y * N + x;
    if (state.loc) {
      const p = cellLatLon(x, y);
      $('ro-pos-k').textContent = 'Lintang, bujur';
      $('ro-pos').textContent = `${fmt(p.lat, 4)}°, ${fmt(p.lon, 4)}°`;
    } else {
      $('ro-pos-k').textContent = 'Posisi (x, y)';
      $('ro-pos').textContent = `${fmt(((x + 0.5) * DX) / 1000, 2)} , ${fmt(((N - y - 0.5) * DX) / 1000, 2)} km`;
    }
    if (inv.on) {
      $('ro-h-k').textContent = 'Kedalaman basement';
      $('ro-w-k').textContent = 'Residu';
      $('ro-g-k').textContent = 'Δg data';
      $('ro-t-k').textContent = 'Δg model';
      $('ro-vol-k').textContent = inv.revealed ? 'Kedalaman sebenarnya' : '';
      $('ro-h').textContent = fmt(inv.zobs - h[i], 0) + ' m';
      $('ro-w').textContent = inv.resid ? fmt(inv.resid[i], 2) + ' mGal' : '…';
      $('ro-g').textContent = fmt(inv.obs[i], 2) + ' mGal';
      $('ro-t').textContent = inv.pred ? fmt(inv.pred[i], 2) + ' mGal' : '…';
      $('ro-vol').textContent = inv.revealed ? fmt(inv.zobs - inv.truth[i], 0) + ' m' : '';
    } else {
      $('ro-h-k').textContent = 'Elevasi';
      $('ro-w-k').textContent = 'Kedalaman air';
      $('ro-g-k').textContent = 'Δg';
      $('ro-t-k').textContent = 'ΔT';
      $('ro-vol-k').textContent = 'Volume air';
      $('ro-h').textContent = fmt(h[i], 0) + ' m';
      $('ro-w').textContent = mask[i] ? `laut, ${fmt(water.w[i], 0)} m` : water.w[i] > 0.3 ? fmt(water.w[i], 1) + ' m' : '–';
      $('ro-g').textContent = fields ? fmt(fields.g[i], 2) + ' mGal' : '…';
      $('ro-t').textContent = fields ? fmt(fields.T[i], 1) + ' nT' : '…';
      $('ro-vol').textContent = fmt(water.volume(mask) / 1e6, 1) + ' juta m³';
    }
    $('profile-y').textContent = state.loc
      ? `lintang ${fmt(cellLatLon(0, state.row).lat, 4)}°`
      : `y = ${fmt(((N - state.row - 0.5) * DX) / 1000, 2)} km`;
    if (inv.on) {
      $('pk-ground').textContent = 'Basement model';
      $('pk-water').textContent = inv.revealed ? 'Jawaban (garis putus)' : 'Sedimen';
      $('pk-g').textContent = `Δg data (±${fmt(inv.scale, 1)} mGal)`;
      $('pk-t').textContent = 'Δg model';
    } else {
      $('pk-ground').textContent = 'Tanah';
      $('pk-water').textContent = 'Air';
      $('pk-g').textContent = `Δg (±${fmt(scaleG, scaleG < 10 ? 1 : 0)} mGal)`;
      $('pk-t').textContent = `ΔT (±${fmt(scaleT, scaleT < 10 ? 1 : 0)} nT)`;
    }
  }

  // ---------- Loop ----------
  function frame(now) {
    if (state.painting) applyTool();
    // Longsor hanya di sekitar area yang baru diubah dan paling lama ~2 detik setelah kuas dilepas,
    // supaya tebing asli DEM yang memang > 35° tidak terus-menerus runtuh.
    if (state.painting) reposeAge = 0;
    if (inv.on && inv.running && now - inv.lastStep > 60) { inv.lastStep = now; invStep(); }
    if (state.repose && reposeBox && !inv.on) {
      const moved = SB.terrain.relax(h, N, TALUS, 0.2, relaxTmp, reposeBox);
      if (moved > 0.05) terrainDirty = true;
      if (!state.painting && (moved <= 0.05 || ++reposeAge > 120)) reposeBox = null;
    }
    if (state.rain) { const w = water.w; for (let i = 0; i < w.length; i++) w[i] += 0.02; }
    for (let k = 0; k < 3; k++) {
      water.step(h, 2.0, 9.81, 0.995, state.sea ? mask : null);
      applySea();
    }
    water.evaporate(0.002);
    applySea();

    if (terrainDirty) {
      terrainDirty = false;
      SB.render.shade(h, N, DX, 3, sh);
      updateOcean();
      baseDirty = true; topoContourDirty = true; fieldsDirty = true;
    }
    if (needFull && !state.painting && !reposeBox) fieldsDirty = true;
    if (fieldsDirty && now - lastFieldT > (state.painting ? 400 : 90)) {
      updateFields(now, state.painting || !!reposeBox);
      drawColorbar();
    }
    const disp = display();
    if (disp && disp.kind !== dispKind) { dispKind = disp.kind; ovlDirty = true; topoContourDirty = anomContourDirty = true; }
    if (baseDirty && disp) {
      if (disp.kind === 'topo') SB.render.buildBase(base, 'topo', disp.arr, disp.sh, null, 1, maxElev);
      else SB.render.buildBase(base, 'div', h, disp.sh, disp.arr, disp.s, maxElev);
      baseDirty = false;
    }
    if (topoContourDirty && now - lastTopoContourT > (state.painting ? 300 : 120)) {
      if (state.contours && disp && disp.kind === 'topo') {
        const minor = maxElev > 2500 ? 200 : 100;
        topoMinor = SB.render.contours(disp.arr, N, minor, 5);
        topoMajor = SB.render.contours(disp.arr, N, minor * 5, 0);
      }
      if (coastDirty && state.sea && oceanCount > 0) {
        coastDirty = false;
        // Garis pantai = batas mask laut (±1), dihaluskan 3×3 agar tidak bergerigi.
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            let s = 0, c = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const yy = y + dy;
              if (yy < 0 || yy >= N) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx;
                if (xx < 0 || xx >= N) continue;
                s += mask[yy * N + xx] ? -1 : 1; c++;
              }
            }
            hgFine[y * N + x] = s / c;
          }
        }
        coastPath = SB.render.contours(hgFine, N, 1e9, 0).zero;
      }
      topoContourDirty = false; lastTopoContourT = now; ovlDirty = true;
    }
    if (state.contours && disp && disp.kind === 'div' && anomContourDirty) {
      anomPaths = SB.render.contours(disp.arr, N, SB.render.niceStep((2 * disp.s) / 12), 0);
      anomContourDirty = false; ovlDirty = true;
    }

    drawMap();
    drawProfile();
    if (frameNo++ % 4 === 0) updateReadout();
    requestAnimationFrame(frame);
  }

  // ---------- DEM & lokasi ----------
  function setStatus(msg, kind) {
    const el = $('dem-status');
    el.textContent = msg;
    el.dataset.kind = kind || '';
  }

  function syncParamInputs() {
    document.querySelectorAll('#params input').forEach((el) => { el.value = params[el.name]; });
  }

  function updateLocationUI() {
    $('hud-loc').textContent = state.loc ? state.loc.name : 'Medan buatan';
    updateOverlayUI();
  }

  // ---------- Peta asli ----------
  function updateOverlayUI() {
    const has = !!state.loc;
    document.querySelectorAll('#overlay button').forEach((b) => {
      b.classList.toggle('on', b.dataset.ov === state.overlay);
      b.setAttribute('aria-pressed', b.dataset.ov === state.overlay);
      b.disabled = !has && b.dataset.ov !== 'off';
    });
    $('basemap-src').disabled = !has;
    $('ov').disabled = !has || state.overlay === 'off';
    $('ov-label').textContent = state.overlay === 'split' ? 'Posisi garis belah' : 'Kepekatan';
    $('ov').value = Math.round((state.overlay === 'split' ? state.split : state.ovOpacity) * 100);
    $('o-ov').textContent = $('ov').value + '%';
    const show = has && state.overlay !== 'off' && basemap;
    $('map-attr').textContent = show ? basemap.attr : '';
    $('map-attr').hidden = !show;
    if (!has) $('bm-status').textContent = 'Muat DEM lokasi nyata dulu untuk membandingkan dengan peta aslinya.';
  }

  async function ensureBasemap() {
    if (!state.loc || state.overlay === 'off') { updateOverlayUI(); return; }
    const key = `${state.bmSrc}:${state.loc.lat}:${state.loc.lon}`;
    if (key === basemapKey && basemap) { updateOverlayUI(); return; }
    const token = ++bmToken;
    basemap = null; basemapKey = key;
    updateOverlayUI();
    $('bm-status').textContent = 'Mengunduh peta…';
    try {
      const r = await SB.basemap.load(state.bmSrc, state.loc.lat, state.loc.lon, SIZE_KM * 1000, 1024,
        (k, t) => { if (token === bmToken) $('bm-status').textContent = `Mengunduh peta ${k}/${t}…`; });
      if (token !== bmToken) return;
      basemap = r;
      $('bm-status').textContent = r.failed ? `${r.failed} tile gagal dimuat.` : '';
    } catch (e) {
      if (token !== bmToken) return;
      basemapKey = '';
      $('bm-status').textContent = `Gagal memuat peta (${e.message}).`;
    }
    updateOverlayUI();
  }

  document.querySelectorAll('#overlay button').forEach((b) => b.addEventListener('click', () => {
    state.overlay = b.dataset.ov;
    ensureBasemap();
  }));
  $('basemap-src').addEventListener('change', (e) => { state.bmSrc = e.target.value; ensureBasemap(); });
  $('ov').addEventListener('input', (e) => {
    const v = +e.target.value / 100;
    if (state.overlay === 'split') state.split = v; else state.ovOpacity = v;
    $('o-ov').textContent = e.target.value + '%';
  });

  async function loadDEM(lat, lon, name) {
    if (demBusy) return;
    if (!(lat >= -85 && lat <= 85 && lon >= -180 && lon <= 180)) {
      setStatus('Koordinat tidak valid. Lintang −85…85, bujur −180…180.', 'error');
      return;
    }
    demBusy = true;
    $('btn-dem').disabled = true;
    setStatus('Mengunduh data elevasi…', 'busy');
    try {
      const dem = await SB.dem.load(lat, lon, SIZE_KM * 1000, N, (k, t) => setStatus(`Mengunduh tile ${k}/${t}…`, 'busy'));
      if (inv.on) stopInversion();
      h.set(dem);
      water.clear();
      state.loc = { name: name || `${fmt(lat, 3)}°, ${fmt(lon, 3)}°`, lat, lon };
      let geo = '';
      if (state.autoGeo) {
        const g = SB.dem.dipole(lat, lon);
        params.inc = Math.round(g.inc * 10) / 10;
        params.dec = Math.round(g.dec * 10) / 10;
        syncParamInputs();
        geo = ` I ≈ ${fmt(params.inc, 1)}°, D ≈ ${fmt(params.dec, 1)}° (dipol miring).`;
      }
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < h.length; i++) { if (h[i] < lo) lo = h[i]; if (h[i] > hi) hi = h[i]; }
      updateElevScale();
      updateLocationUI();
      ensureBasemap();
      terrainDirty = true;
      history.replaceState(null, '', `#lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`);
      setStatus(`${state.loc.name}: elevasi ${fmt(lo, 0)} sampai ${fmt(hi, 0)} m.${geo}`, 'ok');
    } catch (e) {
      setStatus(`Gagal memuat DEM (${e.message}). Periksa koneksi internet.`, 'error');
    } finally {
      demBusy = false;
      $('btn-dem').disabled = false;
    }
  }

  $('loc-preset').addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    if (!opt || !opt.value) return;
    const [lat, lon] = opt.value.split(',').map(Number);
    $('lat').value = lat; $('lon').value = lon;
    loadDEM(lat, lon, opt.textContent);
  });
  $('btn-dem').addEventListener('click', () => {
    const lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
    const match = [...$('loc-preset').options].find((o) => o.value === `${lat},${lon}`);
    loadDEM(lat, lon, match ? match.textContent : null);
  });
  for (const id of ['lat', 'lon']) {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-dem').click(); });
  }

  // ---------- Tantangan inversi ----------
  const invOpts = () => ({ drho: inv.drho, d: inv.zobs - inv.zref, lambdaMin: inv.lambda });

  function startInversion() {
    if (!inv.on) {
      inv.saved = { h: Float32Array.from(h), maxElev, sea: state.sea, overlay: state.overlay, mode: state.mode, repose: state.repose };
    }
    const pick = $('inv-scn').value;
    const kinds = Object.keys(SB.inversion.SCENARIOS);
    inv.kind = pick === 'random' ? kinds[(Math.random() * kinds.length) | 0] : pick;
    inv.seed = (Math.random() * 1e9) | 0;
    inv.noise = +$('inv-noise').value / 100;
    inv.truth = SB.inversion.generate(inv.kind, N, inv.seed);
    let m = 0;
    for (let i = 0; i < N * N; i++) m += inv.truth[i];
    inv.zref = m / (N * N);

    // Data "terukur": Δg dari basement sebenarnya (Δρ sebenarnya) + derau Gaussian, di grid 128² (stasiun tiap 156 m).
    const { gC } = basementGravityC(inv.truth, inv.drhoTrue);
    SB.inversion.addNoise(gC, inv.noise, inv.seed);
    inv.obsC = gC;
    inv.obsPad = new Float32Array(PN * PN); mirrorPad(gC, inv.obsPad);
    inv.obs = cropUpsample(gC, FN, 0);
    inv.scale = SB.render.niceCeil(maxAbs(inv.obs));

    inv.on = true; inv.revealed = false; inv.running = false; inv.iter = 0;
    inv.solver = null; inv.optsDirty = true; inv.modelEdited = true;
    inv.err = null; inv.view = 'obs';
    h.fill(inv.zref);
    water.clear();
    state.sea = false; state.overlay = 'off';
    maxElev = inv.zobs;
    terrainDirty = true; fieldsDirty = true; baseDirty = true; ovlDirty = true;
    $('inv-status').textContent =
      `Δρ basement − sedimen sebenarnya ${inv.drhoTrue} kg/m³ dan kedalaman rata-rata basement ` +
      `${fmt(inv.zobs - inv.zref, 0)} m dianggap diketahui (misalnya dari data sumur).`;
    updateInvUI();
    drawColorbar();
  }

  function stopInversion() {
    if (!inv.on) return;
    inv.on = false; inv.running = false;
    const s = inv.saved;
    if (s) {
      h.set(s.h); maxElev = s.maxElev; state.sea = s.sea; state.overlay = s.overlay;
    }
    terrainDirty = true; fieldsDirty = true; baseDirty = true; ovlDirty = true;
    updateInvUI();
    updateOverlayUI();
    drawColorbar();
  }

  // Satu iterasi Parker–Oldenburg di grid kasar terpadding, lalu tulis balik ke h (grid halus).
  function invStep() {
    if (!inv.solver) { inv.solver = SB.parkerOldenburg(inv.obsPad, PN, DX * 2, invOpts()); inv.optsDirty = false; }
    if (inv.optsDirty) { inv.solver.setOptions(invOpts()); inv.optsDirty = false; }
    if (inv.modelEdited) {
      // Mulai dari model saat ini (hasil kuas atau iterasi sebelumnya).
      for (let i = 0; i < N * N; i++) hgFine[i] = h[i] - inv.zref;
      coarsen(hgFine, hc); mirrorPad(hc, inv.solver.h);
      inv.modelEdited = false;
    }
    const change = inv.solver.iterate();
    inv.iter++;
    const up = cropUpsample(inv.solver.h, PN, PAD);
    const hi = inv.zobs - 50;
    for (let i = 0; i < N * N; i++) h[i] = Math.max(0, Math.min(hi, inv.zref + up[i]));
    terrainDirty = true;
    if (change < 0.5 || inv.iter >= 40) {
      inv.running = false;
      $('inv-status').textContent = `Inversi berhenti setelah ${inv.iter} iterasi (perubahan terakhir ${fmt(change, 1)} m).`;
    } else {
      $('inv-status').textContent = `Iterasi ${inv.iter}: perubahan model ${fmt(change, 1)} m…`;
    }
    updateInvUI();
  }

  function updateInvStats() {
    if (!inv.on) return;
    $('inv-rms').textContent = fmt(inv.rms, 2) + ' mGal';
    $('inv-sig').textContent = fmt(inv.noise, 2) + ' mGal';
    $('inv-iter').textContent = String(inv.iter);
    const fit = inv.noise > 0 ? inv.rms / inv.noise : null;
    $('inv-fit').textContent = fit === null ? '–' : fit < 1.2 ? 'sesuai derau ✓' : fit < 3 ? 'mendekati' : 'belum cocok';
    if (inv.revealed) {
      $('inv-err').textContent = `${fmt(inv.rmsErr, 0)} m · r = ${fmt(inv.corr, 2)}`;
    }
  }

  function updateInvUI() {
    $('inv-setup').hidden = inv.on;
    $('inv-play').hidden = !inv.on;
    $('inv-view2').hidden = !inv.revealed;
    $('inv-err-k').hidden = $('inv-err').hidden = !inv.revealed;
    document.querySelectorAll('#inv-view button, #inv-view2 button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === inv.view);
      b.setAttribute('aria-pressed', b.dataset.v === inv.view);
    });
    $('btn-inv-auto').textContent = inv.running ? 'Jeda' : 'Inversi otomatis';
    $('btn-inv-reveal').disabled = inv.revealed;
    document.querySelectorAll('#mode button').forEach((b) => { b.disabled = inv.on; });
    $('hud-mode').textContent = inv.on ? `Inversi · ${SB.inversion.SCENARIOS[inv.kind].name.split(' (')[0]}` :
      { topo: 'Topografi', grav: 'Gravitasi', mag: 'Magnetik' }[state.mode];
    $('hud-loc').textContent = inv.on ? 'Basement tersembunyi' : state.loc ? state.loc.name : 'Medan buatan';
    $('hud').classList.toggle('show-z', !inv.on && state.mode !== 'topo');
    updateInvStats();
  }

  function setInvView(v) {
    inv.view = v;
    baseDirty = true; topoContourDirty = true; anomContourDirty = true; ovlDirty = true;
    updateInvUI();
    drawColorbar();
  }

  $('btn-inv-start').addEventListener('click', startInversion);
  $('btn-inv-exit').addEventListener('click', stopInversion);
  $('btn-inv-auto').addEventListener('click', () => { inv.running = !inv.running; updateInvUI(); });
  $('btn-inv-reset').addEventListener('click', () => {
    inv.running = false; inv.iter = 0; inv.modelEdited = true;
    h.fill(inv.zref); terrainDirty = true;
    $('inv-status').textContent = 'Model dikembalikan ke basement datar.';
    updateInvUI();
  });
  $('btn-inv-reveal').addEventListener('click', () => {
    inv.revealed = true;
    inv.shTruth = new Float32Array(N * N);
    SB.render.shade(inv.truth, N, DX, 3, inv.shTruth);
    fieldsDirty = true;
    setInvView('error');
    $('inv-status').textContent = `Jawaban: ${SB.inversion.SCENARIOS[inv.kind].name}. Galat dihitung terhadap relief sebenarnya.`;
  });
  document.querySelectorAll('#inv-view button, #inv-view2 button').forEach((b) =>
    b.addEventListener('click', () => setInvView(b.dataset.v)));
  bindRange('inv-noise', (v) => fmt(v / 100, 2) + ' mGal', () => {});
  bindRange('inv-drho', (v) => v + ' kg/m³', (v) => { inv.drho = v; inv.optsDirty = true; fieldsDirty = true; });
  bindRange('inv-lam', (v) => fmt(v / 1000, 2) + ' km', (v) => { inv.lambda = v; inv.optsDirty = true; });

  // ---------- Interaksi ----------
  function toGrid(e) {
    const r = canvas.getBoundingClientRect();
    state.gx = ((e.clientX - r.left) / r.width) * N - 0.5;
    state.gy = ((e.clientY - r.top) / r.height) * N - 0.5;
    state.row = Math.min(N - 1, Math.max(0, Math.round(state.gy)));
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.painting = true;
    state.invert = e.button === 2 || e.shiftKey || e.altKey;
    toGrid(e);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => { state.hover = true; toGrid(e); });
  const stop = () => { state.painting = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', () => { state.hover = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function setMode(m) {
    state.mode = m;
    document.querySelectorAll('#mode button').forEach((b) => {
      b.classList.toggle('on', b.dataset.mode === m);
      b.setAttribute('aria-pressed', b.dataset.mode === m);
    });
    $('hud-mode').textContent = { topo: 'Topografi', grav: 'Gravitasi', mag: 'Magnetik' }[m];
    $('hud').classList.toggle('show-z', m !== 'topo');
    baseDirty = true; anomContourDirty = true; topoContourDirty = true; ovlDirty = true;
    drawColorbar();
  }
  function setTool(t) {
    state.tool = t;
    document.querySelectorAll('#tools button').forEach((b) => {
      b.classList.toggle('on', b.dataset.tool === t);
      b.setAttribute('aria-pressed', b.dataset.tool === t);
    });
  }
  document.querySelectorAll('#mode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('#tools button').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

  function bindRange(id, fmtFn, apply) {
    const el = $(id), out = $('o-' + id);
    const upd = () => { const v = +el.value; apply(v); out.textContent = fmtFn(v); };
    el.addEventListener('input', upd); upd();
  }
  bindRange('size', (v) => fmt((v * 2 * DX) / 1000, 1) + ' km', (v) => { state.size = v; });
  bindRange('strength', (v) => v + '%', (v) => { state.strength = v / 100; });
  bindRange('sea', (v) => (v > 0 ? '+' : '') + fmt(v, 0) + ' m', (v) => { state.seaLevel = v; terrainDirty = true; });

  function bindCheck(id, apply) {
    const el = $(id);
    el.addEventListener('change', () => apply(el.checked));
    apply(el.checked);
  }
  bindCheck('chk-contours', (v) => { state.contours = v; topoContourDirty = anomContourDirty = ovlDirty = true; });
  bindCheck('chk-rain', (v) => { state.rain = v; });
  bindCheck('chk-repose', (v) => { state.repose = v; });
  bindCheck('chk-geo', (v) => { state.autoGeo = v; });
  bindCheck('chk-sea', (v) => { state.sea = v; $('sea').disabled = !v; terrainDirty = ovlDirty = true; });

  document.querySelectorAll('[data-terrain]').forEach((b) => b.addEventListener('click', () => setTerrain(b.dataset.terrain)));
  $('btn-dry').addEventListener('click', () => { water.clear(); applySea(); });

  document.querySelectorAll('#params input').forEach((el) => {
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      if (Number.isFinite(v)) { params[el.name] = v; fieldsDirty = true; }
    });
  });
  syncParamInputs();
  $('btn-jatim').addEventListener('click', () => {
    Object.assign(params, { inc: -32, dec: 1, F: 44800 });
    syncParamInputs();
    fieldsDirty = true;
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    const tools = { 1: 'raise', 2: 'lower', 3: 'smooth', 4: 'water' };
    if (tools[e.key]) setTool(tools[e.key]);
    else if (inv.on && 'tTgGmM'.includes(e.key)) return;
    else if (e.key === 't' || e.key === 'T') setMode('topo');
    else if (e.key === 'g' || e.key === 'G') setMode('grav');
    else if (e.key === 'm' || e.key === 'M') setMode('mag');
    else if (e.key === 'r' || e.key === 'R') { const c = $('chk-rain'); c.checked = !c.checked; state.rain = c.checked; }
  });

  // ---------- Mulai ----------
  SB.terrain.random(h, N, state.seed);
  updateElevScale();
  updateLocationUI();
  resize();
  setMode('topo');
  setTool('raise');
  requestAnimationFrame(frame);

  // Tautan berbagi: #lat=-7.9420&lon=112.9530
  const hp0 = new URLSearchParams(location.hash.slice(1));
  if (hp0.has('lat') && hp0.has('lon')) {
    const lat = parseFloat(hp0.get('lat')), lon = parseFloat(hp0.get('lon'));
    $('lat').value = lat; $('lon').value = lon;
    const match = [...$('loc-preset').options].find((o) => o.value === `${lat},${lon}`);
    loadDEM(lat, lon, match ? match.textContent : null);
  }

  SB.debug = { h, water, params, state, mask, inv, invStep, updateFields, frame, get fields() { return fields; }, get oceanCount() { return oceanCount; }, N, DX, loadDEM };
})(window.SB = window.SB || {});
