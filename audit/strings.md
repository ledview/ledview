# LedView v1.5 — User-Visible Strings, Errors & Tooltips Inventory

---

## 1. Landing Page (`src/app/page.tsx`)

- **Header**: `"LEDVIEW"`, `"v1.5 · Dealer Spec Studio"`, `"Workflow"`, `"Build Sheet"`, `"FAQ"`, `"Open the editor"`
- **Hero**: `"LEDVIEW"`, `"The mockup is also the buildable quote."`, `"Draw an LED screen on your customer's building photo. Get the size, cabinets, power and a quote."`, `"Try with a sample photo"`, `"Open the editor"`
- **Carousel**: `"Drag sliders to compare before and after"`, `"Before"`, `"After"`, `"Open"`, 6 card titles (`"Auditorium Curved Wall"`, `"Hotel Lobby Column"`, `"Retail 90° Corner"`, `"Stadium Perimeter Ribbon"`, `"Control Room Video Wall"`, `"Three-Wall Exhibition Room"`) and spec captions (`"12 × 12 cabinets · 7,200 × 4,050 mm · 7,680 × 4,320 px"`, etc.)
- **Aria labels**: `"Scroll examples left"`, `"Scroll examples right"`, `"Compare before and after for <title>"`
- **Workflow Section**: `"Photo to quote in three steps"`, `"STEP 01"`..`"STEP 03"`, `"Upload a photo or use ours"`, `"Draw the screen and set its size"`, `"Pick a product, read the build sheet, send the link"`
- **Build Sheet Table**: `"What you get on every project"`, `"Buildable Size"`, `"Resolution"`, `"Power & Circuits"`, `"Weight"`, `"Data Ports"`, `"Viewing Distance"`
- **Comparison Table**: `"Photoshop mockup vs LedView"`, `"Real size from site photo"`, `"Whole cabinets"`, `"Power & weight"`, `"Daylight honesty"`, `"Shareable client link"`
- **Beta Pricing & FAQ**: `"Pricing"`, `"Free while in beta"`, `"Frequently asked questions"` (5 Q&A pairs)
- **Footer**: `"© 2026 LEDVIEW · Buildable LED Screen Mockups"`, `"Editor"`, `"Sample Project"`, `"Specifications"`, `"FAQ"`

---

## 2. Editor Shell (`src/app/editor/page.tsx`)

- **Loading fallback**: `"Loading Canvas Engine..."`
- **Header**: `"Home"`, `"LEDVIEW"`, `"studio"`, `"Display"` / `"Displays"`, `"1:1 MM"`, `"90s Demo"`, `"Resume"`, `"Open"`, `"Save"`
- **Tooltips**: `"Undo (Ctrl+Z)"`, `"Redo (Ctrl+Y)"`, `"Watch 90-second walkthrough"`, `"Keyboard shortcuts (?)"`, `"Resume previously autosaved scene"`, `"Open an existing .ledview project file"`, `"Save scene to .ledview file & browser storage"`, `"Click to dismiss"`
- **First Quote Checklist**: `"First Quote Checklist"`, `"about 12 minutes · X/5 done"`, `"Place an LED screen"`, `"Set the real size (mm)"`, `"Choose a hardware product"`, `"Toggle the cabinet grid"`, `"Copy, PDF, or share link"`, tooltip `"Dismiss checklist"`
- **Modals**: `"Studio Shortcuts"` (8 keybindings), `"90-Second Dealer Quickstart"` (5 numbered steps), `"Close"`

---

## 3. Left Sidebar (`src/components/editor/LeftSidebar.tsx`)

- **Header**: `"Topology Shelf"`, `"5 Models"`
- **Model Buttons**: `"Flat 4P"` (`"FLAT"`), `"Curved Arc"` (`"CURV"`), `"360° Column"` (`"CYL"`), `"90° Corner"` (`"L-90"`), `"Custom Poly"` (`"POLY"`), `"+ New Screen"`
- **Tooltips**: `"Active topology is <label>"`, `"Morph selected screen into <label>"`, `"Add new <label> to scene"`, `"Add another LED screen to canvas"`, `"Add a new flat display layer"`, `"Hide display"` / `"Show display"`, `"Delete display"`
- **Layers & BOM**: `"Displays (N)"`, `"Add"`, `"[No displays in scene]"`, `"Hardware BOM"`, `"LIVE MM"`, `"AREA"`, `"CABS"`, `"POWER"`

