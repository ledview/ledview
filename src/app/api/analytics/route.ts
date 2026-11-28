import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const analyticsSchema = z.object({
  milestone: z.enum([
    "session_started",
    "photo_added",
    "screen_placed",
    "first_screen_placed",
    "size_set",
    "scale_set",
    "product_chosen",
    "cabinet_grid_toggled",
    "pdf_exported",
    "share_created",
    "share_opened",
    "share_approved",
    "export_completed",
  ]),
  elapsedSecFromStart: z.number().min(0).max(86400).optional(),
  metadata: z
    .record(z.string().max(40), z.union([z.string().max(80), z.number(), z.boolean()]))
    .optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`analytics:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = analyticsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid analytics event." }, { status: 400 });
    }

    const sb = createSupabaseServiceClient();
    if (sb) {
      await sb.from("analytics_events").insert({
        milestone: parsed.data.milestone,
        elapsed_sec: parsed.data.elapsedSecFromStart ?? null,
        metadata: parsed.data.metadata ?? {},
      });
    }

    return NextResponse.json({ ok: true }, { status: 202 });
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed analytics payload." }, { status: 400 });
  }
}
