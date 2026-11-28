import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { revokeServerShare } from "@/lib/share/serverShareStore";
import { getAuthenticatedUser } from "@/lib/supabase/server";

const shareIdSchema = z.string().trim().min(6).max(128).regex(/^[a-zA-Z0-9_-]+$/);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`share:revoke:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { id } = await context.params;
  if (!shareIdSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Invalid share id." }, { status: 400 });
  }

  const { user } = await getAuthenticatedUser(req);
  const ok = await revokeServerShare(id, user?.id ?? null);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Share link not found or not authorized." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, revoked: true }, { status: 200 });
}
