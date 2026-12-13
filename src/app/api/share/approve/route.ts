import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEmailProvider } from "@/lib/email/provider";
import { captureError } from "@/lib/monitoring/reporter";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import { recordServerShareApproval } from "@/lib/share/serverShareStore";

const approveSchema = z.object({
  shareId: z.string().trim().min(4).max(128),
  decision: z.enum(["approved", "changes"]),
  name: z.string().trim().min(1).max(120),
  comment: z.string().trim().max(1000).optional().default(""),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`share:approve:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many approval requests. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Please enter your name before submitting your response." },
        { status: 400 }
      );
    }

    const record = {
      decision: parsed.data.decision,
      name: parsed.data.name,
      comment: parsed.data.comment,
      submittedAt: new Date().toISOString(),
    };

    const stored = await recordServerShareApproval(parsed.data.shareId, record);
    if (!stored.ok) {
      return NextResponse.json(
        { ok: false, error: `This share link is ${stored.status ?? "unavailable"}.` },
        { status: stored.status === "unavailable" ? 503 : 410 }
      );
    }

    if (stored.dealerEmail) {
      const origin =
        process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
        req.nextUrl.origin;
      await getEmailProvider().sendShareApprovalNotification({
        toEmail: stored.dealerEmail,
        shareId: parsed.data.shareId,
        shareTitle: stored.title || "LedView Proposal",
        decision: record.decision,
        reviewerName: record.name,
        comment: record.comment,
        submittedAt: record.submittedAt,
        shareUrl: `${origin}/share/${parsed.data.shareId}`,
      });
    }

    return NextResponse.json({ ok: true, approval: record }, { status: 200 });
  } catch (err) {
    captureError(err, { route: "/api/share/approve", action: "submit" });
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }
}
