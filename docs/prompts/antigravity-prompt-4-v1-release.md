# LedView v1.0: design, accurate numbers, signature exports, release

Work on a new branch `v1.0`. Commit after every phase with a clear message. After each phase run `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:golden`. Do not stop between phases unless a check fails and you cannot fix it. Never invent measurements, prices or product specs. Never mention any competitor by name anywhere on the site, in the FAQ, in the PDFs or in code comments that ship to users. Finish with one summary: what was done, what passed, what is unverified.

**Audience:** an LED dealer who has never seen this tool and wants to send a believable, buildable proposal to a customer. They are practical, not technical. Every screen must make sense to them without help.

---

## Phase 0. Verify and fix before restyling

1. Show `docs/perf-before-after.md` from Phase B and state which targets were missed.
2. Curve behaviour checklist. Test each case in the browser and fix any failure: (a) the radius slider changes sagitta smoothly with no jumps or flips; (b) concave and convex toggles mirror correctly; (c) dragging any corner keeps the arc attached to the handles; (d) the cylinder wrap rotates without seam tearing; (e) the cabinet grid follows the curve; (f) undo and redo restore curve parameters; (g) save and reload keeps everything. Add a Playwright test for each.
3. Replace the sample photo `sample-auditorium.png` (it is a synthetic render that already contains an LED wall) with real photos from `fixtures/photos/`. The empty editor offers 3 real sample photos as clickable thumbnails.
4. Remove developer artefacts from the UI: "1 DISPLAY · 1:1 MM", "HARDWARE BOM LIVE", "Phase 1.2" and "V1.1" labels, and the floating checklist that covers the canvas.

## Phase 1. Design system

Direction: **a precise, calm, technical-drawing look.** Warm paper, ink, one orange accent. No blue or cyan neon, no gradients, no glow, no glassmorphism, no pill-shaped everything, no emoji icons, no stock illustrations, no monospace for body text.

**Fonts:** IBM Plex Sans (400, 500, 600) for all UI and copy; IBM Plex Mono only for numbers in spec tables. Load with `next/font/google`, `display: 'swap'`, with system fallbacks. The current site renders in a default serif because the font did not load: add a Playwright test asserting the computed `font-family` of `h1` and `body` contains "IBM Plex Sans".

**Tokens** (define as CSS variables in one file, use only these):

```
Light (landing, share page, PDF):
--paper:#F5F2EC; --surface:#FFFFFF; --ink:#16181B; --ink-2:#5B6068; --line:#DDD8CE;
--accent:#C2410C; --accent-ink:#FFFFFF; --ok:#2F7D4F; --warn:#9A6700; --bad:#B42318;

Dark (editor):
--bg:#16171A; --panel:#1D1F22; --raised:#26282C; --edge:#34373C;
--text:#ECE9E3; --text-2:#A3A6A0; --accent:#F0A03C; --accent-ink:#1A1306;
--ok:#6CBF8A; --warn:#E3B341; --bad:#EF7B6E;
```

Rules: 8 px spacing grid; radius 6 px; borders 1 px; no shadows except one subtle shadow on dropdowns. Text sizes: landing body 17 px, editor body 14 px, editor labels 13 px, nothing below 12 px. Contrast AA everywhere (add axe checks). Click targets at least 40 px. Icons: Lucide, 1.5 stroke. Motion: 150 ms transitions only, respect `prefers-reduced-motion`. Status is never colour alone: use an icon and a word too.

## Phase 2. Landing page (simple, trustworthy, shows the problem and the fix)

Order of sections and the exact copy. Do not add hype words (banned: revolutionary, seamless, next-gen, cutting-edge, powerful, unlock, elevate, AI-powered, game-changing).

