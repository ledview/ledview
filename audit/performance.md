# LedView v1.5 — Performance & Lighthouse Audit

Measured against the running Next.js 15.5.29 (`next dev --turbopack`) server at `http://localhost:3000` using Lighthouse 13.6.0 (`--only-categories=performance,accessibility,best-practices`) and headless Chrome (`--enable-precise-memory-info`).

---

## 1. Lighthouse Scores (Dev Server)

| Page | Performance | Accessibility | Best Practices | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---|---|---|---|---|---|---|
| Landing (`/`) | **38** | **98** | **100** | 1.0 s | 30.8 s | 1,770 ms | 0.172 | 4.0 s |
| Editor (`/editor`) | **71** | **98** | **100** | 1.0 s | 1.0 s | 2,150 ms | 0.031 | 2.7 s |

### Key Bottlenecks Observed
1. **Landing LCP (30.8 s)**: `CAROUSEL_MOCKUPS` loads 6–12 unoptimized PNG files from `public/showcase/showcase_01..12.png` (~600–920 KB each) instead of compressed WebP assets.
2. **TBT (1,770 ms – 2,150 ms)**: Measured against `next dev --turbopack` (unminified React 19 + Konva dev bundles). Production `next build && next start` will materially reduce TBT.
3. **Landing CLS (0.172)**: Caused by external Google Fonts (`IBM Plex Sans` / `IBM Plex Mono`) loaded via `@import url(...)` inside `<style jsx global>` rather than `next/font/google`.

---

## 2. 4K Photo + 4K Video Load, FPS & Memory Benchmark (`/editor`)

Test setup: `3840×2160` PNG backdrop uploaded onto `CanvasEditor` + `3840×2160` WebM looping video (`28,157` bytes) applied to a `Curved` LED screen mesh, measured over `2.05 s` (`requestAnimationFrame` loop).

| Metric | Measured Value | Notes |
|---|---|---|
| Landing DOMContentLoaded | **1,193 ms** | `http://localhost:3000/` |
| Editor DOMContentLoaded | **1,288 ms** | `http://localhost:3000/editor` |
| Live Canvas FPS (4K photo + 4K video) | **12.7 FPS** (`26` frames / `2.05 s`) | `hasActiveVideo` triggers `layerRef.current?.batchDraw()` every frame, CPU-rasterizing `N×N` affine triangle warps from a 3840×2160 `<video>` onto 2D Canvas. |
| JS Heap Used | **44.2 MB** | `performance.memory.usedJSHeapSize` |
| JS Heap Total | **69.8 MB** | `performance.memory.totalJSHeapSize` (limit `4,192 MB`) |

### Performance Risk Summary
- **4K Video Playback**: CPU 2D canvas triangle-mesh warping (`renderDeformableMesh`) drops from 60 FPS to **12.7 FPS** when texture-mapping a 4K video element every frame. Downscaling active video preview frames or using WebGL would be required for 60 FPS 4K video.
- **Image Format**: Converting `public/showcase/*.png` to WebP is required to hit the landing page `Performance ≥ 90` target.
