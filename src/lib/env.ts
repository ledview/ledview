export interface EnvCheckResult {
  ok: boolean;
  isProduction: boolean;
  missingRequired: string[];
  missingRecommended: string[];
}

const REQUIRED_PROD_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
] as const;

const RECOMMENDED_PROD_ENV_VARS = [
  "NEXT_PUBLIC_APP_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "SENTRY_DSN",
] as const;

export function getProductionEnvStatus(): EnvCheckResult {
  const isProduction = process.env.NODE_ENV === "production";
  const missingRequired = REQUIRED_PROD_ENV_VARS.filter(
    (name) => !process.env[name]?.trim()
  );
  const missingRecommended = RECOMMENDED_PROD_ENV_VARS.filter(
    (name) => !process.env[name]?.trim()
  );

  return {
    ok: !isProduction || missingRequired.length === 0,
    isProduction,
    missingRequired: [...missingRequired],
    missingRecommended: [...missingRecommended],
  };
}

/**
 * In production, never fall back to the process-local in-memory share store
 * unless explicitly running automated smoke verification with LEDVIEW_LOCAL_TEST_STORE=1.
 */
export function canUseInMemoryShareStore(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.LEDVIEW_LOCAL_TEST_STORE === "1";
}

export function isSharingAvailableInCurrentEnv(): boolean {
  if (canUseInMemoryShareStore()) return true;
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSiteBaseUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "");
  if (explicit) return explicit.replace(/\/$/, "");
  return "http://localhost:3000";
}
