# LedView: zero-lag content, production hardening, ship gate

This is the last prompt before launch. Work on branch `v1.0`. Commit after every phase. After each phase run `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:shapes`, `npm run test:golden`, `npm run crosscheck`. Diagnose before fixing and write what you found. Do not add features. New ideas go to `BACKLOG.md`. Add the five earlier prompts to `docs/prompts/`. End with one summary: done, passed, unverified.

## Phase 1. Lag when adding content to a screen

**Reported:** adding an image or video to an LED screen makes the tool lag. The owner wants no lag anywhere.

**1a. Why the current benchmark does not prove it is fast.** `npm run perf` used an 828 KB synthetic 4K video. A real customer video is 20 to 200 MB with high bitrate and often 60 fps. Build a realistic test set and re-measure:
- Script `scripts/make-test-media.mjs`: if `ffmpeg` exists, generate a 4K 60 fps H.264 file at about 50 Mbps with noisy detail, a 1080p 30 fps file at 20 Mbps, and a 10 s 1080p vertical file. If `ffmpeg` is missing, say so and generate the same files with WebCodecs in the browser.
- Images: a 24 MP JPEG, a 50 MP PNG, a 12000 × 3000 px banner, and a 5 MB animated GIF.
- Run each on the real GPU (not headless software), and also with CDP CPU throttling at 4×.

**1b. Profile the whole add-content path, stage by stage.** Add `performance.mark` around: file chosen, validation, read into memory, decode, resize, texture upload, first rendered frame, project state update, autosave, undo snapshot, React re-render of the inspector. Print a table of milliseconds per stage per file to `docs/content-lag.md`, plus the longest main-thread task. Do not guess: name the actual slowest stages.

**1c. Suspects to confirm or rule out (the handoff did not include the editor, upload and autosave code):**
1. `renderer.ts` calls `gl.texImage2D` for every video frame, which reallocates the texture each time. Allocate once with `texStorage2D` and update with `texSubImage2D`.
2. Video frames upload at full source resolution even when the wall is much smaller. A 4K frame is uploaded for a 2048 × 1280 wall.
3. The two-pass bloom runs at full viewport size every frame while video plays.
4. Large images call `generateMipmap` on the main thread at full size; content images may not go through the worker and downscale path used for photos.
5. The project state, undo history or autosave may copy or serialise media (base64, big objects) on every change.
6. React re-renders the whole editor and inspector on every pointer move or frame.

**1d. Required architecture (implement what the profile shows is needed):**
- **Ingest pipeline with instant feedback:** after file choice, show a placeholder and a progress state within 100 ms; all heavy work off the main thread. Images decode in the worker and are downscaled to at most 1.25 × the wall's native pixel size, capped at 4096 px; mipmaps are generated once. Keep the original blob for export.
- **Media never lives in React state or undo history.** Store blobs in IndexedDB keyed by id; state holds only ids and small metadata. Autosave is debounced (1.5 s), runs off the main thread (worker or `requestIdleCallback`), and writes only what changed.
- **Video path:** `texStorage2D` once, `texSubImage2D` per new frame, driven by `requestVideoFrameCallback`; upload only when a new frame exists; cap uploads at 30 fps when the frame budget is exceeded; **pause video uploads while the user drags handles or pans** and resume on release (interaction mode), keeping the last frame on screen. Exports use the original media.
- **Adaptive quality governor:** measure rolling GPU and frame time. When over budget step down: bloom off, then render scale 0.75, then 0.5, then video at 30 fps; step back up when there is headroom for 3 seconds. A small dev-only HUD (key `Shift+P`) shows level, fps and stage timings.
- **React discipline:** drag and zoom update refs and uniforms, not state; memoise the inspector; use `startTransition` for non-urgent inspector updates; no state updates per frame.
- **Memory:** release old textures and bitmaps (`close()`, `deleteTexture`) when content is replaced or removed; cap total GPU memory and warn above it.

**1e. Budgets (tests must enforce them, on the real GPU and with 4× CPU throttle):**
- Image content: first visible frame within 300 ms for the 24 MP JPEG; no main-thread task over 50 ms during ingest.
- Video content: progress shown within 100 ms; first frame within 2 s for the 4K file.
- While the 4K 60 fps file plays: handle drag p95 under 16 ms, no long tasks over 50 ms, at least 45 fps on the integrated GPU.
- Adding, replacing and removing content ten times in a row does not increase memory by more than 50 MB.
- Put the table in `docs/content-lag.md`, before and after.

