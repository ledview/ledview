# LedView v1.5 — Technical Debt, Hard-Coded Numbers, Assumptions & Silent Failures

---

## 1. Silent Failures & Bugs Observed

| Location | Issue | Impact |
|---|---|---|
| `src/lib/hardware/build.ts` (`gcd`) | `Math.max(1, NaN)` evaluates to `NaN`, causing `while (y !== 0)` in `gcd()` to loop infinitely if `targetWidthMm` or `targetHeightMm` is `NaN`. | Browser tab freeze if non-numeric/NaN reaches `computeBuild`. |
| `src/app/editor/page.tsx` (`?model=...`) | React 19 Strict Mode runs `useEffect` twice in dev, and `screens.length === 0` is true on both initial checks before state flushes, creating **2 duplicate screens** (observed in `warnings-visible-1440x900.png` -> `DISPLAYS (2)`). | Duplicate screen layer on `?model=` entry in dev mode. |
| `src/lib/project/projectStorage.ts` (`serializeMediaAsset`, `buildProjectDocument`) | `serializeMediaAsset` catches errors with `console.warn` and returns `dataUrl: undefined`, and `buildProjectDocument` omits `productId`, `showCabinetGrid`, `lightingEnv`, `scaleBadge`, and `statedViewingDistanceM` when serializing screens! | Saving/reloading a `.ledview` project silently drops product selection, lighting env, grid toggle, and scale badge. |
| `src/lib/share/shareStorage.ts` (`createShareLink`) | Stores full base64 JPEG data URLs for `before`, `afterDay`, and `afterNight` in `localStorage` (`ledview_shares_v1`) without catching `QuotaExceededError`. Also only works in the same browser origin. | Fails silently or throws if `localStorage` ~5MB quota is exceeded; share URLs cannot be opened on another device. |
| `src/components/editor/ControlsPanel.tsx` (`handleCopyQuotation`, `handleCreateShare`) | `navigator.clipboard.writeText(...).catch(() => {})` swallows clipboard permission errors; `Share` shows `"View-only link copied!"` even if clipboard write failed. | User thinks link was copied when browser blocked clipboard access. |
| `src/app/editor/page.tsx` + `LeftSidebar` + `ControlsPanel` (`390×844` mobile) | Editor layout uses fixed horizontal `flex` with `w-60` (240px) + `w-80` (320px) sidebars and no responsive breakpoint/drawer. | On mobile (`390×844`), center canvas collapses to `0px` and the right Inspector clips off-screen (confirmed in `editor-empty-390x844.png`). |
| `src/lib/hardware/build.ts` (`computeBuild`) | For `custom` polygon shapes, `cabinetCount` uses cell-polygon intersection, **but** `pixels.resolutionW/H` and `data.portsNeeded` still multiply bounding-box `cols * cabPx.w` × `rows * cabPx.h`. | Over-reports pixel count and data ports for sparse/triangular custom polygons. |
| `src/lib/hardware/build.ts` (`computeBuild`) | `0`, negative sizes, and `mainsVoltage = 0` clamp silently (`1` cabinet or `5,440` circuits) with no validation error or warning. | Misleading build sheet numbers on bad input. |

---

## 2. Hard-Coded Numbers & Magic Constants

| File | Constant / Value | What It Does |
|---|---|---|
| `src/components/editor/LeftSidebar.tsx` | `/ 500`, `* 0.15` | Footer `Hardware BOM` quick plaque divides every screen's `widthMm`/`heightMm` by hardcoded `500 mm` cabinets and `0.15 kW/cabinet` instead of reading `activeProduct.cabinetMm` and `maxWattsPerCabinet`. |
| `src/hooks/useEditor.ts` | `1280`, `720`, `0.35`, `9 / 16` | Default canvas virtual size when no backdrop is loaded (`1280×720`) and initial screen width (`35%` of backdrop at `16:9`). |
| `src/hooks/useEditor.ts` | `widthMm: 4000`, `heightMm: 2250`, `pitchMm: 2.5`, `productId: "typical-indoor-p25"` | Default physical dimensions and product for every newly added screen. |
| `src/lib/hardware/controllers.ts` | `DEFAULT_PORT_PIXEL_CAPACITY = 650_000` | Default 1G Ethernet port capacity (8-bit, 60 Hz). |
| `src/lib/hardware/build.ts` | `mainsVoltage = 230`, `circuitAmps = 16`, `designMargin = 0.8`, `structureAllowancePct = 10`, `3.412` | Electrical circuit and BTU/h constants. |
| `src/lib/hardware/lighting.ts` | `washoutAlpha` cap `0.72`, `contrast` floor `42%` | Heuristic washout mapping from `productNits / env.minNits`. |
| `src/lib/geometry/curved.ts` | `maxSagitta = max(avgHeight * 0.65, topChordLen * 0.25)`, `resolution = 12` | Heuristic perspective sagitta depth for curved arcs. |
| `src/lib/geometry/cylindrical.ts` | `15°` to `80°` wrap, `avgHeight * 0.28`, `resolution = 8` | Heuristic cylindrical wrap aperture and rim sagitta. |
| `src/lib/export/exportEngine.ts` | `MAX_VIDEO_DIM = 2560`, `fps = 30`, `duration = 5s` | Video recording resolution cap and default clip length. |
| `src/lib/scale/homographyScale.ts` | `fSq <= 100`, `recovered < 0.1 \|\| > 20` | Stability thresholds for 4-corner homography aspect ratio recovery. |

---

## 3. Assumptions & Architectural Debt

1. **No Server / Database**: Share links (`/share?id=...`), hardware catalogs (`ledview_hardware_catalog_v1`), dealer branding, and timing events all live exclusively in browser `localStorage` / `sessionStorage`.
2. **2D Canvas Affine Triangle Warping (`renderDeformableMesh`)**: Subdividing a mesh into `N×N` triangles on Canvas 2D works smoothly for static photos, but drops to **12.7 FPS** on a 4K video (`3840×2160`) because every frame re-rasterizes the 4K video texture on the CPU.
3. **Showcase PNGs on Landing Page**: `public/showcase/showcase_01..12.png` are ~600–920 KB PNGs instead of WebP, causing a **30.8 s** LCP in Lighthouse on dev server.
4. **Google Fonts via `@import` in `<style jsx global>`**: Used on `/` instead of `next/font/google`, contributing to `CLS 0.172`.
5. **10 Pre-Existing ESLint Warnings in `src/hooks/useEditor.ts`**: `react-hooks/exhaustive-deps` warnings around `setScreens`, `background`, `screens`, and `loadProjectFromDoc`.
6. **No Explicit `TODO` / `FIXME` Comments**: A codebase search shows `0` `TODO`/`FIXME` comments; all remaining gaps are structural as listed above.
