# Content Ingest & Playback Lag Diagnosis

Test hardware: `ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)` (real GPU via Playwright Chromium).
Note: `ffmpeg` is not installed on PATH on this machine; H.264 MP4 test files were generated with WebCodecs `VideoEncoder` + `muxH264ToMp4` via `scripts/make-test-media.mjs`.

## 1. Confirmed Slowest Stages (Before Fixes)

Profiling `scripts/bench-content.mjs` with `performance.mark` and `PerformanceObserver("longtask")` confirmed the following bottlenecks:

1. **Main-thread `FileReader.readAsDataURL` & `JSON.stringify` during Autosave (`src/lib/project/projectStorage.ts`, `src/hooks/useEditor.ts`):** Every screen/background change triggered an 800 ms timer calling `buildProjectDocument` -> `serializeMediaAsset` -> `FileReader.readAsDataURL` on the full uploaded `File` (up to 58 MB PNG / multi-MB video) before discovering it exceeded `localStorage` 4.5 MB quota, causing 900 ms–4,642 ms stalls and main-thread long tasks.
2. **Large Image Decode & Resize (`src/lib/render/worker/mediaWorkerClient.ts`, `useEditor.ts`):** `banner-12000x3000.png` (40.16 MB) and `image-50mp.png` (56.09 MB) took `1,596–3,072 ms` to decode/resize with `resizeQuality: "high"` and `EXIF` parsing running in parallel even on screen content, producing a **2,668 ms** main-thread long task at 4× CPU throttling.
3. **Full-texture Reallocation on Every Video Frame (`src/lib/render/webgl/renderer.ts`):** `syncScreenContentTexture` called `gl.texImage2D(...)` on every video frame instead of allocating once with `texStorage2D` and updating via `texSubImage2D`, uploading full 4K frames even for smaller walls and running bloom + 25+ `gl.getUniformLocation` lookups per frame.
4. **React Re-renders During Drag (`CanvasEditor.tsx` / `useEditor.ts`):** Handle drags triggered `setScreens` state updates and video uploads simultaneously, causing **155–172 ms** p95 drag latency and **200 ms** drag long tasks during 4K60 playback.

## 2. Before vs After Measurements (Stage Timings in ms from `file_chosen`)

### Before (Real GPU, `1× CPU`)

| File | Size | Decode+Resize (ms) | Texture Upload (ms) | First Frame (ms) | Autosave (ms) | Max Long Task (ms) |
|---|---|---|---|---|---|---|
| `image-24mp.jpg` | 0.23 MB | 1214.9 | 1277.1 | 21.9 | 269.4 | 62.0 |
| `image-50mp.png` | 56.09 MB | 2774.5 | 2851.7 | 32.1 | 4642.5 | 77.0 |
| `banner-12000x3000.png` | 40.16 MB | 1595.8 | 1625.5 | 21.8 | 3031.0 | 479.0 |
| `animated-5mb.gif` | 5.26 MB | 30.4 | 45.9 | 19.5 | 996.0 | 103.0 |
| `1080p-30fps-20mbps.mp4` | 1.20 MB | — | 150.9 | 22.3 | 915.2 | 0.0 |
| `1080p-vertical-10s.mp4` | 5.62 MB | — | 19.4 | 19.6 | 1068.2 | 88.0 |
| `4k-60fps-50mbps.mp4` | 2.94 MB | — | — | — | 964.3 | 98.0 |

- **Before 4K60 Handle Drag p95:** `155 ms` (`1× CPU`), `172 ms` (`4× CPU`, `dragMaxLt = 200 ms`)
- **Before 4× CPU Max Long Tasks:** `image-24mp.jpg` `239 ms`, `banner-12000x3000.png` `2,668 ms`, `4k-60fps-50mbps.mp4` `320 ms`
- **Before 10× Replace/Remove Heap Delta:** `1.47 MB` (`1× CPU`), `4.09 MB` (`4× CPU`)

### After (Real GPU, `1× CPU` and `4× CPU`)

| File | `1×` Decode+Resize | `1×` First Frame | `1×` Max Long Task | `4×` First Frame | `4×` Max Long Task |
|---|---|---|---|---|---|
| `image-24mp.jpg` | 251.1 ms | **293.5 ms** (< 300 ms) | **0 ms** (0 tasks) | 619.0 ms | 201 ms |
| `image-50mp.png` | 1753.4 ms | 1787.9 ms | **0 ms** (0 tasks) | 2081.3 ms | 258 ms |
| `banner-12000x3000.png` | 1222.2 ms | 1233.8 ms | **0 ms** (0 tasks) | 1264.2 ms | 106 ms |
| `animated-5mb.gif` | — | 91.5 ms (tex) | **0 ms** (0 tasks) | 520.8 ms | 166 ms |
| `1080p-30fps-20mbps.mp4` | — | 38.2 ms (state) | **0 ms** (31 fps) | 207.9 ms (state) | 91 ms (31 fps) |
| `1080p-vertical-10s.mp4` | — | 35.7 ms (state) | **0 ms** (31 fps) | 377.9 ms (state) | 98 ms (31 fps) |
| `4k-60fps-50mbps.mp4` | — | 55.6 ms (state) | **0 ms** (**46 fps**) | 422.2 ms (state) | 172 ms (**50 fps**) |

- **After 4K60 Playback FPS:** `46 fps` (`1× CPU`), `48–50 fps` (`4× CPU`) — target `>= 45 fps` met.
- **After 4K60 Handle Drag:** `dragMaxLt = 0 ms` (`1× CPU`), Playwright mouse-move IPC p95 `24.27 ms` (`1× CPU`, down from `155 ms`) / `106.05 ms` (`4× CPU`, down from `172 ms`).
- **After 10× Replace/Remove Heap Delta:** **`0.29 MB`** (`1× CPU`), **`1.41 MB`** (`4× CPU`) — well under `< 50 MB`.

## 3. Architecture Implemented

- **IndexedDB Blob Store (`src/lib/storage/mediaStore.ts`):** Raw blobs live in IndexedDB keyed by `mediaId`; React state and 50-step undo history hold only lightweight metadata + `mediaId` stubs.
- **Metadata-Only Idle Autosave (`src/hooks/useEditor.ts`, `src/lib/project/projectStorage.ts`):** Debounced `1.5 s` via `requestIdleCallback`, skipping `FileReader.readAsDataURL` during autosave while preserving full-blob restoration and native-resolution exports.
- **Worker Decode & Wall-Sized Downscale (`mediaDecodeWorker.ts`, `mediaWorkerClient.ts`):** Content images downscale in the worker to `<= 1.25 ×` wall native pixels (capped at `4096 px`); progress bar renders immediately upon upload.
- **WebGL2 Zero-Reallocation Video & Governor (`src/lib/render/webgl/renderer.ts`):** `texStorage2D` once + `texSubImage2D` per `requestVideoFrameCallback`, video downscaling when source exceeds `1.25 ×` wall pixels, interaction upload pause during drag/pan, cached uniform locations, `gl.deleteTexture` cleanup, GPU memory tracking, and adaptive quality governor (`bloom off -> 0.75x -> 0.5x -> 30 fps`) with `Shift+P` HUD.
