import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getSupabasePublicConfig,
  getSupabaseServiceConfig,
} from "./config";

export { AUTH_COOKIE_NAME };

export function createSupabaseAnonClient(accessToken?: string): SupabaseClient | null {
  const cfg = getSupabasePublicConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined,
  });
}

export function createSupabaseServiceClient(): SupabaseClient | null {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function extractAccessTokenFromRequest(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value?.trim();
  return cookieToken || null;
}

export async function getAuthenticatedUser(req: NextRequest): Promise<{
  user: User | null;
  accessToken: string | null;
}> {
  const token = extractAccessTokenFromRequest(req);
  if (!token) return { user: null, accessToken: null };
  const client = createSupabaseAnonClient(token);
  if (!client) return { user: null, accessToken: token };
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) {
      return { user: null, accessToken: null };
    }
    return { user: data.user, accessToken: token };
  } catch {
    return { user: null, accessToken: null };
  }
}
