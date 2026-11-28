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