1. **Nav:** wordmark LEDVIEW, links How it works, Quote sheet, Pricing, FAQ, button "Open the editor".
2. **Hero** (left-aligned, text left, image right on desktop; stacked on mobile):
   - Eyebrow: "LED screen mockups for dealers"
   - H1: **"Show the wall they’ll approve. Quote the wall you can build."**
   - Sub: "Place an LED screen on your customer’s own building photo. Get the size, cabinets, power, weight and data ports on one sheet, and send a link they can open on any phone."
   - Buttons: "Try it on a sample photo" (primary), "Open the editor" (secondary). Small line under: "Runs in your browser. Free while in beta."
   - Image: one large before/after slider using a **real photo scene** (see below), with a one-line spec caption.
3. **"Three things that cost you the order"** (3 columns, plain text, no icons):
   - "The customer can’t picture it." A flat picture pasted on a wall doesn’t convince someone who is about to spend real money.
   - "The mockup isn’t what you can build." Screens drawn freehand don’t fit whole cabinets, so size, resolution and price change after the customer said yes.
   - "The numbers get rebuilt by hand." Cabinet counts, power and data ports in a spreadsheet, again for every revision.
4. **How it works** (3 steps, each with a real screenshot): 1 Add a photo of the site. 2 Draw the screen and set its real size. 3 Choose a product, check the quote sheet, send the link.
5. **What your customer receives:** screenshots of the share page (day and night, before and after, "Approve this design" button) and the first PDF page.
6. **What is on every quote sheet:** a table: Buildable size, Resolution, Cabinets (with spares), Power and circuits, Weight, Data ports, Viewing distance, Price (internal only).
7. **Your numbers, not ours:** "Product data starts as typical values, clearly marked. Add your supplier’s datasheet values once and every quote uses them."
8. **Pricing:** read plans from `src/config/plans.ts`. Do not invent prices: if a price is `null`, show "Free while in beta" and a "Tell me when plans launch" email field.
9. **FAQ** (no competitor names, no comparison tables): Do I need design skills? How accurate is the size from a photo? Where do the hardware numbers come from? Can I use my own logo and terms? Does my customer see my prices? Can my customer approve from the link? Which devices work? (Say only what is tested: "Build on a laptop. Customers can open shared links on any phone.") Where is my data stored?
10. **Closing:** "Make your next mockup one you can build." with the primary button. Footer: Terms, Privacy, Contact.

**Imagery:** real photos only. Use the five fixture scenes whose camera confidence is "high" (brown facade, auditorium stage, corner, window opening, storefront). Export them as WebP via a script `npm run showcase`, store in `public/showcase/`, set `width` and `height`, and lazy-load below the fold. If fewer than 3 scenes are "high", say so in the summary and use the best ones with an "Indicative" caption. No synthetic gradient renders anywhere.

**Performance and quality:** Lighthouse performance ≥ 90 and accessibility ≥ 95 on the landing page (production build), LCP < 2.5 s on a throttled connection, no layout shift, semantic headings, visible focus rings.

## Phase 3. Editor redesign (usable without training)

1. **Layout:** top bar with a 4-step guide: **1 Photo, 2 Screen, 3 Size and product, 4 Send.** The current step is highlighted and has one obvious primary button ("Upload photo", "Place screen", "Set real size", "Send to customer"). Replace the floating checklist with this guide.
2. **Left rail:** screen shapes with plain names and small shape thumbnails: Flat wall, Curved wall, Round column, Corner (90°), Custom shape.
3. **Right panel in three tabs:** **Quote** (default), **Look** (lighting, content, brightness), **Advanced** (lens calibration, hide-behind-object masks, catalog, units). Quote tab order: Size (large input) → Product (card) → four big result cards (Size, Resolution, Cabinets, Power) → collapsible details → actions (Copy, PDF, Share).
4. **Plain language:**

