# LedView v1.5 — Core User Flows & Click Counts

Exact click/interaction counts from a cold landing page (`/`) or empty editor (`/editor`) load.

---

## 1. First Mockup (Landing → Sample Photo → Screen Placed → Content Applied)

| Step | Action | Clicks | Location |
|---|---|---|---|
| 1 | Click **`Try with a sample photo`** (or `Open the editor` + `Try Sample Photo`) | **1** | `/` Hero -> `/editor?sample=auditorium` |
| 2 | Click a model in **Topology Shelf** (e.g. `Flat 4P` or `Curved Arc`) | **1** | `LeftSidebar.tsx` |
| 3 | *(Optional)* Drag the 4 corner handles onto the wall | *(drag)* | `CanvasEditor.tsx` |
| 4 | Click **`Upload Artwork / Video onto Screen`** and select file | **1** (+OS dialog) | `ControlsPanel.tsx` -> `LED Content` |
| 5 | Click **`Export PNG`** in header | **1** | `ExportButton.tsx` |

**Total Clicks:** **3 clicks** to first screen with sample photo; **4 clicks** to download exported PNG mockup.

---

## 2. Accurate Scale (Quick Mode vs Reference Line Mode)

### Option A: Quick Mode + Flat Quad Homography Aspect Recovery
| Step | Action | Clicks | Location |
|---|---|---|---|
| 1 | Select screen on canvas or in `Displays` list | **1** | `LeftSidebar.tsx` / `CanvasEditor.tsx` |
| 2 | Click **`Target W (mm)`** input, type known width (e.g. `6000`), press `Enter` | **1** (+typing) | `ControlsPanel.tsx` -> `Size & Set Scale` |
| 3 | Click **`Auto-Ratio`** to recover true height from the 4 perspective corners | **1** | `ControlsPanel.tsx` |

**Total Clicks:** **3 clicks** (updates `Scale: quad homography, ±5%`).

### Option B: Reference Object Line Calibration from Photo
| Step | Action | Clicks | Location |
|---|---|---|---|
| 1 | Select reference preset (`Standard Door 2100mm`, `Person 1700mm`, or `Car 1500mm`) | **1–2** | `ControlsPanel.tsx` |
| 2 | Click **`Draw Line`** | **1** | `ControlsPanel.tsx` |
| 3 | Click start point of object on photo | **1** | `CanvasEditor.tsx` |
| 4 | Click end point of object on photo | **1** | `CanvasEditor.tsx` |

**Total Clicks:** **4–5 clicks** (automatically computes `mmPerPixel`, updates `widthMm` & `heightMm`, and sets `Scale: reference door, ±5%`).

---

## 3. Share Link (View-Only Client Preview)

| Step | Action | Clicks | Location |
|---|---|---|---|
| 1 | Ensure backdrop photo and at least 1 screen are present | — | `/editor` |
| 2 | Click **`Share`** button at bottom of `Buildable Specs` card | **1** | `ControlsPanel.tsx` |
| 3 | *(Link is auto-copied to clipboard and displayed below button)* Click the link to preview `/share?id=...` | **1** | `ControlsPanel.tsx` -> `/share` |
| 4 | On `/share`, click **`Night`** / **`Day`** or drag **Before / After** slider | **1** | `src/app/share/page.tsx` |
| 5 | *(Optional)* Click **`Revoke`** back in Inspector to disable the link | **1** | `ControlsPanel.tsx` |

**Total Clicks:** **1 click** to generate & copy share link; **2 clicks** to open preview.

---

## 4. PDF Export (1-Page A4 Technical Proposal)

| Step | Action | Clicks | Location |
|---|---|---|---|
| 1 | Ensure backdrop photo and at least 1 screen are present | — | `/editor` |
| 2 | *(Optional)* Select product in **`LED Product`** dropdown and environment in **`Lighting`** | **2–3** | `ControlsPanel.tsx` |
| 3 | Click **`PDF`** button at bottom of `Buildable Specs` card | **1** | `ControlsPanel.tsx` -> `pdfProposal.ts` |

**Total Clicks:** **1 click** from an active screen (immediately downloads `LedView-Export-YYYYMMDD-HHMM.pdf`).
