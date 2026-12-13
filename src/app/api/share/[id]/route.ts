import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import { getPublicServerShare } from "@/lib/share/serverShareStore";

const shareIdSchema = z.string().trim().min(6).max(128).regex(/^[a-zA-Z0-9_-]+$/);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`share:read:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { id } = await context.params;
  if (!shareIdSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Invalid share link id." }, { status: 400 });
  }

  const result = await getPublicServerShare(id);
  if (result.status === "unavailable") {
    return NextResponse.json(
      { ok: false, reason: "unavailable", error: "Sharing is temporarily unavailable: storage is not configured." },
      { status: 503 }
    );
  }
  if (result.status === "not_found") {
    return NextResponse.json({ ok: false, error: "Share link not found." }, { status: 404 });
  }
  if (result.status === "revoked") {
    return NextResponse.json(
      { ok: false, reason: "revoked", error: "This share link was revoked." },
      { status: 410 }
    );
  }
  if (result.status === "expired") {
    return NextResponse.json(
      { ok: false, reason: "expired", error: "This share link has expired." },
      { status: 410 }
    );
  }

  return NextResponse.json({ ok: true, share: result.share }, { status: 200 });
}
