import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const waitlistSchema = z.object({
  email: z.string().trim().email().max(180),
});

const waitlistMemory = new Set<string>();

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`waitlist:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many signups from this address. Please try again shortly." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    waitlistMemory.add(normalizedEmail);

    const sb = createSupabaseServiceClient();
    if (sb) {
      await sb.from("waitlist_signups").upsert({ email: normalizedEmail });
    }

    return NextResponse.json(
      {
        ok: true,
        message: "You are on the launch list. We will write once paid plans open.",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
