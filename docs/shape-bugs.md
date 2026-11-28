# Shape Invariant Bug Diagnosis & Fix Log

## 1. Initial Reproduction (`npm run test:shapes` before fixes)

- Total checks executed: **1,583** (across all 5 shapes: `flat`, `curved`, `cylindrical`, `l-shape`, `custom`, 300 seeded random perspective layouts per shape + full browser UI/DPR event lifecycle).
- Total invariant failures reproduced: **1,323** (**1,269** unit/random-layout failures + **54** browser failures across DPR 1 & 2).

### Observed Pre-Fix Failure Summary

| Shape | Invariant | Pre-Fix Count | Reproduced Numbers / Sample Symptom |
|---|---|---|---|
| `cylindrical` | inv-5 (`handle <-> vertex <= 1px`) | 1,267 | Handle `TL (520.0, 292.0)` differed from WebGL vertex `(637.4, 288.4)` by **117.43 px**; `BR (1080.0, 608.0)` vs `(1110.3, 609.9)` (**30.33 px**) |
| `cylindrical` | inv-4 (`handle in canvas`) | 12 | `resize(12000x6000mm)` scaled pixel handles off-photo to `TL (-330.0, 75.0)` outside `[-160..1760]` |
| `cylindrical` | inv-6 (`switch size/center`) | 4 | Switching `flat -> cylindrical` jumped height **1.35x** (`> ±25%`) and center vertically **4.7%** |
| `flat`/`curved`/`l-shape`/`custom` | inv-6 (`switch size/center`) | 4 | Switching out of `cylindrical` jumped height **0.74x** (`< 0.75x`) |
| `flat`/`curved`/`l-shape`/`custom` | inv-5 (browser overlay alignment) | 36 | Konva `Group` / drag bounds ignored zoom, pan, and Konva DPR sync vs WebGL matrix (`gl (457.5, 202.5)` vs `konva (451.5, 214.5)`) |

---

## 2. Confirmed Root Causes & Applied Fixes

### Bug 1 — Cylindrical Mesh Unpinned to Handles & Unbounded Extrusion
- **Cause:** `buildCylindricalWing` (`src/lib/render/webgl/mesh3d.ts`) and `generateCylindricalMesh` (`src/lib/geometry/cylindrical.ts`) solved `solvePlanePose` with `useRecoveredAspect: false`, wrote `pinOffsets = 0`, used a partial `30°..90°` aperture smaller than user corners (`TL/TR`), and extruded `+R*cos(phi)` orthogonally even on steep oblique quads, pushing height `1.35x` taller and handles up to `117.4 px` away from mesh corners (and sideways to `-877 px` on oblique quads).
- **Fix:** Pinned the 4 silhouette corner anchors (`dTL..dBL`) to the cylinder ends (`phi = +/-90°`), passed real `(photoW, photoH, focal35mm, lensSource)` through `meshEngine.ts`, and bounded front bulge relative to camera depth and oblique displacement.

### Bug 2 — Physical Resize (`Width`/`Height`) Pushing Handles Off Photo/Canvas
- **Cause:** `updatePhysicalSpec` (`src/hooks/useEditor.ts`) scaled screen corners purely by `(targetWidth / prevWidth, targetHeight / prevHeight)` with `scaleGeometryAxes` without checking photo bounds. Entering `12000 x 6000 mm` scaled corners `3x`, pushing handles to `-330 px` off-canvas.
- **Fix:** Added [`fitGeometryHandlesInsidePhoto`](file:///c:/Users/kanap/ledview/src/lib/geometry/guards.ts) and [`guardGeometryInPhoto`](file:///c:/Users/kanap/ledview/src/lib/geometry/guards.ts) enforcing `[4%..96%]` fit on physical resizes, `10%` handle clamping on corner drags, and an in-photo Undo notice banner in `src/app/editor/page.tsx`.

### Bug 3 — Curved Wall Tight-Radius Depth Approaching Camera (`zc <= eps`)
- **Cause:** Tight curved wall radii on wide screens or close camera poses let curved arc vertices approach or cross behind `zc <= 0`, where `projectPoint` flips sign and explodes coordinates off-screen.
- **Fix:** Added [`solveSafeCurvedArcPose`](file:///c:/Users/kanap/ledview/src/lib/geometry/curvedPose.ts) shared by WebGL (`mesh3d.ts`), Canvas/Konva (`curved.ts`), and `ControlsPanel.tsx`. Enforces `minZc >= max(80mm, 0.15 * |t.z|)` by increasing radius via binary search and showing `"Curve reduced so the screen stays in front of the camera."`

### Bug 4 — Divergent Transform State, DPR Changes & Stale Stage Drag Bounds
- **Cause:**
  1. Konva and WebGL computed viewport/pan transforms separately, and `CanvasEditor` read `devicePixelRatio` once without syncing Konva layer `pixelRatio` on DPR changes (`1 <-> 2`).
  2. `LedScreen.tsx` `dragBoundFunc` (`handleCornerDragBound` & `handleGroupDragBound`) clamped Stage coordinates against unscaled photo bounds, failing under zoom/pan, and `<Group draggable={true}>` intercepted `Space + drag` pan gestures when over the screen (while `handleStageDeselect` cleared selection on pan).
  3. `getGeometryBounds` omitted `cols, rows, cabW, cabH, camCtx`, causing Konva badge/drag bounds to disagree with WebGL mesh bounds.
- **Fix:**
  1. Extracted [`ViewTransform`](file:///c:/Users/kanap/ledview/src/lib/camera/viewTransform.ts) (`photoToStagePx`, `stageToPhotoPx`, `getBackingCanvasSize`, `clampDpr`) shared by Konva Stage and `WebGL2SceneRenderer`, plus dynamic `matchMedia`/`resize` DPR sync.
  2. Updated `LedScreen.tsx` `handleCornerDragBound` and `handleGroupDragBound` to map Stage coordinates through `ViewTransform`, added `isStagePanning` pass-through so `Space + drag` pans cleanly without dragging or deselecting the screen, and aligned `getGeometryBounds` across `meshEngine.ts`, `LedScreen.tsx`, and `mesh3d.ts`.
  3. Added `"Reset screen"` button, `F` Fit shortcut, `"Find my screen"` off-viewport edge arrow button, and editable 35mm lens focal length in `ControlsPanel.tsx`.

## 3. Post-Fix Verification (`npm run test:shapes`)

- `Checks=1583`, **`unitFailures=0`**, **`browserFailures=0`** across all 5 shapes, all 300 seeded random layouts/shape, DPR `1` and `2`, zoom/pan, resize, undo/redo, focal change, radius clamp, and save/reload.
