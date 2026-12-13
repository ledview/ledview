# LedView v1.7: trustworthy camera, then a WebGL renderer

Work in the existing repo on a new branch. Commit after every numbered step. After each step run `npx tsc --noEmit`, `npm run lint`, `npm test`. Do not delete the Canvas 2D renderer until the WebGL one passes the golden tests. Do not invent measurements.

## Why

The v1.6 export report shows 5 of 6 scenes at "low" camera confidence with reprojection errors of 15 to 132 px, and `ksfe-corner` reporting exactly 0.00 px as "medium". Curves cannot be called accurate until the camera is. Separately, 4K video runs at about 12.7 FPS in Canvas 2D.

## Phase A: Camera solver v2 (do this first, then stop for review)

**A1. Diagnose before changing anything.** Add `npm run diag:camera`. For every fixture scene print: the 4 corner pixels, the aspect ratio assumed by the solver, the focal length used and its source, the orthogonality metrics `|r1·r2|` and `|r1|/|r2|`, the reprojection RMS, and the worst corner. Write one plain sentence per scene explaining why the error is large (for example "assumed aspect 2.00, quad implies 1.47"). Also explain why `ksfe-corner` gives 0.00 px: if the solver was skipped for L-corners, say so. Commit this output as `docs/camera-diagnosis.md`. Do not change solver code until this exists.

**A2. Recover the true aspect ratio from the quad.** When real size is unknown, do not assume an aspect. With corners `m1` top-left, `m2` top-right, `m3` bottom-left, `m4` bottom-right as homogeneous pixel coordinates and `B = K⁻ᵀ K⁻¹`:
`k2 = ((m1 × m4)·m3) / ((m2 × m4)·m3)`, `k3 = ((m1 × m4)·m2) / ((m3 × m4)·m2)`,
`n2 = k2·m2 − m1`, `n3 = k3·m3 − m1`,
`aspect (width / height) = sqrt( (n2ᵀ B n2) / (n3ᵀ B n3) )`.
Verify against synthetic tests before trusting it (see A6); if a sign or ordering is wrong, fix it until the tests pass. Use the recovered aspect to build the reference rectangle. Then snap the cabinet layout to the nearest whole-cabinet grid that matches it, and show both "recovered aspect" and "buildable aspect". A real measurement later sets only the absolute size.

**A3. Lens calibration tool (optional step in the editor).** If EXIF focal length is missing, the dealer can draw two pairs of lines that are parallel in the real world and orthogonal to each other (for example two horizontal building edges and two vertical edges). Compute the two vanishing points `v1`, `v2` and the focal length `f = sqrt( −(v1 − c)·(v2 − c) )` with `c` the image center. Show "Lens: from vanishing lines" with the focal in 35 mm equivalent. If the result is unstable (vanishing points near infinity, or the product is non-negative), say so and keep the assumed 26 mm.

**A4. Honest error reporting.** Reprojection error must come from independent data: re-project the reference rectangle corners and, where available, extra user-marked points (for example the dealer's reference line endpoints). For L-corner, solve both planes and report the residual of the shared spine edge. Never print `0.00 px`; if the true error is below 0.05 px print "< 0.05 px (4 points define the fit)" and cap confidence at "medium" unless extra points exist.

**A5. Confidence and UI.** Thresholds relative to the image diagonal: high < 0.15%, medium < 0.4%, low otherwise. In the editor, draw a small arrow at each corner showing its residual direction and size so the dealer can fix the worst one. Show the badges (Scale, Lens, Camera confidence) at the top of the Build Sheet.

**A6. Tests.**
- Synthetic scenes: known `K, R, t`, random rectangles from 4:3 to 3:1, yaw from 0° to 40°, ±1 px corner noise. Assert recovered aspect within 3% and focal within 10% when A3 inputs are exact.
- A degenerate case (frontal, no perspective) must report aspect from corner distances, not NaN.
- L-corner synthetic test with a known 90° spine.

**A7. Re-run the scenes** and regenerate `exports/report.md`, adding columns: recovered aspect, buildable aspect, focal (35 mm eq.), lens source, worst-corner residual. Target: at least 4 of 6 scenes "high", none above 8 px. Where a scene is still low, say which input would fix it.

**Scene config fixes:** do not hide warnings. For `window-opening`, choose an environment and product that match each other (or keep the warning and say it is intentional). For `feroze-storefront`, if the demonstration is "direct sun", keep the washout warning.

**Stop after Phase A.** Show the new report, the diagnosis file and test results. Wait for approval before Phase B.

## Phase B: WebGL renderer (performance)

Targets, measured before and after and written to `docs/perf-before-after.md`:
- 4K photo plus 4K video: at least 55 FPS on an integrated-GPU laptop (currently 12.7).
- Drag latency under 16 ms per frame while moving a handle.
- No main-thread task over 50 ms during a drag (PerformanceObserver long tasks).
- Memory under 600 MB with 4K media.
- Editor initial JS under 300 KB gzipped (code-split the editor from the landing page).

**B1. Renderer.** New `src/lib/render/webgl/`. One WebGL2 canvas under the existing Konva overlay (keep Konva only for handles and UI). The photo is a texture: a working copy downscaled to at most 2560 px on the long side for interactive use, the original for export. Each screen is a mesh whose 3D vertices come from the solver (Part 3 of v1.6) and are projected in the vertex shader with `K[R|t]`, so texture interpolation is perspective-correct and the adaptive-subdivision workaround can go.

**B2. LED shader.** In the fragment shader: content texture with mipmaps; LED dot pattern at the true pixel pitch that fades out when dots are smaller than 1.5 screen pixels; cabinet seams from cabinet UVs; brightness curve from the selected product's nits and the lighting environment; ambient washout and skylight gradient using the corrected presets; brightness falloff with viewing angle (roughly `cos` of the angle to the normal); a cheap two-pass bloom on bright pixels; occlusion masks sampled from an alpha texture so people and poles stay in front.

**B3. Render on demand.** A dirty flag and `requestAnimationFrame`: draw only when something changed or video is playing (use `requestVideoFrameCallback`). Dragging a handle updates uniforms and the mesh only for the affected screen; rebuild meshes only when size or radius changes, debounced.

**B4. Workers.** Decode and downscale images with `createImageBitmap` in a worker; use `OffscreenCanvas` for export. Nothing heavy on the main thread.

**B5. Export.** PNG at native resolution from the same shader, deterministic. MP4: WebCodecs `VideoEncoder` (H.264, 1080p or 4K, 30 or 60 FPS) with an MP4 muxer, fallback to MediaRecorder WebM. Progress bar and cancel.

**B6. Fallback and parity.** Feature-detect WebGL2; keep the Canvas 2D path as fallback. Update golden images; WebGL output must be within 2% pixel difference of the Canvas path on three scenes, except for intended improvements (angle falloff, bloom), which must be listed.

**B7. Perf script.** `npm run perf` (Playwright plus CDP) that records FPS with 4K video, drag latency, memory and long tasks, and prints a table. Also run Lighthouse on the landing page and the editor.

## Definition of done

Phase A: report shows at least 4 of 6 scenes "high", tests pass, diagnosis committed. Phase B: all targets met or each miss explained with numbers, golden tests pass, fallback works, perf table committed. Finish with a list of anything unverified.

## Later (do not build now)

Backend share links and accounts, mobile layout, automatic occlusion masks and auto-fit corners, product catalog import, pricing and quotes.
