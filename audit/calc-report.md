# LedView v1.5 — Hardware Calculation Engine Audit (`computeBuild`)

Executed `computeBuild` from `src/lib/hardware/build.ts` against `DEFAULT_CATALOG` (`src/lib/hardware/catalog.ts`) across **30 edge cases**.

---

## 1. Critical Bugs & Surprising Outputs Found

| # | Case / Input | Observed Output | Issue / Surprise |
|---|---|---|---|
| **09** | `NaN` width (`targetWidthMm: NaN`) | **Process Hang / Infinite Loop** | `Math.max(1, Math.round(NaN / cabW))` evaluates to `NaN` (not `1`). `formatAspectFraction(NaN, ...)` calls `gcd(NaN, ...)` where `while (y !== 0)` loops forever because `NaN !== 0` is `true`. |
| **05** | `0 × 0 mm` requested size | `500×500mm (1×1=1 cab)`, `warnings: none` | Silently clamps to 1 cabinet without any warning or error. |
| **06** | `-4000 × -2250 mm` negative size | `500×500mm (1×1=1 cab)`, `warnings: none` | Silently clamps negative dimensions to `1×1` cabinet without alerting the user. |
| **07** | Negative `cols: -5, rows: -3` | `500×500mm (1×1=1 cab)`, `warnings: none` | Silently clamps negative cabinet counts to `1×1` without warning. |
| **10–11** | Custom polygon with `[]` or 2 points | `3000×2000mm (6×4=24 cabs, 6m²)`, `warnings: none` | Silently falls back to full rectangular `cols × rows` cabinet count with no warning. |
| **12** | Custom polygon: 3 collinear points (0 area line) | `10 cabs (2.5m²)`, `1200×800px`, `2 ports` | `rectIntersectsPolygon` counts every cell touched by the zero-area diagonal line (`10` cabinets), even though a line has zero buildable area. |
| **13** | Custom polygon: collapsed point `[{500,500}×3]` | `1 cab (0.25m²)`, `1200×800px`, `2 ports` | Reports `1` cabinet, **but** `pixels.resolutionW/H` (`1200×800`) and `data.portsNeeded` (`2`) still use bounding-box `cols × rows`, over-allocating ports for 1 cabinet. |
| **14** | Custom polygon: bow-tie self-intersecting | `15 cabs (3.75m²)`, `1600×1600` -> `800×800px` | Self-intersecting polygon is not rejected or warned; ray casting treats overlapping regions inconsistently. |
| **16** | `mainsVoltage: 0` (0V) | `5,440 circuits`, `warnings: none` | `Math.max(1, 0 * 16 * 0.8)` clamps circuit capacity to `1 W`, producing an absurd `5,440 circuits` readout with no warning. |
| **22** | Default `P2.5` (`1200` nits) in default `indoor_windows` (`1500–2500` nits) | `[error] insufficient_nits` immediately on new screen | The default product (`typical-indoor-p25`) is 1,200 nits, while the default environment (`indoor_windows`) requires ≥ 1,500 nits—so every new screen starts with a red error warning. |

---

## 2. Full 30 Edge-Case Run Table

