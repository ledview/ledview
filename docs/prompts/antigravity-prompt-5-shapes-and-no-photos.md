# LedView: fix the shapes, remove every demo photo, replace them with real tool output

Work on the current branch. Commit after every phase. After each phase run `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:golden`. Do not guess causes: diagnose first, write what you found, then fix. Do not stop between phases unless a check fails and you cannot fix it. End with one summary: done, passed, unverified.

## Phase 1. Screens going off the screen (all shapes)

**Reported:** after choosing the Curved wall (and possibly other shapes) the screen sometimes jumps far outside the photo or the viewport. It works sometimes.

**1a. Reproduce before changing code.** Write a Playwright + unit harness `npm run test:shapes` that, for each of the 5 shapes (flat, curved, column, corner, custom), performs each of these events and after every event checks the invariants below: add screen on a fresh photo; switch from another shape to this one; change radius; change width and height; change product; change lens focal length; drag each corner; drag the whole screen; undo and redo; zoom and pan the canvas; resize the window; change devicePixelRatio (1 and 2); save and reload. Use a seeded random generator for 300 random corner layouts per shape (deterministic). Print every failing combination to `docs/shape-bugs.md` with the event sequence and the numbers.

**Invariants (all must hold after every event):**
1. Every mesh vertex has camera-space depth greater than a small epsilon (nothing crosses or goes behind the camera).
2. No NaN or Infinity anywhere in vertices, handles or uniforms.
3. The projected bounding box of the screen intersects the photo, and its centre lies inside the photo.
4. Every handle is inside the visible canvas.
5. The Konva handle layer and the WebGL layer use the same photo-to-canvas matrix (zoom, pan, DPR). A handle is always within 1 px of the corresponding mesh vertex.
6. Switching shape keeps the screen centre within 5% of the photo size and its apparent size within ±25%.
7. Same inputs give the same output (deterministic).

**1b. Likely causes to check (confirm each, do not assume):** the camera pose is not re-solved when the physical size, radius or product changes, so the translation scale no longer matches; the arc sagitta is large compared with the plane depth so edge vertices pass the camera; shape switching rebuilds handles from a fixed default instead of the current centre; after the WebGL renderer the canvas and overlay disagree on zoom, pan or DPR; a degenerate quad makes the aspect recovery return NaN.

**1c. Fixes required:**
- One source of truth for the view transform, shared by WebGL and Konva.
- Re-solve the pose whenever physical size, radius, lens or corners change.
- Safe default placement: a new screen is centred in the visible viewport, chord width about 35% of the photo width, aspect from the product grid.
- Curvature limiter: if any vertex would fall closer than a safe fraction of the plane depth to the camera, increase the radius until it is safe and show the message "Curve reduced so the screen stays in front of the camera."
- Keep-in-view guard: if invariant 3 fails after an action, animate the screen back to a safe position and offer Undo.
- Add a "Find my screen" edge arrow when a screen is outside the viewport (click to centre it), a "Fit" shortcut (F), and a "Reset screen" button.
- Handles clamp to the photo plus a 10% margin.

## Phase 2. Round column rebuilt correctly

The current column model uses four corner anchors and draws a hump-shaped mesh. A cylinder is not a quad. Replace it.

