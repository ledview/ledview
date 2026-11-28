export const AUTH_COOKIE_NAME = "lv_sb_access_token";

export function getSupabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function getSupabaseServiceConfig(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} | null {
  const pub = getSupabasePublicConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!pub || !serviceRoleKey) return null;
  return { ...pub, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

export function isSupabaseServiceConfigured(): boolean {
  return getSupabaseServiceConfig() !== null;
}
