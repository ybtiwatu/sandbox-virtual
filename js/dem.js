// Memuat DEM nyata dari AWS Terrain Tiles (format Terrarium, tanpa API key) dan
// memperkirakan arah medan geomagnet dari koordinat dengan model dipol miring.
//
// Terrarium: elevasi (m) = R·256 + G + B/256 − 32768. Sumber: SRTM, GMTED, ETOPO1, dll.
(function (SB) {
  'use strict';

  const Z = 12, TILE = 256;
  const tileURL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const M_PER_DEG = 111320;

  function merc(lat, lon, z) {
    const s = TILE * Math.pow(2, z), r = (lat * Math.PI) / 180;
    return {
      x: ((lon + 180) / 360) * s,
      y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s,
    };
  }

  async function fetchTile(z, x, y) {
    const res = await fetch(tileURL(z, x, y));
    if (!res.ok) throw new Error(`tile ${z}/${x}/${y}: HTTP ${res.status}`);
    const bmp = await createImageBitmap(await res.blob());
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, TILE, TILE).data;
    const e = new Float32Array(TILE * TILE);
    for (let i = 0; i < e.length; i++) e[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768;
    return e;
  }

  // Mosaik tile di zoom z yang menutup kotak [latS..latN] × [lonW..lonE]; mengembalikan sampler.
  async function mosaic(z, latN, latS, lonW, lonE, tick) {
    const tl = merc(latN, lonW, z), br = merc(latS, lonE, z);
    const tx0 = Math.floor(tl.x / TILE), tx1 = Math.floor(br.x / TILE);
    const ty0 = Math.floor(tl.y / TILE), ty1 = Math.floor(br.y / TILE);
    const nx = tx1 - tx0 + 1, ny = ty1 - ty0 + 1;
    if (nx * ny > 25) throw new Error(SB.t ? SB.t('err.area') : 'area too large');
    const W = nx * TILE, H = ny * TILE, m = new Float32Array(W * H);
    const jobs = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        jobs.push(fetchTile(z, tx0 + i, ty0 + j).then((e) => {
          for (let r = 0; r < TILE; r++) m.set(e.subarray(r * TILE, (r + 1) * TILE), (j * TILE + r) * W + i * TILE);
          tick();
        }));
      }
    }
    return {
      count: nx * ny,
      ready: Promise.all(jobs),
      // Bilinear; .raw = nilai piksel terdekat (untuk mendeteksi laut yang diisi 0).
      sample(la, lo) {
        const p = merc(la, lo, z);
        let u = p.x - tx0 * TILE - 0.5, v = p.y - ty0 * TILE - 0.5;
        u = Math.min(W - 1.001, Math.max(0, u));
        v = Math.min(H - 1.001, Math.max(0, v));
        const u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0, k = v0 * W + u0;
        const top = m[k] + (m[k + 1] - m[k]) * fu;
        const bot = m[k + W] + (m[k + W + 1] - m[k + W]) * fu;
        this.raw = m[Math.round(v) * W + Math.round(u)];
        return top + (bot - top) * fv;
      },
    };
  }

  // Grid n×n berpusat di (lat, lon), sisi sizeM meter, baris pertama = utara.
  // Daratan dari zoom 12 (~38 m). Di zoom ≥ 11 laut diisi 0, jadi batimetri diambil dari zoom 10
  // (ETOPO1, ~150 m) untuk sel yang di zoom 12 bernilai tepat 0.
  async function load(lat, lon, sizeM, n, onProgress) {
    const half = sizeM / 2;
    const mLat = M_PER_DEG, mLon = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
    const box = [lat + half / mLat, lat - half / mLat, lon - half / mLon, lon + half / mLon];
    let done = 0, total = 0;
    const tick = () => { if (onProgress) onProgress(++done, total); };
    const land = await mosaic(Z, ...box, tick);
    const bathy = await mosaic(10, ...box, tick);
    total = land.count + bathy.count;
    await Promise.all([land.ready, bathy.ready]);

    const out = new Float32Array(n * n), deep = new Float32Array(n * n), sea = new Uint8Array(n * n);
    const dx = sizeM / n;
    for (let y = 0; y < n; y++) {
      const la = lat + (half - (y + 0.5) * dx) / mLat;
      for (let x = 0; x < n; x++) {
        const lo = lon + ((x + 0.5) * dx - half) / mLon, i = y * n + x;
        out[i] = land.sample(la, lo);
        deep[i] = Math.min(-1, bathy.sample(la, lo));
        if (land.raw <= 0) { sea[i] = 1; out[i] = deep[i]; }
      }
    }
    // Despeckle: daratan rendah (< 5 m) yang mayoritas tetangganya laut dianggap derau SRTM → laut.
    for (let it = 0; it < 2; it++) {
      for (let y = 1; y < n - 1; y++) {
        for (let x = 1; x < n - 1; x++) {
          const i = y * n + x;
          if (sea[i] || out[i] >= 5) continue;
          let s = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dxx = -1; dxx <= 1; dxx++) s += sea[i + dy * n + dxx];
          if (s >= 5) { sea[i] = 1; out[i] = deep[i]; }
        }
      }
    }
    return out;
  }

  // Dipol miring (suku dipol IGRF, epoch 2025): kutub geomagnet utara ≈ 80,8°LU, 72,7°BB.
  // tan I = 2 tan φm; D = azimut dari titik ke kutub geomagnet.
  function dipole(lat, lon) {
    const d2r = Math.PI / 180, pLat = 80.8 * d2r, pLon = -72.7 * d2r;
    const f = lat * d2r, l = lon * d2r, dl = pLon - l;
    const sinPhiM = Math.sin(f) * Math.sin(pLat) + Math.cos(f) * Math.cos(pLat) * Math.cos(dl);
    const phiM = Math.asin(Math.max(-1, Math.min(1, sinPhiM)));
    const inc = Math.atan(2 * Math.tan(phiM)) / d2r;
    const dec = Math.atan2(Math.sin(dl) * Math.cos(pLat),
      Math.cos(f) * Math.sin(pLat) - Math.sin(f) * Math.cos(pLat) * Math.cos(dl)) / d2r;
    return { inc, dec, magLat: phiM / d2r };
  }

  SB.dem = { load, dipole, merc, M_PER_DEG };
})(window.SB = window.SB || {});
