import { NextRequest, NextResponse } from "next/server";
import { captureError } from "@/lib/monitoring/reporter";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseServiceClient, getAuthenticatedUser } from "@/lib/supabase/server";

export async function DELETE(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`account:delete:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { user } = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in required to delete cloud account data." },
      { status: 401 }
    );
  }

  const sb = createSupabaseServiceClient();
  if (!sb) {
    return NextResponse.json(
      { ok: false, error: "Cloud storage is not configured in this environment." },
      { status: 503 }
    );
  }

  try {
    await sb.from("shares").delete().eq("user_id", user.id);
    await sb.from("projects").delete().eq("user_id", user.id);
    await sb.from("profiles").delete().eq("id", user.id);

    const { data: files } = await sb.storage.from("ledview-assets").list(`users/${user.id}`);
    if (files && files.length > 0) {
      const paths = files.map((f) => `users/${user.id}/${f.name}`);
      await sb.storage.from("ledview-assets").remove(paths);
    }

    await sb.auth.admin.deleteUser(user.id);
    return NextResponse.json({ ok: true, deleted: true }, { status: 200 });
  } catch (err) {
    captureError(err, { route: "/api/account/delete", action: "delete" });
    return NextResponse.json(
      { ok: false, error: "Failed to delete account data. Please retry." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return DELETE(req);
}
