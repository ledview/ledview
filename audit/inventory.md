# LedView v1.5 — Complete UI & Route Inventory

Generated without modifying source code by auditing `src/app/page.tsx`, `src/app/editor/page.tsx`, `src/app/share/page.tsx`, `src/components/editor/LeftSidebar.tsx`, `src/components/editor/CanvasEditor.tsx`, `src/components/editor/ControlsPanel.tsx`, `src/components/editor/ExportButton.tsx`, and `src/hooks/useEditor.ts`.

---

## 1. Routes

| Route | Component | Purpose | Query Params |
|---|---|---|---|
| `/` | `src/app/page.tsx` (`Home`) | Product landing page (`#F4F3EF` background, `#111214` ink, `#0B7285` accent), Before/After carousel, 3-step guide, Build Sheet table, comparison table, beta pricing, FAQ. | None |
| `/editor` | `src/app/editor/page.tsx` (`EditorPage`) | 3-panel interactive LED simulation & quote studio. | `?model=curved_stage\|column_wrap\|corner_90\|custom_poly\|multi_screen\|flat_wall`, `?sample=auditorium` |
| `/share` | `src/app/share/page.tsx` (`ShareViewPage`) | View-only customer pitch page with Day/Night toggle, Before/After drag slider, and price-free Build Sheet. | `?id=<shareId>` (from `localStorage` key `ledview_shares_v1`) |

---

## 2. Landing Page (`/`) Controls

| Element / Control | Location | Default State | Action |
|---|---|---|---|
| Nav links (`Workflow`, `Build Sheet`, `FAQ`) | Header | Anchor links | Smooth scroll to `#workflow`, `#specs`, `#faq`. |
| `Open the editor` (Header / Hero / Pricing) | Header, Hero, FAQ | Link | Navigates to `/editor`. |
| `Try with a sample photo` | Hero | Link | Navigates to `/editor?sample=auditorium` (auto-loads `/showcase/showcase_01.png`). |
| Carousel Prev / Next (`<` / `>`) | Above carousel | Idle | Scrolls horizontal carousel by `±464px`. |
| Before/After range slider (×6 cards) | Each `BeforeAfterCard` | `splitPct = 62%` | Adjusts `clipPath` split between `beforeImg` and `afterImg` (`5` to `95`). |
| `Open` link (×6 cards) | Each `BeforeAfterCard` footer | Link | Navigates to `/editor?model=<item.model>`. |
| Footer links (`Editor`, `Sample Project`, `Specifications`, `FAQ`) | Footer | Links | Navigates to `/editor`, `/editor?sample=auditorium`, `#specs`, `#faq`. |

---

## 3. Editor (`/editor`) — Top Header Bar (`src/app/editor/page.tsx`)

| Control | Default | Action |
|---|---|---|
| `Home` link | `/` | Navigates back to landing page (`/`). |
| `Undo` (`Undo2` icon) | Disabled (`canUndo = false`) | Reverts last `screens` mutation (up to 50 steps; `Ctrl+Z`). |
| `Redo` (`Redo2` icon) | Disabled (`canRedo = false`) | Re-applies undone `screens` mutation (`Ctrl+Y` / `Cmd+Shift+Z`). |
| Display Count Pill | `0 DISPLAYS · 1:1 MM` | Read-only live display count indicator. |
| `90s Demo` button | Closed | Opens `90-Second Dealer Quickstart` modal. |
| `?` Help button | Closed | Opens `Studio Shortcuts` modal (`?` key). |
| `Resume` button | Visible only when `hasAutosavedProject && !background && screens.length === 0` | Restores `ledview_autosave_project` from `localStorage`. |
| `Open` button | Enabled | Opens hidden `.ledview,.json` file picker and calls `loadProjectFromFile`. |
| `Save` button | Disabled when `!background && screens.length === 0` | Downloads `.ledview` JSON file and writes to `localStorage` autosave. |
| Error dismiss pill | Hidden unless `error !== null` | Displays error message; click calls `clearError()`. |
| `Export PNG` + dropdown (`ExportButton.tsx`) | Disabled until `background && screens.length > 0` | Primary click exports auto (`MP4/WebM` if animated else `PNG`). Dropdown exports `PNG (Native Res)`, `JPG (Native Res)`, or `Video (MP4/WebM)` when animated. |

---

## 4. Left Sidebar (`src/components/editor/LeftSidebar.tsx`, `w-60`)

### 4.1 Topology Shelf (5 Models + Add)
| Button | Default / Code | Action |
|---|---|---|
| `Flat 4P` | `FLAT` | Morphs selected screen to `flat`, or adds a new `flat` screen (`4000×2250mm`, `P2.5`). |
| `Curved Arc` | `CURV` | Morphs selected screen to `curved` (`curveIntensity: -35`, `curveMode: "inside"`), or adds new. |
| `360° Column` | `CYL` | Morphs selected screen to `cylindrical` (`curveIntensity: 40`), or adds new. |
| `90° Corner` | `L-90` | Morphs selected screen to `l-shape` (6-point dual-facet corner), or adds new. |
| `Custom Poly` | `POLY` | Morphs selected screen to `custom` (multi-point ear-clipped polygon), or adds new. |
| `+ New Screen` | Dashed button | Always adds a new `flat` screen to the scene (`addLedScreen("flat")`). |

