# LedView Changelog

## v1.0.0 — Release Candidate / Initial v1.0 Release

### Geometry, Camera & Rendering
- Unified `computeArcSpec` cylindrical arc solver used simultaneously by canvas wireframe overlay, cabinet grid, WebGL2 strip mesh renderer, curved corner drag solver, and hardware build calculator.
- Zero-overlap `drawTexturedQuad` WebGL2 mesh renderer and 360-degree seam-safe wrap support for concave, convex, cylindrical column, 90-degree L-corner, and custom polygon LED screens.
- EXIF focal-length extraction, vanishing-line lens solver, two-point reference-object scale calibration, and per-corner residual diagnostics (`Photo accuracy: Good / Check corners / Set real size`).
- Golden pixel-diff visual regression suite (`npm run test:golden`) across 6 architectural scenes (`auditorium-stage`, `brown-facade-flat`, `brown-facade-convex`, `ksfe-corner`, `window-opening`, `feroze-storefront`).

### Editor Workflow & UI
- Complete token redesign: Paper & Ink light surface (`#F5F2EC` / `#16171A`) across home, documentation, and client portals; calibrated dark editor workbench (`#16171A` with high-contrast `#F0A03C` / `#16171A` accent Ink pairing).
- `IBM Plex Sans` + `IBM Plex Mono` tabular numerics (`spec-num`), minimum `13 px` text in studio controls, WCAG AA contrast across all interactive elements.
- 4-step workflow bar (`1 Photo` -> `2 Screen` -> `3 Size and product` -> `4 Send`), dismissible first-run inline guide, 1-click warning fixes, and responsive `< 768px` laptop notice on `/editor`.

### Calculation Engine v2
- Unit & locale preferences (`mm`, `m`, `ft-in`; `m²` or `sq ft`; `INR` default with Indian digit grouping `en-IN` or international formatting; editable tax rate defaulting to 18% with accountant verification note).
- Physical power circuit solver with serpentine allocation and R/Y/B 3-phase balancing (imbalance %), plus row-by-row data routing chains enforcing port pixel capacity and optional product max cabinets per chain.
- Spares & Bill of Materials generator explicitly labeling rule-of-thumb accessories as `"assumed"` when omitted from supplier datasheets.
- Operating-brightness power scaling, viewing-distance rule documentation, `fast-check` property invariants, independent Python cross-check (`npm run crosscheck`), and `/how-calculated` formula annex.

### Dealer Deliverables & Share Portal v2
- Deterministic branded A4 proposal PDFs (`Summary`, `Detailed`, `Technical` packs) with Day & Night scene renders, plain-language customer spec sheet, vector elevation drawing, power circuit & data port maps, Good/Better/Best comparisons, optional internal pricing sheet, and formulas/terms annex.
- To-scale `SVG` and `DXF` elevation downloads, exact-pixel PNG template + designer brief `ZIP` pack, and `XLSX` (4 sheets) + `CSV` procurement BOM exports.
- Customer approval workflow (`Approve this design` / `Request changes`) with dealer branding and 30-day expiration.

### Accounts, Sharing, Plan Gating & Security
- PostgreSQL SQL migration + Row Level Security (`supabase/migrations/001_init.sql`), magic-link auth endpoints, and local-autosave compatibility without sign-in.
- Server-side `/share/[id]` links with >=128-bit random IDs, expiry, revocation, view counters, and strict server-side `stripCostFields` enforcement ensuring customer responses never include dealer unit prices or tax amounts.
- Centralized plan gating (`src/lib/billing/gating.ts`), feature-flagged Razorpay Subscriptions & HMAC-SHA256 webhook verification (`BILLING_ENABLED=false`), rate limiting, `zod` input validation, Content Security Policy headers, `.ledview` `schemaVersion` 2 migrations, swappable `EmailProvider`, and privacy-friendly funnel telemetry.
