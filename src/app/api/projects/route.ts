import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { PlanTierId } from "@/config/plans";
import { canSaveProject } from "@/lib/billing/gating";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseAnonClient, getAuthenticatedUser } from "@/lib/supabase/server";

const projectSaveSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(160),
  projectJson: z.object({
    schemaVersion: z.number().int().min(0).max(10).optional(),
    ledviewVersion: z.string().min(1).max(40),
    name: z.string().min(1).max(160),
    savedAt: z.string().min(4).max(60),
    background: z.unknown().nullable(),
    screens: z.array(z.unknown()),
  }),
});

export async function GET(req: NextRequest) {
  const { user, accessToken } = await getAuthenticatedUser(req);
  if (!user || !accessToken) {
    return NextResponse.json(
      { ok: false, error: "Sign in to view cloud projects." },
      { status: 401 }
    );
  }
  const sb = createSupabaseAnonClient(accessToken);
  if (!sb) {
    return NextResponse.json({ ok: false, error: "Cloud storage unavailable." }, { status: 503 });
  }

  const { data, error } = await sb
    .from("projects")
    .select("id, name, schema_version, updated_at, created_at")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, projects: data ?? [] });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`projects:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { user, accessToken } = await getAuthenticatedUser(req);
  if (!user || !accessToken) {
    return NextResponse.json(
      { ok: false, error: "Sign in to save projects to the cloud." },
      { status: 401 }
    );
  }
  const sb = createSupabaseAnonClient(accessToken);
  if (!sb) {
    return NextResponse.json({ ok: false, error: "Cloud storage unavailable." }, { status: 503 });
  }

  try {
    const body = await req.json();
    const parsed = projectSaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid project payload." }, { status: 400 });
    }

    const { data: profile } = await sb
      .from("profiles")
      .select("plan_tier")
      .eq("id", user.id)
      .maybeSingle();
    const tier: PlanTierId = profile?.plan_tier === "pro" ? "pro" : "free";

    if (!parsed.data.id) {
      const { count } = await sb
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);

      const gate = canSaveProject(tier, count ?? 0);
      if (!gate.allowed) {
        return NextResponse.json({ ok: false, error: gate.reason, code: "PLAN_LIMIT" }, { status: 403 });
      }
    }

    const row = {
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      user_id: user.id,
      name: parsed.data.name,
      schema_version: parsed.data.projectJson.schemaVersion ?? 2,
      project_json: parsed.data.projectJson,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await sb
      .from("projects")
      .upsert(row)
      .select("id, name, schema_version, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, project: data }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed request payload." }, { status: 400 });
  }
}
