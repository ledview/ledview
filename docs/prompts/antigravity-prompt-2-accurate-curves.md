# LedView v1.6: accurate curves, stable results, 7 real photo scenes

Work in the existing repo. Plan first, then implement part by part. After each part run `npx tsc --noEmit`, `npm run lint`, `npm test`, and report what changed and what you could not verify. Do not invent measurements: where a real-world dimension is needed, read it from `fixtures/scenes/measurements.json` (the owner fills this in) and show "Scale: not set" if it is missing.

## Goal

Mockups on real photos must be **physically correct and repeatable**: the same photo and the same inputs always produce the same picture, curves obey real arc geometry, and every scene shows how reliable it is.

## Part 1. Fix what blocks saved scenes (from the audit)

1. `computeBuild`: reject NaN, 0, negative sizes and 0 V with a typed validation error shown in the Inspector. No more silent clamping and no `gcd` infinite loop (guard with `Number.isFinite` and a max-iteration cap).
2. Project save/load: persist and restore `productId`, `lightingEnv`, `showCabinetGrid`, `scaleBadge`, `statedViewingDistanceM`, curve parameters, occlusion masks. Add a round-trip test: save, load, deep-equal.
3. `?model=` must create exactly one screen (guard the effect with a ref).
4. Default product must satisfy the default lighting (no red error on a fresh screen).
5. Sidebar BOM must read the active product, not hard-coded 500 mm and 0.15 kW.
6. Custom polygon: pixels and ports must use the counted cabinets, not the bounding box.
7. Aspect-aware snapping: when the requested size is within 3% of 16:9, offer "Nearest 16:9 build" using the 600 × 337.5 mm product, and show both options with resolution.

## Part 2. Camera solver (the foundation for accurate curves)

Create `src/lib/camera/`:

1. `intrinsics.ts`: focal length in pixels `f = (focal35mm / 36) * imageWidthPx` for landscape (swap for portrait). Principal point at image center, square pixels.
   - Read `FocalLengthIn35mmFilm` from EXIF (use `exifr`) when present.
   - If EXIF is missing (messaging apps strip it), default to 26 mm equivalent and show an editable "Camera FOV" control in the Inspector with the badge "Lens: assumed".
2. `planePose.ts`: given the 4 corner handles of a flat reference rectangle of known size (W mm × H mm), compute the homography `H`, then decompose with `K`:
   `r1 = λ K⁻¹ h1`, `r2 = λ K⁻¹ h2`, `r3 = r1 × r2`, `t = λ K⁻¹ h3`, with `λ = 1 / |K⁻¹ h1|`. Re-orthonormalise `R` with SVD.
   - Quality checks: `|r1·r2| < 0.15` and `| |r1| / |r2| − 1 | < 0.15`. If they fail, search focal length (±40% in 20 steps) for the minimum orthogonality error and report the result as "Lens: estimated".
   - Output `{K, R, t, reprojectionRmsPx, confidence: 'high'|'medium'|'low'}`.
3. `project.ts`: `projectPoint(P3d) → [x, y]` using `K[R|t]`. Coordinates: X along the wall to the right (mm), Y up (mm), Z toward the viewer (mm).
4. Unit tests on synthetic scenes: pick known `K, R, t`, project a known rectangle, add ±0.5 px noise, run the solver, assert recovered width and height within 2% and reprojection RMS < 1.5 px. Include a strong oblique view (35° yaw).

## Part 3. Curved displays from real arc geometry

Replace the heuristic `maxSagitta` and `resolution` code in `curved.ts` and `cylindrical.ts`.

1. Inspector inputs for a curved screen: arc length (always `cols × cabW`), **radius** (m) or central angle (°), direction (concave or convex). Derive and display: chord width, sagitta `s = R(1 − cos(θ/2))`, angle per cabinet `θ_cab = cabW / R`. Warn if `R < product.minCurveRadiusM` or `θ_cab` exceeds the product's lock angle (default 7.5°, editable in the catalog).
2. Geometry in 3D: `X = R sin φ`, `Z = ±R (1 − cos φ)` for `φ ∈ [−θ/2, θ/2]`, `Y` from 0 to `rows × cabH`. Concave: edges come toward the viewer. Cylinder: full 360° with `X = R sin φ`, `Z = R cos φ`, hide back faces.
3. Project every mesh vertex through `projectPoint` from Part 2. Columns must fall exactly on cabinet boundaries (at least 4 subdivisions per cabinet column).
4. **Perspective-correct texture mapping:** subdivide adaptively until every triangle's longest edge in screen space is ≤ 24 px (cap 64 × 64). Do not use fixed `N × N` affine triangles on curves.
5. The cabinet grid overlay and pixel texture must follow the same mesh, so seams stay straight in 3D.
6. Existing 4-handle drag stays for flat screens. For curved screens the 4 handles define the **chord rectangle in the wall plane**; the arc is then derived from the radius, not from dragging a bezier.
7. Tests: for R = 6 m, 10 cabinets of 500 mm, assert chord, sagitta, edge angle against closed-form values (tolerance 0.1%). Snapshot test: projected polyline of a known arc stays within 1 px of the reference.