---

## 4. Center Canvas (`src/components/editor/CanvasEditor.tsx`)

- **Floating Dock**: `"Move"`, `"Rotate"`, `"Scale"`, `"Fit"`
- **Dock Tooltips**: `"Move & Drag Handle Mode (Shortcut: T)"`, `"Rotate Mode (Shortcut: R)"`, `"Scale Mode (Shortcut: S)"`, `"Zoom Out"`, `"Zoom In"`, `"Reset Pan & Zoom"`
- **Reference Scale Banner**: `"Click start point of a known object (e.g., door frame, car, person)"`, `"Click end point of the reference object"`, `"Cancel"`
- **Empty State**: `"Photo to Buildable Quote in 3 Steps"`, `"Drop a site photo or start immediately with a sample architectural photo."`, `"1. Upload"`, `"2. Draw"`, `"3. Read Specs"`, `"Upload Site Photo"`, `"Uploading..."`, `"Try Sample Photo"`, `"Quick samples:"`, `"Retail Corner"`, `"Hotel Lobby"`, `"Control Room"`, `"JPG / PNG / WebP"`, `"MP4 / WebM"`
- **Indicators**: `"Motion Backdrop (60fps)"`, `"Scroll to zoom • Space+Drag to pan • T/R/S to switch mode"`

---

## 5. Right Inspector (`src/components/editor/ControlsPanel.tsx`)

- **Header**: `"Build Sheet"`, tooltip `"How real-world dimensions were calibrated"`
- **Backdrop**: `"Site Backdrop"`, `"Replace"`, `"Upload Site Photo / Video"`, tooltip `"Site photo or looping video used as the installation backdrop"`, `"Remove backdrop"`
- **Screen Actions**: `"Reset"`, tooltips `"Toggle real cols × rows cabinet seam overlay through the perspective mesh"`, `"Reset warp to rectangle"`, `"Hide"` / `"Show"`, `"Delete screen"`
- **Product Picker**: `"LED Product"`, `"Edit Catalog"`, `"Typical spec — confirm with supplier datasheet"`, placeholder `"Search pitch, nits, indoor..."`, tooltip `"Select real LED cabinet hardware to compute exact buildable size, resolution, power & weight"`
- **Size & Scale**: `"Size & Set Scale (mm)"`, `"Auto-Ratio"`, `"Target W (mm)"`, `"Target H (mm)"`, `"Drew X × Y mm → buildable A × B mm"`, `"Calibrate from photo object:"`, `"Draw Line"` / `"Drawing..."`, presets `"Standard Door (2100mm)"`, `"Person Height (1700mm)"`, `"Car Height (1500mm)"`
- **Tooltips**: `"Target size in mm. Snaps to whole hardware cabinets automatically."`, `"Recover true aspect ratio from the 4 perspective corners"`, `"Aspect Locked"` / `"Aspect Unlocked"`, `"Draw a line over a known object in the photo to calibrate real-world scale"`
- **Modifiers**: `"Curvature"` (`"inside"`, `"outside"`, `"arch"`), `"Column Spin"`, `"Polygon (N pts)"` (`"triangle"`, `"quad"`, `"chevron"`, `"hexagon"`)
- **Content & Lighting**: `"LED Content"`, `"Remove"`, `"Upload Artwork / Video onto Screen"`, `"Lighting (Physically Based)"`, `"Indoor / Stage"`, `"Indoor Windows"`, `"Outdoor Shade"`, `"Direct Sun"`, tooltip `"Physically based simulation using the selected product's real nits against ambient light"`
- **Build Sheet Rows**: `"Buildable Specs"`, `"Size"`, `"Cabinets"`, `"Area"`, `"Pixels"`, `"Standard"`, `"Power (Max)"`, `"Power (Typ)"`, `"Heat"`, `"Weight"`, `"Data Ports"`, `"Viewing"`, tooltip `"Rule of thumb: minimum = pitch in metres, comfortable = 2–3×"`
- **Pitch Buttons & Share**: `"Copy"` / `"Copied"`, `"PDF"`, `"Share"`, `"View-only link copied!"`, `"Revoke"`, `"[No display selected]"`, `"Add Display"`
- **Catalog Modal**: `"Dealer Hardware Catalog (N)"`, `"Close"`, `"Import JSON / CSV"`, `"Export JSON"`, `"Export CSV"`, `"Reset Defaults"`, `"Imported N products."`, `"Import failed."`, `"Reset to typical defaults."`