| Current | New |
|---|---|
| Topology shelf | Screen shape |
| Build sheet | Quote sheet |
| Occlusion masks / Hide behind object | Hide behind objects |
| Camera RMS, confidence | Photo accuracy: Good / Check corners / Set real size |
| Calibrate lens (vanishing lines) | Advanced: Improve photo accuracy |
| Scale: not set | Set real size (button) |
| Cab angle, sagitta | Keep, with tooltip "How much the wall curves" |

5. **Guidance:** every label has a tooltip in one plain sentence. Every warning has a one-click fix ("Switch to an outdoor 7,000-nit product"). Empty states say what to do next. First run shows a dismissible 5-line tour, not a modal wall.
6. **Accuracy signal:** one traffic-light chip with an icon and a word, plus a "Why?" link that explains in plain words (for example "Corner 2 may be off by about 14 px"). Per-corner residual markers stay in Advanced.
7. **Layout hygiene:** nothing may cover the canvas by default. Minimum text 13 px. Keyboard shortcuts stay.
8. **Mobile:** the editor on a phone shows "Open on a laptop to build mockups. Shared links and proposals work on phones." The landing page and share page must be fully responsive.
9. Playwright e2e of the whole dealer journey on the sample photo: upload, place, set size, choose product, share. Record the number of clicks and seconds; fail the test if the first quote takes more than 12 clicks.

## Phase 4. Calculation engine v2 (every number must be defensible)

Extend `src/lib/hardware/`.

1. **Units and locale:** settings for length (mm, m, ft-in), area (m² or sq ft), currency (default INR), number format (en-IN grouping such as 1,50,000, or international), tax rate (editable, default 18%, note "confirm with your accountant"). Store in user settings, apply in the UI, share page and PDFs.
2. **Power distribution map:** assign cabinets to circuits in physical runs, each circuit at most `volts × amps × margin`. Output circuit number per cabinet. Add optional three-phase balancing (R/Y/B) with load per phase and imbalance percent.
3. **Data routing map:** group cabinets into port chains row by row, each chain at most the port pixel capacity (650,000 default, editable per controller) and at most the product's max cabinets per chain if set. Output port and chain order per cabinet, controller count, and receiving-card count.
4. **Spares and BOM:** spare cabinets (default 2%, at least 1, editable), receiving cards, power supplies if the product defines them, cables by count rule, with quantities and a clear "assumed" label for anything not from the catalog.
5. **Typical power vs brightness:** typical load scales with the operating brightness set in the Look tab; document the formula and let the dealer edit the factor.
6. **Price:** per cabinet or per sq ft or per m² (dealer choice), plus structure, installation, controller, spares, tax; internal view and customer view. Customer-facing output never contains cost fields (strip on the server in Phase 6).
7. **Viewing distance:** show minimum and comfortable ranges with the rule stated and editable.
8. **Tests:** keep the existing exact tests; add property tests (fast-check): ports × capacity ≥ pixels; circuits × capacity ≥ load; area = cabinets × cabinet area; unit conversions round-trip; custom polygons never exceed bounding-box cabinets. Add an **independent cross-check**: a small Python script `scripts/crosscheck.py` that recomputes 25 random configurations and compares with the TypeScript results (tolerance 1e-9 for counts, 0.01% for physics). `npm run crosscheck` must pass.
9. **Transparency:** an "How these numbers are calculated" page and a PDF annex listing every formula and every assumption.

## Phase 5. Signature exports (what a dealer can send that most mockup tools do not)

I have not verified what other tools offer, so do not claim uniqueness in the product copy. Build these:

