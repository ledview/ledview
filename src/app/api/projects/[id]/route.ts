import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAnonClient, getAuthenticatedUser } from "@/lib/supabase/server";

const uuidParamSchema = z.string().uuid();

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!uuidParamSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Invalid project id." }, { status: 400 });
  }

  const { user, accessToken } = await getAuthenticatedUser(req);
  if (!user || !accessToken) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const sb = createSupabaseAnonClient(accessToken);
  if (!sb) {
    return NextResponse.json({ ok: false, error: "Unavailable" }, { status: 503 });
  }

  const { data, error } = await sb
    .from("projects")
    .select("id, name, schema_version, project_json, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, project: data });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!uuidParamSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "Invalid project id." }, { status: 400 });
  }

  const { user, accessToken } = await getAuthenticatedUser(req);
  if (!user || !accessToken) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const sb = createSupabaseAnonClient(accessToken);
  if (!sb) {
    return NextResponse.json({ ok: false, error: "Unavailable" }, { status: 503 });
  }

  const { error } = await sb.from("projects").delete().eq("id", id).eq("user_id", user.id);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