**Model:** the dealer marks the **visible silhouette** of the column with four handles: top-left, top-right, bottom-left, bottom-right at the widest points of the column. Controls: **Ellipse openness** (0 to 0.35, how round the top and bottom edges look; default from the photo's apparent camera height, editable), **Spin** (0 to 360°, rotates the content around the column), **Visible side** shown only for the front half.

**Geometry:** for φ from −90° to +90°: `x(φ) = cx + r·sin φ`, `y_top(φ) = y_top_center − k·r·cos φ`, `y_bottom(φ) = y_bottom_center − k·r·cos φ`, with `r` the half width in pixels and `k` the openness. Texture `u = (φ + spin) / 360°` so content wraps around the full circumference with cosine compression near the edges. Hide the back half. Subdivide so each segment is under about 12° and every cabinet seam falls on a column boundary.

**Physical model:** the circumference is `cols × cabinet width`. Show diameter `= circumference / π`. Let the dealer enter a real diameter or circumference and snap to whole cabinets. Rigid cabinets approximate the column as a polygon: show the angle per cabinet `θ = cabW / R` and warn when it exceeds the product's limit (default 15° for rigid cabinets, no limit for flexible modules). Offer a one-click fix: "Switch to a flexible module product."

**Rendering:** the cabinet grid, pixel texture, brightness and occlusion masks all follow the cylinder; seam lines must be continuous. Top and bottom ends show as plain dark edges without caps.

**Tests:** cylinder geometry matches the closed form to 0.1%; spin of 360° returns the same frame; seam continuity at φ = ±90°; invariants from Phase 1 hold; golden image on a synthetic backdrop (a plain grey rectangle, not a photo).

## Phase 3. Remove every demo photo; add professional, photo-free components

**Rule:** no photograph appears anywhere in the product or the marketing site, and there is no "sample photo" feature. The dealer's own uploaded photos are fine inside their own projects only.

**3a. Remove:**
- Every file in `public/` and `public/showcase/` that is a photo, plus all references.
- The "Try it on a sample photo" buttons, the sample thumbnails, the "Open this site" link, the sample project, and any tour step that depends on a photo.
- The fixtures: keep `fixtures/photos/` out of the build (not in `public/`, not imported by the app). Tests that need a photo use a generated plain backdrop.
- Add a Playwright test: on `/`, `/share/*` (demo) and the empty editor, `document.images` contains no raster images (inline SVG only, plus the favicon), and a build-output scan fails if any file from `fixtures/photos` is bundled.
- The social card (OG image) is generated from the drawing component, not a photo.

**3b. Landing page hero layout bug:** the hero image currently overlaps the headline and paragraph (the text runs under the image at widths around 1440 px). Use a two-column grid with `minmax(0, 1fr)`, a fixed gap, and fluid type with `clamp()`. Verify at 390, 768, 1024, 1280, 1440 and 1920 px with Playwright screenshots; no overlap at any width.

**3c. New components (build once, reuse everywhere; all drawn in SVG from the real calculation engine, style: thin 1 px ink lines on warm paper, orange for the single highlight):**

1. **Live wall drawing (hero).** A true-to-scale **elevation drawing** of an LED wall: cabinet grid with numbered cabinets, dimension lines with arrows and values, a hatched wall behind it, and an engineering **title block** (LEDVIEW · Drawing LV-0001 · Scale 1:50 · Rev A · product · date). Tabs below it switch layers: **Size**, **Power** (cabinets coloured by circuit, with patterns as well as colours), **Data** (port chains with arrows).
2. **"Try the numbers" calculator, bound to the drawing.** Inputs: width, height (m or ft), product (catalog, typical values marked), environment. The drawing and the results update live using `computeBuild`: buildable size, resolution, cabinets, spares, power, circuits, weight, data ports, viewing distance, and a one-line plain-English summary. This is the main demonstration of the product.
3. **Shape diagrams:** five small technical line drawings (flat elevation; curved wall in plan view with radius, sagitta and angle per cabinet; round column in plan view with circumference; 90° corner in plan view; custom polygon with cabinets cut by the outline). Used in the landing page "What you can model" section and as the editor's shape buttons.
4. **How it works:** three steps drawn as line diagrams, not screenshots: (1) a hatched rectangle labelled "Site photo"; (2) the same rectangle with four numbered corner handles and a dimension line; (3) the quote sheet table. Short caption under each.
5. **Document previews:** the PDF cover and the share page drawn with the real template components, filled with sample numbers, and with a **hatched box labelled "Customer site photo"** where the picture goes. It must read as a deliberate document preview, not a missing image.
6. **"How these numbers are calculated":** an expandable panel listing each formula with the live example from the calculator (cabinets, resolution, power, circuits, data ports, weight, viewing distance).
7. **"Your product data":** a small catalog table showing how typical values are marked and how a dealer edits them.

Keep all copy from `antigravity-prompt-4-v1-release.md`. Do not add any claim that is not true of the shipped product.

## Phase 4. Editor without photos

1. **Empty state:** a drawing-sheet style panel with a dashed drop zone ("Drop the site photo here, or choose a file"), the 3 numbered steps as small diagrams, and the five shape diagrams. No images.
2. **"Start without a photo" (plan mode):** opens the same elevation drawing component as the workspace. The dealer enters wall dimensions, chooses a shape and product, and gets the Quote tab, power and data maps, and the PDF with the elevation drawing in place of a photo. Later they can add a photo and the screen is carried over. This gives first-time users something to do in under a minute without any photo.
3. Update the first-run tour to use plan mode.

## Phase 5. Gate

- `npm run test:shapes` passes with zero invariant failures on all 5 shapes, including the 300 seeded random layouts per shape.
- Column unit and golden tests pass.
- No raster image on the landing page, empty editor or demo share page (tests from Phase 3a).
- Hero has no overlap at the six widths.
- Lighthouse landing page performance ≥ 90 and accessibility ≥ 95 (production build). Axe: no serious or critical issues.
- `docs/shape-bugs.md` lists each bug found, its cause and its fix.
- Write anything unverified in the summary.
