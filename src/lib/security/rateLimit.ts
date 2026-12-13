import type { NextRequest } from "next/server";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  store?: "redis" | "supabase" | "memory";
}

export function checkRateLimit(
  bucketKey: string,
  limit: number = 30,
  windowMs: number = 60_000
): RateLimitResult {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt < now) buckets.delete(key);
    }
  }

  const existing = buckets.get(bucketKey);
  if (!existing || existing.resetAt < now) {
    const resetAt = now + windowMs;
    buckets.set(bucketKey, { count: 1, resetAt });
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt, store: "memory" };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt, store: "memory" };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    store: "memory",
  };
}

/**
 * Shared-store rate limiter (Upstash Redis REST when configured; falls back to
 * in-memory only in dev/test or when no shared Redis store is configured).
 */
export async function checkRateLimitShared(
  bucketKey: string,
  limit: number = 30,
  windowMs: number = 60_000
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (redisUrl && redisToken) {
    try {
      const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
      const key = `rl:${bucketKey}:${Math.floor(Date.now() / windowMs)}`;
      const pipelineRes = await fetch(`${redisUrl.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, String(windowSec), "NX"],
        ]),
      });
      if (pipelineRes.ok) {
        const data = (await pipelineRes.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        const resetAt = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAt,
          store: "redis",
        };
      }
    } catch {
      // Fall through to memory limiter if Redis is transiently unreachable
    }
  }

  return checkRateLimit(bucketKey, limit, windowMs);
}

export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}
