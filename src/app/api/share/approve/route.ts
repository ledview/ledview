import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const approveSchema = z.object({
  shareId: z.string().trim().min(4).max(128),
  decision: z.enum(["approved", "changes"]),
  name: z.string().trim().min(1).max(120),
  comment: z.string().trim().max(1000).optional().default(""),
});

const approvalMemory = new Map<
  string,
  { decision: "approved" | "changes"; name: string; comment: string; submittedAt: string }
>();

const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt < now) {
    ipHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(ip)) {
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
    approvalMemory.set(parsed.data.shareId, record);

    return NextResponse.json({ ok: true, approval: record }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }
}
