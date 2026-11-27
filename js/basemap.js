// Peta asli (citra satelit / OSM / OpenTopoMap) untuk dibandingkan dengan topografi sandbox.
// Tile dimosaik lalu dipotong ke kotak 20 × 20 km yang sama dengan grid DEM.
// Dalam 20 km, Web Mercator praktis berskala sama ke segala arah, jadi pemotongan linear cukup.
// Gambar dimuat tanpa CORS: canvas jadi "tainted", tapi kita hanya menggambarnya, tidak membaca pikselnya.
(function (SB) {
  'use strict';

  const TILE = 256;
  const SOURCES = {
    esri: {
      name: 'Satellite imagery (Esri)',
      url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
      attr: 'Citra: Esri, Maxar, Earthstar Geographics',
    },
    osm: {
      name: 'OpenStreetMap',
      url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      attr: '© OpenStreetMap contributors',
    },
    topo: {
      name: 'OpenTopoMap',
      url: (z, x, y) => `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`,
      attr: '© OpenTopoMap (CC-BY-SA), © OpenStreetMap contributors',
    },
  };

  function loadImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  // Zoom dipilih agar resolusi tile ≈ resolusi tampilan (outPx piksel untuk sizeM meter).
  function pickZoom(lat, sizeM, outPx) {
    const want = sizeM / outPx; // m/piksel
    const eq = 156543.03 * Math.cos((lat * Math.PI) / 180);
    return Math.max(1, Math.min(16, Math.round(Math.log2(eq / want))));
  }

  async function load(key, lat, lon, sizeM, outPx, onProgress) {
    const src = SOURCES[key];
    const z = pickZoom(lat, sizeM, outPx);
    const half = sizeM / 2, mLat = SB.dem.M_PER_DEG, mLon = mLat * Math.cos((lat * Math.PI) / 180);
    const tl = SB.dem.merc(lat + half / mLat, lon - half / mLon, z);
    const br = SB.dem.merc(lat - half / mLat, lon + half / mLon, z);
    const tx0 = Math.floor(tl.x / TILE), tx1 = Math.floor(br.x / TILE);
    const ty0 = Math.floor(tl.y / TILE), ty1 = Math.floor(br.y / TILE);
    const nx = tx1 - tx0 + 1, ny = ty1 - ty0 + 1, total = nx * ny;

    const mosaic = document.createElement('canvas');
    mosaic.width = nx * TILE; mosaic.height = ny * TILE;
    const mctx = mosaic.getContext('2d');
    let done = 0, failed = 0;
    const jobs = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        jobs.push(loadImage(src.url(z, tx0 + i, ty0 + j)).then((img) => {
          if (img) mctx.drawImage(img, i * TILE, j * TILE); else failed++;
          if (onProgress) onProgress(++done, total);
        }));
      }
    }
    await Promise.all(jobs);
    if (failed === total) throw new Error(SB.t ? SB.t('err.tiles') : 'all tiles failed to load');

    const out = document.createElement('canvas');
    out.width = out.height = outPx;
    const octx = out.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(mosaic, tl.x - tx0 * TILE, tl.y - ty0 * TILE, br.x - tl.x, br.y - tl.y, 0, 0, outPx, outPx);
    return { canvas: out, attr: src.attr, zoom: z, failed };
  }

  SB.basemap = { SOURCES, load };
})(window.SB = window.SB || {});
