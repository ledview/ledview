# LedView Deployment & Operations Guide

## 1. Required Environment Variables (Production)

When `NODE_ENV=production`, LedView **never** falls back to the process-local in-memory share store (unless `LEDVIEW_LOCAL_TEST_STORE=1` is explicitly set for local smoke verification). If required cloud variables are missing, share APIs return HTTP `503` with a clear maintenance error.

| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL for Auth, Postgres, and private Storage (`ledview-assets`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public Supabase anon key for authenticated client/session queries. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only key for `/api/share/*`, signed upload/download URLs, and `/api/account/delete`. |
| `RESEND_API_KEY` | Yes | Resend API key for dealer approval notifications (`EMAIL_PROVIDER=resend`). |
| `EMAIL_PROVIDER` | Recommended | Set to `resend` in production (`console` only in local/test). |
| `EMAIL_FROM` | Recommended | Verified sender address, e.g. `LedView Proposals <no-reply@yourdomain.com>`. |
| `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical origin used for `metadataBase`, magic-link callbacks, and share URLs. |
| `UPSTASH_REDIS_REST_URL` | Recommended | Shared Redis REST endpoint for cross-instance rate limiting (`login`, `share`, `approve`, `revoke`). |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | Upstash Redis REST bearer token. |
| `MONITORING_ENABLED` / `NEXT_PUBLIC_MONITORING_ENABLED` | Recommended | Set to `true` to enable privacy-safe Sentry error reporting. |
| `SENTRY_DSN` | Recommended | Sentry DSN (no user emails, filenames, or cost fields are forwarded). |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Optional | Pro plan checkout & webhook verification. |
| `LEDVIEW_MAX_IMAGE_MB` | Optional | Max uploaded image size in MB (default `50`). |
| `LEDVIEW_MAX_VIDEO_MB` | Optional | Max uploaded video size in MB (default `300`). |

## 2. Database & Private Storage Setup

1. Apply `supabase/migrations/001_init.sql` to your Supabase Postgres database.
2. Confirm Row Level Security (RLS) is enabled on `profiles`, `projects`, `shares`, and `share_approvals`.
3. Create a **private** storage bucket named `ledview-assets` (public access disabled). Server routes issue short-lived signed URLs for uploads (`/api/uploads/signed-url`) and shared previews (`createSignedUrl(..., 3600)`).

## 3. Automatic Backups & User Data Export / Deletion

- **Supabase Automatic Backups:** Production databases on Supabase Pro include daily automated backups with Point-in-Time Recovery (PITR) enabled in the Supabase dashboard (`Database -> Backups`).
- **One-Click User Export:** Dealers can export all locally saved projects as a single `.zip` bundle of `.ledview` JSON files directly from the Editor (`Export all my projects`).
- **Account & Data Deletion:** Authenticated users can permanently delete all cloud projects, shares, uploaded assets, profile rows, and their auth account via `DELETE /api/account/delete` or the `Delete my cloud data` action in the Editor.