| # | Scenario | Buildable Size / Cabs | Resolution / Standard | Power / Circuits | Weight | Data / Ports | Warnings |
|---|---|---|---|---|---|---|---|
| 01 | Single cabinet (`P2.5 500×500`) | 500×500mm (1×1=1, 0.25m²) | 200×200px (0.04MP, below HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 1 port (1× 4-Port) | none |
| 02 | Single flex (`P1.25 320×160`) | 320×160mm (1×1=1, 0.0512m²) | 256×128px (0.03MP, below HD) | 0.045kW / 0.016kW (1 circ) | 1.21kg | 1 port (1× 4-Port) | none |
| 03 | Huge stadium (`100m×20m P6`) | 99840×20160mm (104×21=2184, 2012.77m²) | 16640×3360px (55.91MP, above 8K) | 1310.4kW / 458.64kW (446 circ) | 76876.8kg | 87 ports (3× 40-Port) | none |
| 04 | Huge 16K (`20m×10m P0.94`) | 19800×10125mm (33×30=990, 200.48m²) | 21120×10800px (228.1MP, above 8K) | 108.9kW / 38.12kW (37 circ) | 5989.5kg | 351 ports (9× 40-Port) | none |
| 05 | Zero `0×0mm` | 500×500mm (1×1=1, 0.25m²) | 200×200px (0.04MP, below HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 1 port (1× 4-Port) | none |
| 06 | Negative `-4000×-2250mm` | 500×500mm (1×1=1, 0.25m²) | 200×200px (0.04MP, below HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 1 port (1× 4-Port) | none |
| 07 | Negative `cols:-5, rows:-3` | 500×500mm (1×1=1, 0.25m²) | 200×200px (0.04MP, below HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 1 port (1× 4-Port) | none |
| 08 | Tiny `0.1×0.1mm` | 500×500mm (1×1=1, 0.25m²) | 200×200px (0.04MP, below HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 1 port (1× 4-Port) | none |
| 09 | `NaN` width | **HANG / INFINITE LOOP** | — | — | — | — | `gcd(NaN)` loop |
| 10 | Polygon `[]` | 3000×2000mm (6×4=24, 6m²) | 1200×800px (0.96MP, above HD) | 4.08kW / 1.428kW (2 circ) | 198kg | 2 ports (1× 4-Port) | none |
| 11 | Polygon 2 pts | 3000×2000mm (6×4=24, 6m²) | 1200×800px (0.96MP, above HD) | 4.08kW / 1.428kW (2 circ) | 198kg | 2 ports (1× 4-Port) | none |
| 12 | Polygon collinear 3 pts | 3000×2000mm (6×4=10, 2.5m²) | 1200×800px (0.96MP, above HD) | 1.7kW / 0.595kW (1 circ) | 82.5kg | 2 ports (1× 4-Port) | none |
| 13 | Polygon collapsed point | 3000×2000mm (6×4=1, 0.25m²) | 1200×800px (0.96MP, above HD) | 0.17kW / 0.059kW (1 circ) | 8.25kg | 2 ports (1× 4-Port) | none |
| 14 | Polygon bow-tie | 2000×2000mm (4×4=15, 3.75m²) | 800×800px (0.64MP, below HD) | 2.55kW / 0.892kW (1 circ) | 123.75kg | 1 port (1× 4-Port) | none |
| 15 | Tight curve (`0.5m < 3.0m`) | 4000×2000mm (8×4=32, 8m²) | 1600×800px (1.28MP, above HD) | 5.44kW / 1.904kW (2 circ) | 264kg | 2 ports (1× 4-Port) | `curve_radius_tight` |
| 16 | `mainsVoltage: 0` | 4000×2000mm (8×4=32, 8m²) | 1600×800px (1.28MP, above HD) | 5.44kW / 1.904kW (**5440 circ**) | 264kg | 2 ports (1× 4-Port) | none |
| 17 | Over power/weight limits | 9600×4800mm (10×5=50, 46.08m²) | 1600×800px (1.28MP, above HD) | 30kW / 10.5kW (11 circ) | 1760kg | 2 ports (1× 4-Port) | `power_over_limit`, `weight_over_limit` |
| 18 | Cost (`pricePerCabinet=1200`) | 4000×2500mm (8×5=40, 10m²) | 1600×1000px (1.6MP, below FHD) | 6.8kW / 2.38kW (3 circ) | 330kg | 3 ports (1× 4-Port) | none |
| 19 | P0.94 in `indoor_dark` | 3600×2025mm (6×6=36, 7.29m²) | 3840×2160px (8.29MP, equal 4K) | 3.96kW / 1.386kW (2 circ) | 217.8kg | 13 ports (1× 16-Port) | none |
| 20 | P0.94 in `indoor_windows` | 3600×2025mm (6×6=36, 7.29m²) | 3840×2160px (8.29MP, equal 4K) | 3.96kW / 1.386kW (2 circ) | 217.8kg | 13 ports (1× 16-Port) | `insufficient_nits` |
| 21 | P0.94 in `direct_sun` | 3600×2025mm (6×6=36, 7.29m²) | 3840×2160px (8.29MP, equal 4K) | 3.96kW / 1.386kW (2 circ) | 217.8kg | 13 ports (1× 16-Port) | `insufficient_nits`, `non_ip65_outdoor` |
| 22 | P2.5 in `indoor_windows` | 4000×2500mm (8×5=40, 10m²) | 1600×1000px (1.6MP, below FHD) | 6.8kW / 2.38kW (3 circ) | 330kg | 3 ports (1× 4-Port) | `insufficient_nits` |
| 23 | P2.5 in `outdoor_shade` | 4000×2500mm (8×5=40, 10m²) | 1600×1000px (1.6MP, below FHD) | 6.8kW / 2.38kW (3 circ) | 330kg | 3 ports (1× 4-Port) | `insufficient_nits`, `non_ip65_outdoor` |
| 24 | P1.95 in `indoor_windows` | 4000×2500mm (8×5=40, 10m²) | 2048×1280px (2.62MP, above FHD) | 6.8kW / 2.38kW (3 circ) | 330kg | 5 ports (1× 8-Port) | none |
| 25 | P1.95 in `direct_sun` | 4000×2500mm (8×5=40, 10m²) | 2048×1280px (2.62MP, above FHD) | 6.8kW / 2.38kW (3 circ) | 330kg | 5 ports (1× 8-Port) | `insufficient_nits`, `non_ip65_outdoor` |
| 26 | P6 Outdoor in `direct_sun` | 9600×4800mm (10×5=50, 46.08m²) | 1600×800px (1.28MP, above HD) | 30kW / 10.5kW (11 circ) | 1760kg | 2 ports (1× 4-Port) | none |
| 27 | P6 Outdoor in `indoor_dark` (3m) | 9600×4800mm (10×5=50, 46.08m²) | 1600×800px (1.28MP, above HD) | 30kW / 10.5kW (11 circ) | 1760kg | 2 ports (1× 4-Port) | `pitch_too_coarse` |
| 28 | P3.91 Transp. in `outdoor_shade` | 5000×3000mm (5×6=30, 15m²) | 1280×768px (0.98MP, above HD) | 4.5kW / 1.575kW (2 circ) | 198kg | 2 ports (1× 4-Port) | `non_ip65_outdoor` |
| 29 | P3.91 Transp. in `direct_sun` | 5000×3000mm (5×6=30, 15m²) | 1280×768px (0.98MP, above HD) | 4.5kW / 1.575kW (2 circ) | 198kg | 2 ports (1× 4-Port) | `insufficient_nits`, `non_ip65_outdoor` |
| 30 | P1.25 Flex in `outdoor_shade` | 3200×1600mm (10×10=100, 5.12m²) | 2560×1280px (3.28MP, below QHD) | 4.5kW / 1.575kW (2 circ) | 121kg | 6 ports (1× 8-Port) | `insufficient_nits`, `non_ip65_outdoor` |