## Part 4. Occlusion masks (needed for people, poles, trees)

1. Tool "Hide behind object": the dealer draws a polygon over anything in front of the screen (person, prop pole, projector, tree trunk). Support multiple polygons per scene, a feather of 0 to 4 px, undo and redo.
2. Render: screen layer is clipped by the union of the masks (`destination-out` on an offscreen canvas). Masks are saved in the project file.
3. Keep this manual for now. (Automatic segmentation is a later milestone.)

## Part 5. Stability and consistency

1. Deterministic rendering: no `Math.random()` in any render path, fixed device pixel ratio in export, fonts loaded before export, stable mesh sizing rules from Part 3.
2. Input guards: a curved screen cannot be dragged into a self-intersecting or non-convex chord; minimum size 1 cabinet; handles cannot leave the photo by more than 20%.
3. Reliability badge in the header of the Build Sheet and on exports: `Scale` (reference, quick, or none), `Lens` (EXIF, assumed, or estimated), `Camera confidence` (high, medium, low) with the reprojection error. If confidence is low or scale is not set, exports carry the banner "Indicative: size not verified".
4. Golden-image regression: Playwright script renders each scene below at 1600 px wide, DPR 1, and compares against `fixtures/golden/*.png` with 0.5% pixel tolerance. `npm run test:golden` must pass. `npm run golden:update` regenerates them.
5. Every fixture scene saves as `fixtures/scenes/<name>.ledview` and round-trips through load and save.

## Part 6. The seven photo scenes

Copy the photos into `fixtures/photos/` with these names (the owner will rename the originals): `window-opening.jpg`, `brown-facade.jpg`, `auditorium-stage.jpg`, `ksfe-corner.jpg`, `bench-interior.jpg`, `monarch-glass.jpg`, `feroze-storefront.jpg`. Create `fixtures/scenes/measurements.json` with one entry per photo: `{ "knownDimension": "...", "valueMm": null, "referenceNote": "" }`. Leave `valueMm` null until the owner fills it. Build scenes for the first five now, in this order:

| # | Photo | Shape | Product and lighting | Notes |
|---|---|---|---|---|
| 1 | `auditorium-stage` | Concave curved backdrop on the stage back wall (approx. x 370 to 1100, y 375 to 620 in the 1600 px image) | Indoor 500 × 500 P2.5, `indoor_dark` | Hero curve demo. Needs occlusion masks for the dancers, the hanging projector and the curtains |
| 2 | `brown-facade` | Flat outdoor wall on the large dark panel (approx. x 800 to 1340, y 300 to 500), then a second scene with a gentle **convex** curve | Outdoor 960 × 960 (add a P4 entry: 240 × 240 px, IP65, typical, editable), `outdoor_shade` | Cleanest, near-frontal photo: use it to validate accuracy first |
| 3 | `ksfe-corner` | 90° corner wrap on the blue and white corner above the sign | Outdoor 960 × 960 P6, `outdoor_shade` | Handle the CCTV pole with an occlusion mask |
| 4 | `window-opening` | Flat transparent LED in the window opening under the steel beam | Transparent 1000 × 500 P3.91, `direct_sun` | Two yellow props in front: use occlusion masks. Backlit: tests the daylight honesty |
| 5 | `feroze-storefront` | Flat wall on the upper white cladding, strong oblique view | Outdoor 960 × 960, `direct_sun` | Stress test for the camera solver (large yaw) |

Not now: `bench-interior` (no suitable wall surface) and `monarch-glass` (trees and reflections need automatic masking).

For each scene export `exports/<name>.png` at native photo resolution plus `exports/<name>-buildsheet.pdf`, and write `exports/report.md` listing per scene: camera confidence, reprojection error, scale source, buildable size, resolution, cabinets, power, weight, ports, warnings.

## Definition of done

- All unit tests and `npm run test:golden` pass.
- Every curved scene shows radius, sagitta and angle per cabinet, with a confidence badge.
- Re-running the export twice produces byte-identical PNGs.
- `report.md` is complete, with "Scale: not set" wherever `measurements.json` is empty.
- List anything unverified.

## Later (do not build now)

Backend share links, mobile layout, WebGL renderer and 4K video performance, landing page WebP and `next/font`, automatic occlusion (segmentation), product catalog import, pricing and quote pages, EXIF-less lens estimation from vanishing lines.
