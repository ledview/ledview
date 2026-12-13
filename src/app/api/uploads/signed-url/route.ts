import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMaxImageBytes, getMaxVideoBytes } from "@/lib/security/mediaValidation";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseServiceClient, getAuthenticatedUser } from "@/lib/supabase/server";

const ALLOWED_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
] as const;

const signedUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  contentType: z.enum(ALLOWED_MIMES),
  sizeBytes: z.number().int().positive(),
  projectId: z.string().trim().min(1).max(128).optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`uploads:signed:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { user } = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in required for cloud uploads." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = signedUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Unsupported upload type or filename." },
      { status: 400 }
    );
  }

  const isVideo = parsed.data.contentType.startsWith("video/");
  const maxBytes = isVideo ? getMaxVideoBytes() : getMaxImageBytes();
  if (parsed.data.sizeBytes > maxBytes) {
    return NextResponse.json(
      {
        ok: false,
        error: `${isVideo ? "Video" : "Image"} exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
      },
      { status: 413 }
    );
  }

  const sb = createSupabaseServiceClient();
  if (!sb) {
    return NextResponse.json(
      { ok: false, error: "Cloud storage is not configured." },
      { status: 503 }
    );
  }

  const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `users/${user.id}/${parsed.data.projectId || "drafts"}/${Date.now()}-${safeName}`;
  const { data, error } = await sb.storage.from("ledview-assets").createSignedUploadUrl(path);
  if (error || !data) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Could not create signed upload URL." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { ok: true, path, signedUrl: data.signedUrl, token: data.token },
    { status: 200 }
  );
}
