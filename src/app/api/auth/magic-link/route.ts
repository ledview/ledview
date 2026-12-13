import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseAnonClient } from "@/lib/supabase/server";

const magicLinkSchema = z.object({
  email: z.string().trim().email().max(180),
  redirectTo: z.string().trim().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`magic-link:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many sign-in attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = magicLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid work email address." },
        { status: 400 }
      );
    }

    const sb = createSupabaseAnonClient();
    if (!sb) {
      return NextResponse.json(
        {
          ok: false,
          configured: false,
          error: "Cloud sign-in is not configured in this environment. Local autosave and .ledview downloads stay active.",
        },
        { status: 503 }
      );
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
      req.nextUrl.origin;
    const emailRedirectTo = `${baseUrl}/auth/callback`;

    const { error } = await sb.auth.signInWithOtp({
      email: parsed.data.email.toLowerCase(),
      options: { emailRedirectTo },
    });

    if (error) {
      return NextResponse.json(
        { ok: false, configured: true, error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        configured: true,
        message: "Magic sign-in link sent. Check your inbox.",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }
}
