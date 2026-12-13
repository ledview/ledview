# Known Issues & Scope Notes (v1.0)

1. **Cloud Auth, Storage & Billing Require Environment Credentials at Runtime**
   - When `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, or `RAZORPAY_*` keys are unset, `/editor` continues saving locally via `localStorage` and `.ledview` file exports, share links fall back to local/process memory in development, emails route to the console/memory adapter (`EMAIL_PROVIDER=console`), and paid subscription endpoints remain disabled (`BILLING_ENABLED=false`).
   - Run `supabase/migrations/001_init.sql` against your Supabase Postgres database before enabling production cloud persistence.

2. **Software-Rasterized Headless Performance Variance**
   - In headless CI browsers lacking hardware GPU compositing, high-resolution 4K video texture uploads run on CPU fallback and report lower frame rates than native hardware WebGL2 laptops. Native Chromium/Edge/Firefox/WebKit on integrated/discrete GPUs handles video compositing in WebGL2.

3. **Two Fixture Scenes Remain Uncalibrated Scale ("Indicative")**
   - Out of 5 architectural site fixtures, 3 (`brown-facade`, `feroze-storefront`, `window-opening`) carry verified scale metadata; `auditorium-stage` and `ksfe-corner` display `"Indicative"` captions because known real-world reference dimensions were not independently surveyed.

4. **Draft Legal Notices**
   - `/terms`, `/privacy`, and `/contact` contain placeholder draft language marked **"to be reviewed by a lawyer before launch"** and must be finalized prior to commercial billing activation.

5. **Out of Scope in v1.0**
   - Phone editing layout, automatic object segmentation/masking, automatic building corner detection, multi-screen frame-accurate video sync, 4K timeline editing, multi-user organizations/roles, localization beyond EN, and public REST API keys.

6. **Remaining `npm audit --omit=dev` Advisories (Documented)**
   - `postcss` (`<=8.5.22`, high, transitive via `next`): remediation requires a breaking major upgrade to `next@16.5.1`; Next.js CSS build output is static at build time and never processes untrusted CSS at runtime.
   - `xlsx` (`*`, high, prototype pollution / ReDoS): no upstream fix available; mitigated because LedView only uses `xlsx` to write/serialize generated BOM workbooks (`aoa_to_sheet` + `write`), never to parse untrusted external spreadsheets.

7. **Privacy-Sensitive Fixtures & Reports Tracked in Git**
   - The following fixture photos, exported PNGs, and visual report PDFs/HTML are tracked in git:
     `fixtures/photos/{auditorium-stage,bench-interior,brown-facade,feroze-storefront,ksfe-corner,monarch-glass,window-opening}.jpg`,
     `exports/*.png`, `exports/*-buildsheet.pdf`, `exports/LedView_Visual_Design_Report.pdf`, and `LedView_Complete_Tool_Journey.{html,pdf}`.
   - Git history was not rewritten; `releaseGate.test.ts` verifies none of these files are ever copied into `public/` or `.next/static/`.