### 4.2 Scene Layers (`Displays (N)`) & Hardware BOM Plaque
| Control | Default | Action |
|---|---|---|
| `+ Add` button | Enabled | Calls `onAddScreen("flat")`. |
| Layer Row | Selected row highlighted `#38e1ff` | Sets `selectedId` to this screen. |
| Eye (`Eye` / `EyeOff`) | `visible: true` | Toggles `screen.visible`. |
| Trash (`Trash2`) | Enabled | Deletes screen (`onRemoveScreen(screen.id)`). |
| `Hardware BOM` footer plaque | `0.0m² \| 0x \| ~0.0kW` | Read-only cumulative area, 500mm-estimated cabinet count, and power across all screens. *(Note: uses hardcoded 500mm divisor in `LeftSidebar.tsx` rather than selected `Product.cabinetMm`.)* |

---

## 5. Center Canvas (`src/components/editor/CanvasEditor.tsx`)

| Control / State | Default | Action |
|---|---|---|
| Floating Glass Dock: `Move` (`T`) | Active (`"move"`) | Corner drag warps perspective; dragging body translates screen. |
| Floating Glass Dock: `Rotate` (`R`) | Inactive | Dragging rotates screen around center. |
| Floating Glass Dock: `Scale` (`S`) | Inactive | Dragging scales screen proportionally around center. |
| Zoom Out (`-`) / `%` / Zoom In (`+`) / `Fit` | `100%`, `panOffset: {0,0}` | Zooms stage (`0.4×` to `3.5×`) or resets to `100%` centered. |
| Empty State: `Upload Site Photo` | Shown when `!photo` | Opens file picker (`JPG, PNG, WebP, MP4, WebM, MOV`). |
| Empty State: `Try Sample Photo` | Shown when `!photo` | Fetches `/showcase/showcase_01.png` as `sample-auditorium.png`. |
| Empty State quick samples | Shown when `!photo` | Loads `Retail Corner`, `Hotel Lobby`, or `Control Room` sample images. |
| Reference Line Mode Banner | Shown when `isReferenceScaleMode` | 2-click line measurement over photo; `Cancel` aborts. |
| Interactive Konva `Stage` | `draggable` when deselected or `Space` held | Wheel zooms view; `Alt+Wheel` scales screen; drag & drop uploads backdrop. |
| First Quote Checklist (overlay) | Visible until dismissed or `5/5` done | Tracks `placed`, `scaled`, `product`, `grid`, `shared` in `localStorage`. |

---

## 6. Right Inspector — Build Sheet (`src/components/editor/ControlsPanel.tsx`, `w-80`)

| Section / Control | Default | Action |
|---|---|---|
| **Site Backdrop**: `Upload` / `Replace` / `Trash` | `null` | Uploads, replaces, or removes background `MediaAsset`. |
| **Screen Identity**: `Grid` (`cols×rows`) toggle | `showCabinetGrid: true` | Toggles real computed `cols × rows` cabinet seam overlay on mesh & export. |
| **Screen Identity**: `Reset Warp` (`RotateCcw`) | Enabled | Resets screen corners to clean rectangle. |
| **Screen Identity**: `Eye` / `Trash` | `visible: true` | Toggles visibility or deletes selected screen. |
| **LED Product**: Product dropdown + search | `typical-indoor-p25` (`1,200` nits) | Searches catalog by name, brand, env, pitch; updates `productId` and `pitchMm`. |
| **LED Product**: `Edit Catalog` modal | Closed | Allows editing `environment` and `nits`, importing JSON/CSV, exporting JSON/CSV, or resetting defaults. |
| **Size & Set Scale**: `Auto-Ratio` button | Visible for `flat` + `photo` | Calls `recoverFlatQuadAspectRatio` via 4-corner homography and updates `heightMm`. |
| **Size & Set Scale**: `Target W (mm)` / `Lock` / `Target H (mm)` | `4000`, `locked: true`, `2250` | Updates `physicalSpec` on blur/Enter; Aspect Lock scales the paired dimension proportionally. |
| **Size & Set Scale**: Reference Preset + `Draw Line` | `Standard Door (2100mm)` | Starts 2-point photo ruler calibration (`Door 2100`, `Person 1700`, `Car 1500`). |
| **Curvature** (`curved` only): `inside` / `outside` / `arch` + slider | `-35%`, `"inside"` | Adjusts arc sagitta (`-100` to `+100`) and floor/arch behavior. |
| **Column Spin** (`cylindrical` only): slider | `0°` | Rotates column wrap (`0°` to `360°`, step `5°`). |
| **Polygon** (`custom` only): `-` / `+` + `triangle` / `quad` / `chevron` / `hexagon` | `4` pts | Adds/removes vertices or applies preset polygon geometry. |
| **LED Content**: `Upload` / `Replace` / `Remove` | `null` | Uploads image or looping video onto the deformed LED mesh. |
| **Lighting (Physically Based)**: 4 env buttons | `indoor_windows` | Switches `lightingEnv` (`indoor_dark`, `indoor_windows`, `outdoor_shade`, `direct_sun`) and simulates washout using product's real nits. |
| **Buildable Specs** readout | Live | Displays `Size`, `Cabinets`, `Area`, `Pixels`, `Standard`, `Power (Max)`, `Power (Typ)`, `Heat`, `Weight`, `Data Ports`, `Viewing`, plus `Warnings`. |
| **Pitch Actions**: `Copy` / `PDF` / `Share` | Enabled (`PDF`/`Share` require `photo`) | Copies spec text, downloads A4 PDF (`exportPdfProposal`), or creates `/share?id=...` link with `Revoke` button. |

---

## 7. Share View (`/share`) Controls (`src/app/share/page.tsx`)

| Control | Default | Action |
|---|---|---|
| `Day` / `Night` toggle | `"day"` | Switches between daytime and dimmed-ambient night render. |
| Before/After range slider | `65%` | Clips `beforeDataUrl` over `afterDayDataUrl` / `afterNightDataUrl`. |
| `Back to LedView` (when missing) | Link | Navigates to `/`. |
