# LedView v1.7 — WebGL2 Renderer Performance & Parity Report

Measured on integrated GPU hardware: **Intel(R) Iris(R) Xe Graphics** (`ANGLE Direct3D11`, Windows 11, Chrome Headless + Playwright + CDP) against production `next build && next start` builds via `npm run perf -- --lighthouse`.

---

## 1. Before vs. After Targets (`4K Photo 3840×2160 + 4K Video 3840×2160`)

Test scene: `3840×2160` PNG site backdrop + `3840×2160` 60fps H.264 MP4 uploaded onto a `Curved Arc` LED wall (`35%` canvas coverage), plus interactive corner-handle dragging.

| Metric | Before (Canvas 2D) | After (WebGL2 + Workers) | Target | Status |
|---|---|---|---|---|
| Active Renderer | Canvas 2D (`renderDeformableMesh`) | WebGL2 (`WebGL2SceneRenderer`) | WebGL2 (with 2D fallback) | PASS |
| Compositor FPS (4K Photo + 4K Video) | `0.2 FPS` (v1.5 small box: `12.7 FPS`) | `90.0 FPS` (`GL 43.4 draws/s` on `rVFC`) | `>= 55 FPS` | PASS |
| Handle Drag Latency (`avg / p95`) | `5,336.5 ms / 5,413.0 ms` | `0.75 ms / 1.50 ms` | `< 16 ms` | PASS |
| Main-Thread Long Tasks (`> 50 ms`) During Drag | `18` tasks (max `6,380 ms`) | `0` tasks (max `0 ms`) | `0` | PASS |
| JS Heap Used / Total (CDP) | `11.0 MB / 20.1 MB` | `10.9 MB / 26.4 MB` | `< 600 MB` | PASS |
| Interactive Image Decode & Max Dim | Main-thread `<img>` (`3840×2160`) | Web Worker `createImageBitmap` (`<= 2560 px`) | Worker decode <= 2560 px | PASS |
| Editor Initial JS Transferred (gzip) | `348.3 KB` (`10` files; `next build` `356 KB`) | `180.8 KB` (`10` files; `next build` `185 KB`) | `< 300 KB` gzipped | PASS |
| Landing Initial JS Transferred (gzip) | `124.9 KB` (`8` files) | `122.2 KB` (`8` files, `prefetch={false}`) | Code-split from editor | PASS |

Notes:
- **On-Demand Video Scheduling (`B3`)**: `requestVideoFrameCallback` marks only the changed video texture dirty when a newly decoded `3840×2160` video frame arrives (`~43.4` GPU draws/sec for the 1s looping 4K clip) while main-thread `rAF` stays unblocked at `~90 FPS`. Static scenes perform `0` GPU redraws when idle.
- **Native vs. Interactive Memory**: Static images are decoded off-thread in `mediaDecodeWorker.ts` and downscaled to `<= 2560 px` on the long edge (`~14.7 MB` RGBA for 16:9 interactive photo), re-acquiring full `3840×2160+` native `ImageBitmap`s transiently only during `OffscreenCanvas` export (`4K` PNG verified `3840×2160`). Chrome OS-level multi-process RSS was not captured automatically in CDP without cross-origin isolation (`COOP`/`COEP`) or elevated `Win32_Process` queries; CDP JS Heap stayed `10.9 MB` (`26.4 MB` committed).

---

## 2. Production Lighthouse Scores (`next build && next start`)

| Route | Before Perf / FCP / LCP / TBT / CLS | After Perf / FCP / LCP / TBT / CLS |
|---|---|---|
| `/` (Landing) | **55** / `1,117 ms` / `24,331 ms` / `820 ms` / `0` | **94** / `921 ms` / `3,047 ms` / `58 ms` / `0` |
| `/editor` (Studio) | **76** / `933 ms` / `933 ms` / `1,154 ms` / `0.031` | **85** / `914 ms` / `914 ms` / `601 ms` / `0.031` |

Landing improvements (`55 -> 94`, LCP `24.3 s -> 3.0 s`, TBT `820 ms -> 58 ms`):
- Added `7–19 KB` WebP derivatives (`public/showcase/webp/`) for hero/workflow carousel cards while keeping `.png` sample photos intact for the editor.
- Removed render-blocking Google Fonts CSS `@import` in favor of built-in font variables (`0` CLS) and set `prefetch={false}` on `/editor` links.

Editor bundle improvements (`348.3 KB -> 180.8 KB` gzipped transferred, `-48%`):
- Code-split `jspdf` (`pdfProposal.ts`), `exifr`, and `shareStorage.ts` out of the initial `/editor` bundle into on-demand dynamic imports.

---

## 3. WebGL2 vs. Canvas 2D Parity (`B6`)

Measured at native photo resolution (`window.__renderFixture(doc)` vs. `window.__renderFixture(doc, { forceCanvas2d: true })`):

| Fixture Scene | Resolution | Pixels Diff (`> 2/255`) | Pixels Diff (`> 8/255`) | Target (`<= 2%`) |
|---|---|---|---|---|
| `auditorium-stage` | `4160 × 2340` | `0.674%` | `0.486%` | PASS |
| `brown-facade-convex` | `4160 × 2340` | `0.194%` | `0.125%` | PASS |
| `brown-facade-flat` | `4160 × 2340` | `0.338%` | `0.315%` | PASS |
| `feroze-storefront` | `4160 × 2340` | `0.247%` | `0.231%` | PASS |
| `ksfe-corner` | `1600 × 1200` | `1.134%` | `1.021%` | PASS |
| `window-opening` | `1600 × 1200` | `1.704%` | `1.519%` | PASS |

All **6 of 6** fixture scenes are within `<= 2%` pixel difference (`0.194%–1.704%`). Remaining small differences reflect intended WebGL2 shader improvements and GPU filtering:
1. **Viewing-Angle Brightness Falloff**: Fragment shader attenuates luminance gently using transformed 3D surface normal `abs(dot(normalize(u_R * N), normalize(-camPos)))` across curved arc strips and `90°` L-corner wings.
2. **Two-Pass Separable Bloom**: Quarter-resolution HDR-thresholded horizontal + vertical Gaussian blur composited additively around bright lit LED panels.
3. **True Projective Texture & Screen-Space Sub-Pixel LED Matrix**: Vertex shader projects solver 3D mm coordinates via `K[R|t]` so GPU `1/Zc` hardware rasterization avoids piecewise-affine triangle warping, while `dFdx`/`dFdy` screen-space pitch dots fade smoothly in above `1.5` screen px and anti-aliased `fwidth` seams align to cabinet UV boundaries.

### Fallback & Export Verification
- **Canvas 2D Fallback (`/editor?renderer=2d`)**: Verified `canvas[data-ledview-webgl="true"]` absent while Konva `PhotoLayer` + Canvas 2D `LedScreen` mesh render normally; baseline Canvas 2D fixture renders stay within `0.000%` of pre-WebGL goldens.
- **Native PNG & WebCodecs H.264 MP4 Export (`B4`/`B5`)**: Verified `3840×2160` deterministic PNG export via `OffscreenCanvas` (even with `<= 2560 px` interactive preview) and real `VideoEncoder` (`avc1.4d002a` / `avc1.4d0033`) + ISO BMFF `muxH264ToMp4` `.mp4` download with `1080p`/`4K`, `30`/`60 FPS` presets, live `%` progress, and Cancel support.