1. **Branded proposal PDF** with templates: *Summary* (1 page), *Detailed* (3 to 4 pages), *Technical pack*. Dealer profile (logo, colours, company, contact, terms, validity date, quote number, customer name), saved per user. Pages: cover with day and night mockup; "What you are getting" in customer language (size in m and ft, resolution as a plain-words description, comfortable viewing distance, brightness suitability); technical page; optional price page; assumptions and photo-accuracy statement ("Indicative" when scale is not verified).
2. **To-scale elevation drawing** of the wall with numbered cabinets, overall dimensions and curve parameters: vector PDF page, plus **SVG and DXF** download (for the dealer's engineer or structural team).
3. **Power and data maps** as drawings: cabinets coloured by circuit and by data port with numbers, plus a summary table.
4. **Options comparison:** one page comparing up to three products or pitches for the same wall (resolution, viewing distance, power, weight, price). The dealer picks Good, Better, Best.
5. **Content template pack** (ZIP): a PNG at the wall's exact pixel resolution with cabinet grid, centre cross and safe area; a plain-text brief for the customer's designer with the exact pixel size, aspect, frame rate advice and file formats; the day, night and before/after PNGs.
6. **Procurement sheet:** XLSX and CSV BOM with quantities, spares and (internal) prices.
7. **Share page v2:** dealer branding, expiry date, Day/Night, Before/After, quote summary, and an **"Approve this design" / "Request changes"** form with name, comment and timestamp that notifies the dealer by email. No prices on the page.
8. Every export carries the photo-accuracy status and the typical-specs label. Exports are deterministic (same input, same bytes apart from the timestamp field).

## Phase 6. Accounts, server-side sharing, plans

1. **Stack:** Supabase (Auth, Postgres, Storage) with Row Level Security, accessed from Next.js route handlers. Email magic-link login. Keep local autosave working for logged-out use.
2. **Server-side share links:** store project JSON and a compressed photo; link id is an unguessable random id (≥ 128 bits); support expiry, revoke and view count. The server builds the public payload and **strips every cost field**; add a test proving no price appears in any response of `/share/*`.
3. **Approval endpoint** with rate limiting and basic validation; email the dealer (use a provider interface so the provider can be swapped).
4. **Plans:** `src/config/plans.ts` with free and pro tiers (limits and flags, prices `null` until set). Free tier: limited saved projects and a small footer mark on exports. Gating lives in one module.
5. **Billing behind a feature flag** `BILLING_ENABLED` (default off): provider-agnostic interface, Razorpay Subscriptions implementation with a signed webhook that updates the plan. Read the current Razorpay documentation before implementing; do not hard-code prices. Test with the provider's test mode only.
6. Secrets only from environment variables; add `.env.example`; nothing secret in the repo. Add a CSP, rate limiting on public endpoints, and input validation (zod) on every route.
7. Versioned project files: `.ledview` has `schemaVersion` and migrations from older versions with tests.
8. Basic monitoring: error reporting (Sentry or equivalent via env flag) and privacy-friendly analytics events for the funnel: photo added, screen placed, size set, product chosen, PDF exported, share created, share opened, share approved.
9. Pages: Terms, Privacy, Contact (draft text, marked "to be reviewed by a lawyer before launch").

## Phase 7. v1.0 release gate

Tag `v1.0.0` only if all of these pass, otherwise tag `v1.0.0-rc` and list the failures:

- Unit, property, cross-check and golden tests pass; the Playwright journey passes in Chromium, Firefox and WebKit.
- Landing page Lighthouse performance ≥ 90, accessibility ≥ 95 (production build). Editor: 4K video ≥ 55 FPS on integrated graphics, no long task over 50 ms during drags (from `npm run perf`).
- Axe reports no serious or critical issues on landing, editor and share pages.
- No competitor name anywhere (add a test that greps `src/`, `public/` and generated PDFs for a configurable banned-words list).
- No synthetic gradient images anywhere on the site.
- All exports open correctly (PDF, SVG, DXF, XLSX, ZIP) and carry the accuracy status.
- A fresh user completes the e2e journey in 12 clicks or fewer.
- `CHANGELOG.md`, `docs/known-issues.md` and `docs/calculations.md` written.

## Out of scope for v1.0 (do not build)

Phone editor layout, automatic occlusion masks, automatic corner detection, multi-screen video sync, 4K MP4 timeline editing, teams and roles, multi-language UI, a public API.
