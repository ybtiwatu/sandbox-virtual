# Virtual Geophysics Sandbox

🇬🇧 **English** · 🇮🇩 [Bahasa Indonesia](README.id.md)

> **🌋 Try it live:** [ybtiwatu.github.io/sandbox-virtual](https://ybtiwatu.github.io/sandbox-virtual/) · example location: [Bromo–Tengger](https://ybtiwatu.github.io/sandbox-virtual/#lat=-7.942&lon=112.953)

<!-- ![Bromo–Tengger topography](docs/topografi.png) ![Gravity anomaly](docs/gravitasi.png) -->

A virtual sandbox in the browser. Sculpt a 20 × 20 km terrain, let water flow, and watch the **gravity and magnetic anomalies** that terrain produces, recomputed every time the terrain changes.

Inspired by the *AR Sandbox* (a sandbox with a depth sensor and projector), but all of the hardware is replaced by physical models and numerical methods. What a regular AR Sandbox doesn't have: a **potential-field geophysics** layer.

## Features

- **Sculpt terrain**: raise, dig, and smooth with a Gaussian brush. Works with mouse and touch.
- **Sand landslides**: slopes steeper than the 35° angle of repose collapse automatically.
- **Water flow**: pour water or turn on rain. Water flows, pools, and forms lakes.
- **Three views**: topography (hypsometric tint + hillshade + contours), gravity anomaly Δg (mGal), and total-field magnetic anomaly ΔT (nT).
- **West–east profile** that follows the cursor: ground, water, Δg, and ΔT in one plot.
- **Adjustable physical parameters**: ρ, χ, F, inclination, declination, and survey-plane height. Includes an East Java geomagnetic preset.
- **Real DEM**: load real 20 × 20 km terrain at any coordinates or from presets such as Bromo, Semeru, Kelud, Ijen, Merapi, Anak Krakatau, and more. Land from SRTM (~38 m), bathymetry from ETOPO1. The cursor shows latitude/longitude.
- **Sea**: adjustable sea level (−200 to +400 m) to simulate sea-level rise. Low areas connected to the sea flood, rivers reach the sea, and seawater mass is included in Δg.
- **Compare with real maps**: satellite imagery (Esri), OpenStreetMap, or OpenTopoMap, as a transparent overlay or a left–right split, on the same 20 × 20 km box as the DEM.
- **Gravity inversion challenge**: a basement surface (basin, graben/normal faults, intrusive dome, or random relief) is hidden beneath sediment, and all you see is noisy Δg data. Guess its shape with the brush while watching the residual, or run the automatic Parker–Oldenburg inversion. Change the assumed Δρ and the filter to see non-uniqueness, then reveal the answer to see the error and score.
- **Automatic geomagnetic field**: I and D are estimated from the location (IGRF 2025 tilted dipole).
- **Bilingual**: EN / ID toggle in the top-right corner, or add `?lang=id` to the link.
- **Shareable links**: `index.html#lat=-7.942&lon=112.953` opens that location directly.

## Physics & numerical methods

| Component | Model |
|---|---|
| Terrain | 256 × 256 elevation grid, Δx ≈ 78 m |
| Landslides | Cellular automaton: mass moves when Δh > tan(35°)·Δx |
| Water | *Virtual pipe model* (O'Brien & Hodgins 1995; Mei et al. 2007), a volume-conserving shallow-water approximation |
| Gravity | Parker (1973) series, 4 terms, via 2D FFT |
| Magnetics | Induced magnetisation M = χF/μ₀, Poisson relation in the wavenumber domain (Blakely 1995) |
| Contours | *Marching squares* with saddle-point handling |
| DEM | Terrarium tiles at zoom 12 (land) + zoom 10 (bathymetry), mosaicked, bilinearly resampled to the local grid |
| Sea | Flood fill from the map edge (cells < sea level). Fixed water surface as a Dirichlet boundary condition |
| Seawater mass | Rock-equivalent topography h + (ρ_sea/ρ)·d for Δg; seawater is non-magnetic for ΔT |
| Inversion | Parker–Oldenburg (Oldenburg 1974), cosine low-pass filter, damping ω = 0.5, 128² grid with mirror padding |
| Geomagnetic field | Tilted dipole: tan I = 2 tan φ_m, D = azimuth to the geomagnetic pole (80.8°N, 72.7°W) |

**Gravity**, with h′ = h − h̄ and d = distance from the survey plane to h̄:

```
F[Δg](k) = 2πGρ · e^(−|k|d) · Σₙ |k|^(n−1)/n! · F[h′ⁿ](k),   n = 1..4
```

**Magnetics**:

```
F[ΔT](k) = (χF/4π) · Θ² · |k| · F[Δg](k)/(Gρ)
Θ = sin I + i·cos I·(cos D·k_north + sin D·k_east)/|k|
```

The survey plane is placed above the highest peak, like an airborne survey at constant altitude, so the Parker series converges.

### Validation

| Test | Result |
|---|---|
| 100 m plateau vs. analytic Bouguer slab 2πGρh | 11.06 vs. 11.20 mGal |
| Hill at the pole (I = 90°) | Positive ΔT directly above the hill |
| I = ±45° | Positive–negative pair shifts in the correct direction |
| Equator (I = 0°) | Negative ΔT above the hill (*equatorial low*) |
| Water volume conservation (600 steps) | 0.0003% difference |
| Bromo–Tengger DEM: Penanjakan summit | 2,732 m (actual ≈ 2,770 m) |
| Tilted dipole at Bromo vs. full IGRF | I −31.6° / D 0.9° vs. ≈ −31.5° / 0.9° |
| South Malang coast, sea level +50 m | Sea 29.5% → 44.4% of area |
| Seawater mass effect on offshore Δg | −28.5 → −23.6 mGal |

### Parker–Oldenburg inversion

The interface relief h′ (zero mean, positive up) is found iteratively:

```
F[h′] = B(k) · ( F[Δg]·e^(|k|d) / (2πGΔρ) − Σₙ₌₂..₄ |k|^(n−1)/n! · F[h′ⁿ] )
h′ ← h′ + ω·(h′_new − h′),   ω = 0.5
```

B(k) is a cosine low-pass filter with minimum wavelength λ, which suppresses noise amplification by e^(|k|d). Without the damping ω, this fixed-point iteration diverges for relief reaching about 40% of the depth (e.g. a shallow dome).

Recovery tests (noise σ = 0.2 mGal, Δρ = 400 kg/m³, λ = 3 km):

| Scenario | Iterations | RMS error | Correlation | Residual |
|---|---|---|---|---|
| Basin | 6 | 6 m | 1.00 | 0.20 mGal |
| Intrusive dome | 9 | 11 m | 1.00 | 0.20 mGal |
| Random relief | 9 | 24 m | – | 0.20 mGal |
| Graben | 13 | 68–75 m | 0.97 | 0.20 mGal |

The graben error is larger because sharp fault edges cannot be recovered after a λ = 3 km filter. That is a resolution limit, not a bug.

**Non-uniqueness**: for the same basin data (true relief 1,015 m), assumed Δρ of 250, 400, and 600 kg/m³ gives relief of 1,825, 1,007, and 645 m. All three fit the data equally well, down to the noise level (0.20 mGal).

### Optimisation

- Two real FFTs are packed into one complex FFT, and Δg and ΔT are inverted together in one IFFT, so an update needs 3 FFTs instead of 6.
- Potential fields are computed on a 128² grid and upsampled. At survey-plane height, short wavelengths are already damped by e^(−|k|d).
- The water simulation only processes the bounding box of wet cells (the sea is excluded because its surface is fixed).
- Mirror padding 128 → 256 before the FFT reduces edge effects. While drawing, a fast unpadded preview is used, and the full computation runs as soon as the brush is released.
- Landslides are only computed around recently edited areas, so real DEM cliffs don't collapse.
- Contours are cached on a separate canvas and only redrawn when they change.

### Limitations

- Mirror padding reduces FFT edge effects but does not remove them.
- Lake water mass and remanent magnetisation are not modelled.
- ETOPO1 bathymetry is coarse (~150 m), and F is not computed from the location (it must be entered manually).
- DEM mode needs an internet connection; synthetic terrain works offline.
- Density and susceptibility are assumed uniform.

## Running

No build step or dependencies. Just open `index.html` in a browser, or run a local server:

```bash
python -m http.server 8765
```

then open http://localhost:8765.

**Keyboard shortcuts:** `1`–`4` for tools, `T`/`G`/`M` for views, `R` for rain. Right-click or Shift reverses the tool.

## Structure

```
index.html        page & controls
style.css         light/dark theme
js/i18n.js        bilingual UI text (EN / ID)
js/fft.js         radix-2 1D/2D FFT
js/dem.js         DEM download & mosaic, geomagnetic dipole
js/basemap.js     real maps (Esri / OSM / OpenTopoMap) for comparison
js/inversion.js   hidden-basement scenarios & noise
js/terrain.js     terrain presets & landslides
js/water.js       virtual pipe model
js/potential.js   Parker series + magnetics
js/render.js      colour maps, hillshade, marching squares
js/main.js        simulation loop & interaction
```

## References

- Oldenburg, D. W. (1974). The inversion and interpretation of gravity anomalies. *Geophysics*, 39(4), 526–536.
- Parker, R. L. (1973). The rapid calculation of potential anomalies. *Geophys. J. R. Astr. Soc.*, 31, 447–455.
- Blakely, R. J. (1995). *Potential Theory in Gravity and Magnetic Applications*. Cambridge University Press.
- O'Brien, J. F., & Hodgins, J. K. (1995). Dynamic simulation of splashing fluids. *Computer Animation '95*.
- Mei, X., Decaudin, P., & Hu, B.-G. (2007). Fast hydraulic erosion simulation and visualization on GPU. *Pacific Graphics*.
- Kreylos, O. et al. *Augmented Reality Sandbox*, UC Davis KeckCAVES.
- Elevation data: AWS Terrain Tiles (Mapzen/Tilezen), from SRTM, GMTED2010, ETOPO1, and other sources.
- Maps: Esri World Imagery (Esri, Maxar, Earthstar Geographics); © OpenStreetMap contributors; © OpenTopoMap (CC-BY-SA). Attribution is shown on the map when a layer is active.
