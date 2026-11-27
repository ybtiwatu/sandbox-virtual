// Bilingual UI (English / Bahasa Indonesia).
// Static text: elements with data-i18n="key" (textContent), data-i18n-html="key" (innerHTML),
// data-i18n-attr="attr:key;attr2:key2". Dynamic text: SB.t(key, vars).
// Language comes from ?lang=en|id, then localStorage, then the browser; default English.
(function (SB) {
  'use strict';

  const D = {
    en: {
      'meta.title': 'Virtual Geophysics Sandbox',
      'meta.desc': 'Virtual sandbox: sculpt terrain, let water flow, and watch the gravity and magnetic anomalies it produces in real time.',
      'top.title': 'Virtual Geophysics Sandbox',
      'top.sub': 'Sculpt a 20 × 20 km terrain, let water flow, and watch the gravity and magnetic anomalies that terrain produces, live as you draw.',
      'lang.label': 'Language',

      'aria.stage': 'Map and profile',
      'aria.map': 'Terrain map. Click and drag to sculpt the terrain.',
      'aria.panel': 'Controls',
      'aria.scn': 'Scenario',
      'aria.loc': 'Choose a location',
      'aria.bm': 'Map source',

      'hud.synthetic': 'Synthetic terrain',
      'hud.plane': 'survey plane',
      'hud.hidden': 'Hidden basement',
      'hud.inv': 'Inversion · {name}',

      'mode.topo': 'Topography',
      'mode.grav': 'Gravity',
      'mode.mag': 'Magnetic',

      'lg.elev': 'Elevation',
      'lg.grav': 'Gravity anomaly Δg',
      'lg.mag': 'Magnetic anomaly ΔT',
      'lg.model': 'Basement relief (model)',
      'lg.truth': 'Basement relief (answer)',
      'lg.obs': 'Observed Δg data',
      'lg.pred': 'Model-predicted Δg',
      'lg.resid': 'Residual (data − model)',
      'lg.error': 'Error (model − answer)',

      'prof.title': 'West–east profile',
      'prof.lat': 'latitude {v}°',
      'pk.ground': 'Ground',
      'pk.water': 'Water',
      'pk.basement': 'Model basement',
      'pk.sediment': 'Sediment',
      'pk.truth': 'Answer (dashed)',
      'pk.gdata': 'Δg data (±{v} mGal)',
      'pk.gmodel': 'Δg model',

      'h.view': 'View',
      'h.inv': 'Inversion challenge',
      'inv.hint': 'A basement rock surface is hidden beneath sediment. You only see its Δg anomaly. Guess its shape with the brush, or run the automatic inversion.',
      'scn.random': 'Random scenario',
      'scn.basin': 'Sedimentary basin',
      'scn.graben': 'Graben (normal faults)',
      'scn.dome': 'Intrusive dome',
      'scn.fractal': 'Random relief',
      'inv.noise': 'Data noise',
      'inv.start': 'Start challenge',
      'inv.v.obs': 'Data',
      'inv.v.pred': 'Model',
      'inv.v.resid': 'Residual',
      'inv.v.model': 'Relief',
      'inv.v.truth': 'Answer',
      'inv.v.error': 'Error',
      'inv.rms': 'RMS residual',
      'inv.fit': 'Fit',
      'inv.iter': 'Iterations',
      'inv.err': 'Model error',
      'inv.drho': 'Assumed Δρ',
      'inv.lam': 'Minimum filter λ',
      'inv.auto': 'Auto inversion',
      'inv.pause': 'Pause',
      'inv.reset': 'Reset model',
      'inv.reveal': 'Reveal answer',
      'inv.exit': 'Done',
      'inv.fit.ok': 'within noise ✓',
      'inv.fit.near': 'close',
      'inv.fit.no': 'not yet',
      'inv.st.start': 'The true basement − sediment Δρ of {drho} kg/m³ and the mean basement depth of {depth} m are assumed known (e.g. from well data).',
      'inv.st.stop': 'Inversion stopped after {n} iterations (last change {c} m).',
      'inv.st.iter': 'Iteration {n}: model change {c} m…',
      'inv.st.reset': 'Model reset to a flat basement.',
      'inv.st.reveal': 'Answer: {name}. Error is computed against the true relief.',

      'h.dem': 'Real location (DEM)',
      'loc.pick': 'Choose a location…',
      'loc.ejava': 'East Java',
      'loc.other': 'Elsewhere',
      'loc.balistrait': 'Bali Strait',
      'loc.malang': 'South Malang coast',
      'loc.lat': 'Latitude',
      'loc.lon': 'Longitude',
      'loc.geo': 'Match I & D to location',
      'loc.load': 'Load 20 × 20 km DEM',
      'dem.invalid': 'Invalid coordinates. Latitude −85…85, longitude −180…180.',
      'dem.busy': 'Downloading elevation data…',
      'dem.tile': 'Downloading tile {k}/{t}…',
      'dem.ok': '{name}: elevation {lo} to {hi} m.',
      'dem.geo': ' I ≈ {inc}°, D ≈ {dec}° (tilted dipole).',
      'dem.fail': 'Failed to load DEM ({msg}). Check your internet connection.',
      'err.area': 'area too large',
      'err.tiles': 'all tiles failed to load',

      'h.bm': 'Real map',
      'ov.off': 'Off',
      'ov.blend': 'Overlay',
      'ov.split': 'Split',
      'bm.esri': 'Satellite imagery (Esri)',
      'ov.opacity': 'Opacity',
      'ov.splitpos': 'Split line position',
      'bm.need': 'Load a real-location DEM first to compare it with the real map.',
      'bm.busy': 'Downloading map…',
      'bm.tile': 'Downloading map {k}/{t}…',
      'bm.failed': '{n} tiles failed to load.',
      'bm.fail': 'Failed to load map ({msg}).',

      'h.sea': 'Sea',
      'sea.on': 'Enable sea',
      'sea.level': 'Sea level',
      'sea.hint': 'Areas below sea level that connect to the map edge flood automatically. Seawater mass (1,030 kg/m³) is included in Δg.',

      'h.tools': 'Tools',
      'tool.raise': 'Raise',
      'tool.lower': 'Dig',
      'tool.smooth': 'Smooth',
      'tool.water': 'Pour water',
      'tool.hint': 'Right-click or hold Shift for the opposite.',
      'tool.size': 'Brush diameter',
      'tool.strength': 'Strength',

      'h.sim': 'Simulation',
      'sim.contours': 'Contour lines',
      'sim.repose': 'Landslides (35° angle of repose)',
      'sim.rain': 'Uniform rain',
      'sim.random': 'Random terrain',
      'sim.volcano': 'Volcano',
      'sim.flat': 'Flat',
      'sim.dry': 'Dry out',

      'h.cursor': 'At cursor',
      'ro.pos': 'Position (x, y)',
      'ro.latlon': 'Latitude, longitude',
      'ro.elev': 'Elevation',
      'ro.wdepth': 'Water depth',
      'ro.vol': 'Water volume',
      'ro.bdepth': 'Basement depth',
      'ro.resid': 'Residual',
      'ro.gdata': 'Δg data',
      'ro.gmodel': 'Δg model',
      'ro.tdepth': 'True depth',
      'ro.sea': 'sea, {v} m',
      'ro.mm3': '{v} million m³',

      'h.params': 'Physical parameters',
      'p.rho': 'Density ρ',
      'p.chi': 'Susceptibility χ',
      'p.F': 'Main field F',
      'p.inc': 'Inclination I',
      'p.dec': 'Declination D',
      'p.clr': 'Height above peak',
      'p.jatim': 'Use East Java geomagnetic field',

      'about.title': 'How it works',
      'about.sand.h': 'Sand & landslides',
      'about.sand': 'Terrain is stored as a 256 × 256 elevation grid (Δx ≈ 78 m). The brush adds or removes height with Gaussian weighting. When the height difference between neighbouring cells exceeds <code>tan 35° · Δx</code>, part of the mass moves to the lower cell: a cellular automaton for granular material.',
      'about.water.h': 'Water flow',
      'about.water': 'Water is simulated with the <em>virtual pipe model</em>, a shallow-water approximation. Each cell has four pipes whose flux is accelerated by the water-surface difference, <code>f ← f + Δt·g·A·Δh / l</code>. Flux is limited so water never goes negative, and volume is conserved.',
      'about.grav.h': 'Gravity',
      'about.grav1': 'The gravity effect of the topographic mass is computed with Parker\'s (1973) series, four terms, using the FFT:',
      'about.grav2': 'The survey plane sits above the highest peak, like an airborne survey at constant altitude, so that the series converges.',
      'about.mag.h': 'Magnetics',
      'about.mag1': 'The terrain is assumed uniformly magnetised by induction, M = χF/μ₀. The total-field anomaly is derived from gravity via Poisson\'s relation:',
      'about.mag2': 'The direction factor Θ depends on inclination and declination. That is why anomalies at low latitudes appear as positive–negative pairs rather than a single peak.',
      'about.dem.h': 'Real DEM & sea',
      'about.dem1': 'Elevation comes from Terrarium tiles (zoom 12, about 38 m/pixel), mosaicked and resampled onto a local 20 × 20 km grid around the chosen coordinates. The sea is every cell below sea level connected to the map edge (flood fill). Its surface is held fixed, so rivers can reach the sea and lowlands flood as sea level rises.',
      'about.dem2': 'For gravity, the seawater column is converted to rock-equivalent topography, <code>h + (ρ<sub>sea</sub>/ρ)·d</code>. For magnetics, seawater is treated as non-magnetic.',
      'about.geo.h': 'Geomagnetic field direction',
      'about.geo1': 'Inclination and declination are estimated from the coordinates using a tilted dipole (IGRF 2025 geomagnetic pole ≈ 80.8°N, 72.7°W), with <code>tan I = 2 tan φ<sub>m</sub></code>. In Java the result is close to the full IGRF (I ≈ −31°, D ≈ 1°). Elsewhere it may be off by a few degrees, and F still has to be entered manually.',
      'about.geo2': 'Potential fields are computed with mirror padding so the FFT does not see a jump at the map edges.',
      'about.limits': '<b>Limitations:</b> mirror padding reduces edge effects but does not remove them. Lake water mass and remanent magnetisation are not modelled, and density and susceptibility are assumed uniform.',
      'about.data': '<b>Elevation data:</b> AWS Terrain Tiles (Mapzen/Tilezen), from SRTM, GMTED2010, ETOPO1, and other sources.',
    },

    id: {
      'meta.title': 'Sandbox Virtual Geofisika',
      'meta.desc': 'Kotak pasir virtual: bentuk medan, alirkan air, dan lihat anomali gravitasi serta magnetik yang dihasilkannya secara real-time.',
      'top.title': 'Sandbox Virtual Geofisika',
      'top.sub': 'Bentuk medan seluas 20 × 20 km, alirkan air, lalu lihat anomali gravitasi dan magnetik yang dihasilkan medan itu, langsung saat kamu menggambar.',
      'lang.label': 'Bahasa',

      'aria.stage': 'Peta dan profil',
      'aria.map': 'Peta medan. Klik dan seret untuk membentuk medan.',
      'aria.panel': 'Kontrol',
      'aria.scn': 'Skenario',
      'aria.loc': 'Pilih lokasi',
      'aria.bm': 'Sumber peta',

      'hud.synthetic': 'Medan buatan',
      'hud.plane': 'bidang ukur',
      'hud.hidden': 'Basement tersembunyi',
      'hud.inv': 'Inversi · {name}',

      'mode.topo': 'Topografi',
      'mode.grav': 'Gravitasi',
      'mode.mag': 'Magnetik',

      'lg.elev': 'Elevasi',
      'lg.grav': 'Anomali gravitasi Δg',
      'lg.mag': 'Anomali magnetik ΔT',
      'lg.model': 'Relief basement (model)',
      'lg.truth': 'Relief basement (jawaban)',
      'lg.obs': 'Data Δg terukur',
      'lg.pred': 'Δg prediksi model',
      'lg.resid': 'Residu (data − model)',
      'lg.error': 'Galat (model − jawaban)',

      'prof.title': 'Profil barat–timur',
      'prof.lat': 'lintang {v}°',
      'pk.ground': 'Tanah',
      'pk.water': 'Air',
      'pk.basement': 'Basement model',
      'pk.sediment': 'Sedimen',
      'pk.truth': 'Jawaban (garis putus)',
      'pk.gdata': 'Δg data (±{v} mGal)',
      'pk.gmodel': 'Δg model',

      'h.view': 'Tampilan',
      'h.inv': 'Tantangan inversi',
      'inv.hint': 'Ada batuan dasar (basement) tersembunyi di bawah sedimen. Kamu hanya melihat anomali Δg-nya. Tebak bentuknya dengan kuas, atau jalankan inversi otomatis.',
      'scn.random': 'Skenario acak',
      'scn.basin': 'Cekungan sedimen',
      'scn.graben': 'Graben (sesar normal)',
      'scn.dome': 'Kubah intrusi',
      'scn.fractal': 'Relief acak',
      'inv.noise': 'Derau data',
      'inv.start': 'Mulai tantangan',
      'inv.v.obs': 'Data',
      'inv.v.pred': 'Model',
      'inv.v.resid': 'Residu',
      'inv.v.model': 'Relief',
      'inv.v.truth': 'Jawaban',
      'inv.v.error': 'Galat',
      'inv.rms': 'RMS residu',
      'inv.fit': 'Kecocokan',
      'inv.iter': 'Iterasi',
      'inv.err': 'Galat model',
      'inv.drho': 'Δρ asumsi',
      'inv.lam': 'Filter λ minimum',
      'inv.auto': 'Inversi otomatis',
      'inv.pause': 'Jeda',
      'inv.reset': 'Ulang model',
      'inv.reveal': 'Ungkap jawaban',
      'inv.exit': 'Selesai',
      'inv.fit.ok': 'sesuai derau ✓',
      'inv.fit.near': 'mendekati',
      'inv.fit.no': 'belum cocok',
      'inv.st.start': 'Δρ basement − sedimen sebenarnya {drho} kg/m³ dan kedalaman rata-rata basement {depth} m dianggap diketahui (misalnya dari data sumur).',
      'inv.st.stop': 'Inversi berhenti setelah {n} iterasi (perubahan terakhir {c} m).',
      'inv.st.iter': 'Iterasi {n}: perubahan model {c} m…',
      'inv.st.reset': 'Model dikembalikan ke basement datar.',
      'inv.st.reveal': 'Jawaban: {name}. Galat dihitung terhadap relief sebenarnya.',

      'h.dem': 'Lokasi nyata (DEM)',
      'loc.pick': 'Pilih lokasi…',
      'loc.ejava': 'Jawa Timur',
      'loc.other': 'Lainnya',
      'loc.balistrait': 'Selat Bali',
      'loc.malang': 'Pantai Malang Selatan',
      'loc.lat': 'Lintang',
      'loc.lon': 'Bujur',
      'loc.geo': 'Sesuaikan I & D dengan lokasi',
      'loc.load': 'Muat DEM 20 × 20 km',
      'dem.invalid': 'Koordinat tidak valid. Lintang −85…85, bujur −180…180.',
      'dem.busy': 'Mengunduh data elevasi…',
      'dem.tile': 'Mengunduh tile {k}/{t}…',
      'dem.ok': '{name}: elevasi {lo} sampai {hi} m.',
      'dem.geo': ' I ≈ {inc}°, D ≈ {dec}° (dipol miring).',
      'dem.fail': 'Gagal memuat DEM ({msg}). Periksa koneksi internet.',
      'err.area': 'area terlalu luas',
      'err.tiles': 'semua tile gagal dimuat',

      'h.bm': 'Peta asli',
      'ov.off': 'Mati',
      'ov.blend': 'Tumpang',
      'ov.split': 'Belah',
      'bm.esri': 'Citra satelit (Esri)',
      'ov.opacity': 'Kepekatan',
      'ov.splitpos': 'Posisi garis belah',
      'bm.need': 'Muat DEM lokasi nyata dulu untuk membandingkan dengan peta aslinya.',
      'bm.busy': 'Mengunduh peta…',
      'bm.tile': 'Mengunduh peta {k}/{t}…',
      'bm.failed': '{n} tile gagal dimuat.',
      'bm.fail': 'Gagal memuat peta ({msg}).',

      'h.sea': 'Laut',
      'sea.on': 'Aktifkan laut',
      'sea.level': 'Muka laut',
      'sea.hint': 'Daerah di bawah muka laut yang terhubung ke tepi peta otomatis tergenang. Massa air laut (1.030 kg/m³) ikut dihitung pada Δg.',

      'h.tools': 'Alat',
      'tool.raise': 'Tinggikan',
      'tool.lower': 'Gali',
      'tool.smooth': 'Haluskan',
      'tool.water': 'Tuang air',
      'tool.hint': 'Klik kanan atau tahan Shift untuk kebalikannya.',
      'tool.size': 'Diameter kuas',
      'tool.strength': 'Kekuatan',

      'h.sim': 'Simulasi',
      'sim.contours': 'Garis kontur',
      'sim.repose': 'Longsor (sudut diam 35°)',
      'sim.rain': 'Hujan merata',
      'sim.random': 'Medan acak',
      'sim.volcano': 'Gunung api',
      'sim.flat': 'Datar',
      'sim.dry': 'Keringkan',

      'h.cursor': 'Di titik kursor',
      'ro.pos': 'Posisi (x, y)',
      'ro.latlon': 'Lintang, bujur',
      'ro.elev': 'Elevasi',
      'ro.wdepth': 'Kedalaman air',
      'ro.vol': 'Volume air',
      'ro.bdepth': 'Kedalaman basement',
      'ro.resid': 'Residu',
      'ro.gdata': 'Δg data',
      'ro.gmodel': 'Δg model',
      'ro.tdepth': 'Kedalaman sebenarnya',
      'ro.sea': 'laut, {v} m',
      'ro.mm3': '{v} juta m³',

      'h.params': 'Parameter fisik',
      'p.rho': 'Densitas ρ',
      'p.chi': 'Suseptibilitas χ',
      'p.F': 'Medan utama F',
      'p.inc': 'Inklinasi I',
      'p.dec': 'Deklinasi D',
      'p.clr': 'Tinggi di atas puncak',
      'p.jatim': 'Pakai medan geomagnet Jawa Timur',

      'about.title': 'Cara kerjanya',
      'about.sand.h': 'Pasir & longsor',
      'about.sand': 'Medan disimpan sebagai grid elevasi 256 × 256 (Δx ≈ 78 m). Kuas menambah atau mengurangi tinggi dengan bobot Gaussian. Kalau beda tinggi dua sel tetangga melebihi <code>tan 35° · Δx</code>, sebagian massa berpindah ke sel yang lebih rendah. Ini automata seluler untuk material granular.',
      'about.water.h': 'Aliran air',
      'about.water': 'Air disimulasikan dengan <em>virtual pipe model</em>, pendekatan persamaan air dangkal. Tiap sel punya empat pipa yang fluksnya dipercepat oleh beda muka air, <code>f ← f + Δt·g·A·Δh / l</code>. Fluks dibatasi supaya air tidak pernah negatif, dan volume tetap kekal.',
      'about.grav.h': 'Gravitasi',
      'about.grav1': 'Efek massa topografi dihitung dengan deret Parker (1973), empat suku, memakai FFT:',
      'about.grav2': 'Bidang ukur berada di atas puncak tertinggi, seperti survei udara pada ketinggian konstan, supaya deretnya konvergen.',
      'about.mag.h': 'Magnetik',
      'about.mag1': 'Medan dianggap termagnetisasi induksi secara seragam, M = χF/μ₀. Anomali total-field diturunkan dari gravitasi lewat relasi Poisson:',
      'about.mag2': 'Faktor arah Θ bergantung pada inklinasi dan deklinasi. Itu sebabnya anomali di lintang rendah tampak sebagai pasangan positif–negatif, bukan satu puncak.',
      'about.dem.h': 'DEM nyata & laut',
      'about.dem1': 'Data elevasi diambil dari tile Terrarium (zoom 12, sekitar 38 m/piksel), dimosaik, lalu di-resample ke grid lokal 20 × 20 km di sekitar koordinat yang dipilih. Laut adalah sel di bawah muka laut yang terhubung ke tepi peta (flood-fill). Muka airnya dijaga tetap, sehingga sungai bisa bermuara dan daratan rendah tergenang saat muka laut naik.',
      'about.dem2': 'Untuk gravitasi, kolom air laut diubah menjadi topografi setara-batuan, <code>h + (ρ<sub>laut</sub>/ρ)·d</code>. Untuk magnetik, air laut dianggap tidak magnetik.',
      'about.geo.h': 'Arah medan geomagnet',
      'about.geo1': 'Inklinasi dan deklinasi diperkirakan dari koordinat memakai dipol miring (kutub geomagnet IGRF 2025 ≈ 80,8°LU, 72,7°BB), dengan <code>tan I = 2 tan φ<sub>m</sub></code>. Di Jawa hasilnya mendekati IGRF penuh (I ≈ −31°, D ≈ 1°). Di tempat lain bisa meleset beberapa derajat, dan F tetap perlu diisi manual.',
      'about.geo2': 'Medan potensial dihitung dengan padding cermin supaya FFT tidak melihat loncatan di tepi peta.',
      'about.limits': '<b>Batasan:</b> padding cermin mengurangi efek tepi tapi tidak menghilangkannya. Massa air danau dan magnetisasi remanen tidak dihitung, dan densitas serta suseptibilitas dianggap seragam.',
      'about.data': '<b>Data elevasi:</b> AWS Terrain Tiles (Mapzen/Tilezen), dari SRTM, GMTED2010, ETOPO1, dan sumber lain.',
    },
  };

  function pick() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && D[q]) return q;
    try { const s = localStorage.getItem('sb-lang'); if (s && D[s]) return s; } catch (e) { /* storage off */ }
    return 'en';
  }

  let lang = pick();
  const listeners = [];

  function t(key, vars) {
    let s = (D[lang] && D[lang][key]) ?? D.en[key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  }

  function apply(root) {
    const r = root || document;
    r.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    r.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    r.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':');
        if (attr && key) el.setAttribute(attr.trim(), t(key.trim()));
      });
    });
    document.documentElement.lang = lang;
    document.title = t('meta.title');
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', t('meta.desc'));
    document.querySelectorAll('#lang button').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === lang);
      b.setAttribute('aria-pressed', b.dataset.lang === lang);
    });
  }

  function setLang(l) {
    if (!D[l] || l === lang) return;
    lang = l;
    try { localStorage.setItem('sb-lang', l); } catch (e) { /* storage off */ }
    const u = new URL(location.href);
    u.searchParams.set('lang', l);
    history.replaceState(null, '', u);
    apply();
    listeners.forEach((fn) => fn(l));
  }

  SB.t = t;
  SB.i18n = {
    t, apply, setLang,
    get lang() { return lang; },
    onChange(fn) { listeners.push(fn); },
  };

  // Status lines: remember how each was built so it can be re-rendered in the new language.
  const said = new Map();
  SB.say = function (id, fn, kind) {
    const el = document.getElementById(id);
    if (!el) return;
    if (fn) said.set(id, fn); else said.delete(id);
    el.textContent = fn ? fn() : '';
    if (kind !== undefined) el.dataset.kind = kind || '';
  };
  listeners.push(() => said.forEach((fn, id) => { document.getElementById(id).textContent = fn(); }));

  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelectorAll('#lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  });
})(window.SB = window.SB || {});