## Phase 2. Round column and small editor fixes

1. **Column default is wrong:** the default silhouette is wider than tall (about 1.66 : 1) even though the physical column is Ø 1273 mm × 2250 mm (about 0.57 : 1), so it looks like a curved banner. Default silhouette aspect must equal Ø : H. When the dealer edits circumference or height, update the expected aspect; if the dragged silhouette differs from the physical ratio by more than 15%, show "Column edges look off: check the left and right edges" with a one-click "Match to size". Add a test.
2. Canvas handle and label styling still uses cyan. Replace with the editor amber and white tokens; handle labels at least 12 px.
3. The "Quick start" card pushes the Quote sheet down. Make it collapsed to one line after first view and remember the choice.
4. Single place for units: the column Size panel mixes "Width" and "Circumference". For columns show Circumference, Diameter and Height only.

## Phase 3. Production hardening (the basics that must never fail)

**3a. No silent fallbacks in production.** The handoff says cloud auth, storage, email and billing fall back to local or in-memory adapters when env vars are missing. In production this loses share links and hides outages. Add a startup check: if `NODE_ENV=production` and any required variable is missing, fail the build or show a clear maintenance page and disable sharing; never use the in-memory share store in production. Add `docs/deploy.md` listing every variable.

**3b. Security checks, each with an automated test where possible:**
- Row Level Security: a test with two users proves user A cannot read, update or delete user B's projects, files or shares.
- Share links: 128-bit ids, expiry, revoke, and a test that no cost field appears in any `/share` response (keep the existing test).
- Uploads (photos and content): allowlist of types (JPEG, PNG, WebP, MP4, WebM, GIF), maximum size per type (images 50 MB, video 300 MB, configurable), check the file signature not just the extension, reject SVG and HTML as content, strip EXIF GPS from anything stored for sharing, private storage buckets with short-lived signed URLs.
- If deployed on a serverless host with a request size limit (for example 4.5 MB on Vercel), upload photos directly to storage with signed URLs instead of through API routes.
- Rate limiting must use a shared store (Redis or the database), not process memory, on login, share create, share open, approve and email endpoints.
- Headers: CSP with no `unsafe-eval`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'` except where the share page must embed (none expected). Add a test that fetches the production build and asserts them.
- Validate every API input with zod; escape everything in the approval email; cap comment length.
- Secrets: run a secret scan (gitleaks or similar) over the repo and git history; report findings; confirm `.env*` is ignored.
- `npm audit --omit=dev`: fix or document every high or critical finding.

**3c. Reliability:**
- Global error boundary with plain-language message and "Restore last session"; autosave recovery after a crash or closed tab (test it).
- Every failed upload, export or share shows a specific message and a retry, never a silent failure.
- WebGL2 unavailable: show a clear fallback notice and keep the Canvas 2D path working.
- Fix the `metadataBase` warning with the real domain from env.
- Sentry (or equivalent) enabled by env flag; verify an intentional test error arrives.
- Backups: document Supabase automatic backups and add a one-click "Export all my projects" (zip of `.ledview` files).
- Account and data deletion: an endpoint and UI to delete a user's projects, photos and shares.

**3d. Privacy of the repo and bundles.** Report whether any customer photo, business name, phone number or person's face is tracked in git (`fixtures/photos`, `exports/*.png`, `LedView_Visual_Design_Report.pdf`). Do not rewrite history yourself: list the files and tell me. Ensure none of them is ever copied into `public/` or the production build (extend the existing build scan).

## Phase 4. Smoke tests on the real deployment

Create `npm run smoke -- <url>` that, against a deployed URL (staging or production), checks: landing loads with HTTP 200 and the security headers; `/editor` loads and WebGL2 initialises; plan mode produces a quote sheet; a PDF exports and opens; a share link is created, then opened in a fresh browser context, and shows no price; approve works and an email is sent (test provider); the link can be revoked; no console errors. Run it in Chromium, Firefox and WebKit. Print PASS or FAIL per check and exit non-zero on any failure.

## Phase 5. Release gate

Create `RELEASE.md` as a checklist the scripts fill in automatically (green or red): all tests; budgets from Phase 1; security checks from 3b; smoke tests; Lighthouse landing ≥ 90 and editor ≥ 90 (run alone, without other CPU load); axe clean; no banned words; no raster photo on public pages. Tag `v1.0.0` again only if everything is green; otherwise leave it untagged and list the red items.

## Out of scope (write to BACKLOG.md, do not build)

New features, new shapes, phone editor, automatic masking, teams, public API.