---

## 6. Export Button (`src/components/editor/ExportButton.tsx`)

- **Labels**: `"Export PNG"`, `"Export MP4"`, `"Exporting..."`, `"Recording X%..."`, `"PNG (Native Res)"`, `"JPG (Native Res)"`, `"Video (MP4/WebM)"`
- **Tooltips**: `"Upload backdrop media and add an LED screen to export"`, `"Export synchronized animated video mockup (MP4 / WebM)"`, `"Export full-resolution PNG image mockup"`, `"Choose export format (PNG, JPG, or Video)"`

---

## 7. Share View (`src/app/share/page.tsx`)

- **States**: `"Loading proposal view..."`, `"Share link not found"`, `"This LedView mockup link may have expired or been cleared from this browser."`, `"Back to LedView"`, `"Link Revoked"`, `"This customer preview link has been revoked by the dealer."`
- **Header & Viewer**: `"LedView Client Preview · View Only"`, `"Day"`, `"Night"`, `"Before"`, `"After (day/night)"`, `"Buildable Hardware Specification"`, `"Typical spec — confirm with supplier datasheet"`

---

## 8. Errors & Warnings (`src/hooks/useEditor.ts`, `src/lib/hardware/build.ts`, `src/lib/hardware/catalog.ts`, `src/lib/export/exportEngine.ts`, `src/lib/export/pdfProposal.ts`)

- **`useEditor.ts`**: `"Failed to load video file."`, `"Failed to load image file."`, `"Please upload a valid image (JPG, PNG, WebP) or video (MP4, WebM, MOV)."`, `"Failed to load background media. Please try another file."`, `"Could not load sample photo. Please upload your own site photo."`, `"Content must be an image (JPG, PNG, WebP) or video (MP4, WebM, MOV)."`, `"Failed to load content file. Please try another file."`, `"Cannot export: Please upload a site photo or video first."`, `"Cannot export: Place at least one LED screen on the photo."`, `"Failed to export mockup."`, `"Failed to parse project file."`
- **`build.ts` Warnings**:
  - `content_aspect_crop`: `"Content aspect (X) is wider than wall (Y) by Z% — sides will be cropped or top/bottom letterboxed."`
  - `content_aspect_letterbox`: `"Content aspect (X) is taller than wall (Y) by Z% — top/bottom will be cropped or sides pillarboxed."`
  - `pitch_too_coarse`: `"Viewing distance (X m) is closer than rule-of-thumb minimum (Y m) for PZ — individual pixels may be visible."`
  - `insufficient_nits`: `"<Product> (X nits) is below the recommended A–B nits for <Env>. Screen will wash out."`
  - `non_ip65_outdoor`: `"Outdoor environment selected with <IP> rated product. Minimum IP65 weatherproofing is required outdoors."`
  - `curve_radius_tight`: `"Drawn curve radius (X m) is tighter than product minimum (Y m)."`
  - `power_over_limit`: `"Peak power (X kW) exceeds set limit (Y kW)."`
  - `weight_over_limit`: `"Total weight (X kg) exceeds set limit (Y kg)."`
- **`catalog.ts`**: `"Catalog JSON must be an array of products."`, `"Invalid product entry: <name>"`, `"CSV must contain a header row and at least one product row."`, `"Invalid dimensions on CSV row <n>"`, `"No valid product rows found in CSV."`, `"Unable to initialize 2D rendering context for export canvas."`, `"Could not initialize canvas for PDF mockup render."`
