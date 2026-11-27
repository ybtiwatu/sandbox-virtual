# Sandbox Virtual

> **🌋 Coba langsung:** `https://<username-github>.github.io/sandbox-virtual/` · contoh lokasi: [Bromo–Tengger](https://<username-github>.github.io/sandbox-virtual/#lat=-7.942&lon=112.953)

<!-- Ganti dua baris di bawah dengan screenshot sendiri: docs/topografi.png dan docs/gravitasi.png -->
<!-- ![Topografi Bromo–Tengger](docs/topografi.png) ![Anomali gravitasi](docs/gravitasi.png) -->

**English summary.** A browser-based virtual sandbox for potential-field geophysics. Sculpt a 20 × 20 km terrain (or load real SRTM/ETOPO1 elevation for any location, e.g. Bromo, Merapi, Krakatau), let water flow and pool, and watch the resulting **gravity (Δg) and total-field magnetic (ΔT) anomalies** update in real time. Forward modelling uses Parker's FFT series and the Poisson relation; a built-in **gravity inversion challenge** (Parker–Oldenburg) demonstrates resolution limits and non-uniqueness. Pure JavaScript, no build step, validated against analytic and real-world benchmarks (see *Validasi* below).

---

Kotak pasir virtual di browser. Bentuk medan seluas 20 × 20 km, alirkan air, lalu lihat **anomali gravitasi dan magnetik** yang dihasilkan medan itu, dihitung ulang setiap kali medan berubah.

Terinspirasi dari *AR Sandbox* (kotak pasir dengan sensor kedalaman dan proyektor), tapi seluruh perangkat kerasnya diganti model fisika dan metode numerik. Tambahan yang tidak ada di AR Sandbox biasa: lapisan **geofisika medan potensial**.

## Fitur

- **Membentuk medan**: tinggikan, gali, haluskan, dengan kuas Gaussian. Bisa pakai mouse maupun layar sentuh.
- **Longsoran pasir**: lereng yang lebih curam dari sudut diam 35° otomatis runtuh.
- **Aliran air**: tuang air atau nyalakan hujan. Air mengalir, menggenang, dan membentuk danau.
- **Tiga tampilan**: topografi (hipsometrik + hillshade + kontur), anomali gravitasi Δg (mGal), dan anomali magnetik total-field ΔT (nT).
- **Profil barat–timur** yang mengikuti kursor: tanah, air, Δg, dan ΔT dalam satu grafik.
- **Parameter fisik yang bisa diatur**: ρ, χ, F, inklinasi, deklinasi, dan ketinggian bidang ukur. Tersedia preset medan geomagnet Jawa Timur.
- **DEM nyata**: muat medan asli 20 × 20 km dari koordinat mana pun (lintang/bujur) atau dari preset seperti Bromo, Semeru, Kelud, Ijen, Merapi, Anak Krakatau, dan lainnya. Daratan dari SRTM (~38 m), batimetri dari ETOPO1. Kursor menampilkan lintang/bujur.
- **Laut**: muka laut bisa diatur (−200 sampai +400 m) untuk mensimulasikan kenaikan muka laut. Daerah rendah yang terhubung ke laut tergenang, sungai bermuara ke laut, dan massa air laut ikut dihitung di Δg.
- **Bandingkan dengan peta asli**: citra satelit (Esri), OpenStreetMap, atau OpenTopoMap, ditumpuk transparan (*Tumpang*) atau dibelah kiri–kanan (*Belah*), memakai kotak 20 × 20 km yang sama dengan DEM.
- **Tantangan inversi gravitasi**: ada basement tersembunyi (cekungan, graben/sesar normal, kubah intrusi, atau relief acak) di bawah sedimen, dan yang terlihat hanya data Δg berderau. Tebak bentuknya dengan kuas sambil melihat residu, atau jalankan inversi otomatis Parker–Oldenburg. Ubah Δρ asumsi dan filter untuk melihat non-keunikan, lalu ungkap jawaban untuk melihat galat dan skor.
- **Geomagnet otomatis**: I dan D diperkirakan dari lokasi (dipol miring IGRF 2025).
- **Tautan berbagi**: `index.html#lat=-7.942&lon=112.953` langsung membuka lokasi itu.

## Fisika & metode numerik

| Komponen | Model |
|---|---|
| Medan | Grid elevasi 256 × 256, Δx ≈ 78 m |
| Longsor | Automata seluler: massa pindah bila Δh > tan(35°)·Δx |
| Air | *Virtual pipe model* (O'Brien & Hodgins 1995; Mei dkk. 2007), pendekatan persamaan air dangkal yang kekal volume |
| Gravitasi | Deret Parker (1973), 4 suku, via FFT 2D |
| Magnetik | Magnetisasi induksi M = χF/μ₀, relasi Poisson di domain bilangan gelombang (Blakely 1995) |
| Kontur | *Marching squares* dengan penanganan titik pelana |
| DEM | Tile Terrarium zoom 12 (darat) + zoom 10 (batimetri), dimosaik, di-resample bilinear ke grid lokal |
| Laut | Flood-fill dari tepi peta (sel < muka laut). Muka air tetap sebagai syarat batas Dirichlet |
| Massa air laut | Topografi setara-batuan h + (ρ_laut/ρ)·d untuk Δg; air laut tidak magnetik untuk ΔT |
| Inversi | Parker–Oldenburg (Oldenburg 1974), filter low-pass kosinus, redaman ω = 0,5, grid 128² dipadding cermin |
| Geomagnet | Dipol miring: tan I = 2 tan φ_m, D = azimut ke kutub geomagnet (80,8°LU, 72,7°BB) |

**Gravitasi**, dengan h′ = h − h̄ dan d = jarak bidang ukur ke h̄:

```
F[Δg](k) = 2πGρ · e^(−|k|d) · Σₙ |k|^(n−1)/n! · F[h′ⁿ](k),   n = 1..4
```

**Magnetik**:

```
F[ΔT](k) = (χF/4π) · Θ² · |k| · F[Δg](k)/(Gρ)
Θ = sin I + i·cos I·(cos D·k_utara + sin D·k_timur)/|k|
```

Bidang ukur diletakkan di atas puncak tertinggi, seperti survei udara pada ketinggian konstan, supaya deret Parker konvergen.

### Validasi

| Uji | Hasil |
|---|---|
| Plateau 100 m vs. slab Bouguer analitik 2πGρh | 11,06 vs. 11,20 mGal |
| Bukit di kutub (I = 90°) | ΔT positif tepat di atas bukit |
| I = ±45° | Pasangan positif–negatif bergeser ke arah yang benar |
| Ekuator (I = 0°) | ΔT negatif di atas bukit (*equatorial low*) |
| Kekekalan volume air (600 langkah) | Selisih 0,0003% |
| DEM Bromo–Tengger: puncak Penanjakan | 2.732 m (aslinya sekitar 2.770 m) |
| Dipol miring di Bromo vs. IGRF penuh | I −31,6° / D 0,9° vs. sekitar −31,5° / 0,9° |
| Pantai Malang Selatan, muka laut +50 m | Laut 29,5% → 44,4% area |
| Efek massa air laut pada Δg lepas pantai | −28,5 → −23,6 mGal |

### Inversi Parker–Oldenburg

Relief antarmuka h′ (rata-rata nol, positif ke atas) dicari dengan iterasi:

```
F[h′] = B(k) · ( F[Δg]·e^(|k|d) / (2πGΔρ) − Σₙ₌₂..₄ |k|^(n−1)/n! · F[h′ⁿ] )
h′ ← h′ + ω·(h′_baru − h′),   ω = 0,5
```

B(k) adalah filter low-pass kosinus dengan panjang gelombang minimum λ, untuk menahan penguatan derau oleh e^(|k|d). Tanpa redaman ω, iterasi titik-tetap ini divergen untuk relief yang mencapai sekitar 40% kedalaman (misalnya kubah dangkal).

Hasil uji pemulihan (derau σ = 0,2 mGal, Δρ = 400 kg/m³, λ = 3 km):

| Skenario | Iterasi | Galat RMS | Korelasi | Residu |
|---|---|---|---|---|
| Cekungan | 6 | 6 m | 1,00 | 0,20 mGal |
| Kubah intrusi | 9 | 11 m | 1,00 | 0,20 mGal |
| Relief acak | 9 | 24 m | – | 0,20 mGal |
| Graben | 13 | 68–75 m | 0,97 | 0,20 mGal |

Galat graben lebih besar karena tepi sesar yang tajam tidak bisa dipulihkan setelah filter λ = 3 km. Ini batas resolusi, bukan bug.

**Non-keunikan**: untuk data cekungan yang sama (relief sebenarnya 1.015 m), Δρ asumsi 250, 400, dan 600 kg/m³ menghasilkan relief 1.825, 1.007, dan 645 m. Ketiganya sama-sama cocok dengan data sampai tingkat derau (0,20 mGal).

### Optimasi

- Dua FFT real dikemas dalam satu FFT kompleks, dan Δg serta ΔT dibalik bersama dalam satu IFFT. Hasilnya, satu update hanya butuh 3 FFT, bukan 6.
- Medan potensial dihitung di grid 128² lalu di-upsample. Di ketinggian bidang ukur, gelombang pendek sudah teredam oleh e^(−|k|d).
- Simulasi air hanya menghitung kotak pembatas area yang basah (laut dikecualikan karena muka airnya tetap).
- Padding cermin 128 → 256 sebelum FFT mengurangi efek tepi. Saat menggambar dipakai pratinjau cepat tanpa padding, lalu hitungan penuh dijalankan begitu kuas dilepas.
- Longsor hanya dihitung di sekitar area yang baru diubah, supaya tebing asli DEM tidak ikut runtuh.
- Kontur di-cache di canvas terpisah dan hanya digambar ulang bila berubah.

### Batasan

- Padding cermin mengurangi efek tepi FFT tapi tidak menghilangkannya.
- Massa air danau dan magnetisasi remanen tidak dihitung.
- Batimetri ETOPO1 kasar (~150 m), dan F tidak dihitung dari lokasi (perlu diisi manual).
- Mode DEM butuh internet; medan buatan tetap jalan offline.
- Densitas dan suseptibilitas dianggap seragam.

## Menjalankan

Tidak perlu build maupun dependensi. Cukup buka `index.html` di browser, atau jalankan server lokal:

```bash
python -m http.server 8765
```

lalu buka http://localhost:8765.

**Pintasan keyboard:** `1`–`4` untuk alat, `T`/`G`/`M` untuk tampilan, `R` untuk hujan. Klik kanan atau Shift membalik fungsi alat.

## Struktur

```
index.html        halaman & kontrol
style.css         tema terang/gelap
js/fft.js         FFT radix-2 1D/2D
js/dem.js         unduh & mosaik DEM, dipol geomagnet
js/basemap.js     peta asli (Esri / OSM / OpenTopoMap) untuk perbandingan
js/inversion.js   skenario basement tersembunyi & derau
js/terrain.js     preset medan & longsor
js/water.js       virtual pipe model
js/potential.js   deret Parker + magnetik
js/render.js      peta warna, hillshade, marching squares
js/main.js        loop simulasi & interaksi
```

## Referensi

- Oldenburg, D. W. (1974). The inversion and interpretation of gravity anomalies. *Geophysics*, 39(4), 526–536.
- Parker, R. L. (1973). The rapid calculation of potential anomalies. *Geophys. J. R. Astr. Soc.*, 31, 447–455.
- Blakely, R. J. (1995). *Potential Theory in Gravity and Magnetic Applications*. Cambridge University Press.
- O'Brien, J. F., & Hodgins, J. K. (1995). Dynamic simulation of splashing fluids. *Computer Animation '95*.
- Mei, X., Decaudin, P., & Hu, B.-G. (2007). Fast hydraulic erosion simulation and visualization on GPU. *Pacific Graphics*.
- Kreylos, O. dkk. *Augmented Reality Sandbox*, UC Davis KeckCAVES.
- Data elevasi: AWS Terrain Tiles (Mapzen/Tilezen), dari SRTM, GMTED2010, ETOPO1, dan sumber lain.
- Peta: citra Esri World Imagery (Esri, Maxar, Earthstar Geographics); © OpenStreetMap contributors; © OpenTopoMap (CC-BY-SA). Atribusi tampil di peta saat lapisan aktif.
