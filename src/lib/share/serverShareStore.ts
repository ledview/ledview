import crypto from "node:crypto";
import { stripCostFields } from "@/lib/hardware/distribution";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { ShareApprovalRecord, SharePayload } from "./shareStorage";

export interface StoredServerShare extends SharePayload {
  userId?: string | null;
  dealerEmail?: string | null;
  viewCount: number;
  photoPath?: string | null;
}

export interface PublicShareResponse extends SharePayload {
  viewCount: number;
}

interface GlobalShareStore {
  shares: Map<string, StoredServerShare>;
}

function getMemoryStore(): GlobalShareStore {
  const g = globalThis as typeof globalThis & { __ledviewServerShareStore?: GlobalShareStore };
  if (!g.__ledviewServerShareStore) {
    g.__ledviewServerShareStore = { shares: new Map<string, StoredServerShare>() };
  }
  return g.__ledviewServerShareStore;
}

export function generateServerShareId(): string {
  // 24 bytes = 192 bits >= 128 bits unguessable ID
  return crypto.randomBytes(24).toString("base64url");
}

function toPublicPayload(record: StoredServerShare): PublicShareResponse {
  const safeBase = stripCostFields({
    id: record.id,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    revoked: record.revoked,
    title: record.title,
    scaleBadge: record.scaleBadge,
    dealerBranding: record.dealerBranding,
    beforeDataUrl: record.beforeDataUrl,
    afterDayDataUrl: record.afterDayDataUrl,
    afterNightDataUrl: record.afterNightDataUrl,
    approval: record.approval,
    specs: record.specs,
    viewCount: record.viewCount,
  });
  return safeBase;
}

export async function createServerShare(input: {
  id?: string;
  userId?: string | null;
  dealerEmail?: string | null;
  projectJson?: unknown;
  payload: Omit<SharePayload, "id" | "createdAt" | "revoked"> & {
    id?: string;
    createdAt?: string;
    revoked?: boolean;
    expiresAt?: string;
  };
}): Promise<{ id: string; share: PublicShareResponse }> {
  const id = input.id && input.id.length >= 22 ? input.id : generateServerShareId();
  const createdMs = Date.now();
  const createdAt = input.payload.createdAt || new Date(createdMs).toISOString();
  const expiresAt =
    input.payload.expiresAt || new Date(createdMs + 30 * 24 * 60 * 60 * 1000).toISOString();

  // Strip any cost fields BEFORE storing anywhere
  const cleanPayload = stripCostFields({
    ...input.payload,
    id,
    createdAt,
    expiresAt,
    revoked: false,
  }) as SharePayload;

  let photoPath: string | null = null;
  const sb = createSupabaseServiceClient();
  if (sb && cleanPayload.afterDayDataUrl.startsWith("data:image/")) {
    try {
      const m = cleanPayload.afterDayDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (m) {
        const mime = m[1];
        const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
        const buf = Buffer.from(m[2], "base64");
        const pathKey = `shares/${id}/after-day.${ext}`;
        const { error: uploadErr } = await sb.storage
          .from("ledview-assets")
          .upload(pathKey, buf, { contentType: mime, upsert: true });
        if (!uploadErr) {
          photoPath = pathKey;
        }
      }
    } catch {
      // Fallback gracefully to storing public_payload inline dataUrl
    }
  }

  const stored: StoredServerShare = {
    ...cleanPayload,
    userId: input.userId ?? null,
    dealerEmail: input.dealerEmail ?? null,
    viewCount: 0,
    photoPath,
  };

  getMemoryStore().shares.set(id, stored);

  if (sb) {
    try {
      await sb.from("shares").upsert({
        id,
        user_id: input.userId ?? null,
        dealer_email: input.dealerEmail ?? null,
        title: cleanPayload.title,
        photo_path: photoPath,
        public_payload: cleanPayload,
        revoked: false,
        expires_at: expiresAt,
        view_count: 0,
      });
    } catch {
      // Memory store still preserves share in degraded/dev mode
    }
  }

  return { id, share: toPublicPayload(stored) };
}

export async function getPublicServerShare(id: string): Promise<{
  status: "found" | "not_found" | "revoked" | "expired";
  share?: PublicShareResponse;
  dealerEmail?: string | null;
}> {
  const mem = getMemoryStore().shares.get(id);
  if (mem) {
    if (mem.revoked) return { status: "revoked" };
    if (mem.expiresAt && new Date(mem.expiresAt).getTime() < Date.now()) {
      return { status: "expired" };
    }
    mem.viewCount += 1;
    return {
      status: "found",
      share: toPublicPayload(mem),
      dealerEmail: mem.dealerEmail ?? null,
    };
  }

  const sb = createSupabaseServiceClient();
  if (sb) {
    try {
      const { data, error } = await sb
        .from("shares")
        .select("id, title, public_payload, revoked, expires_at, view_count, dealer_email")
        .eq("id", id)
        .maybeSingle();

      if (!error && data) {
        if (data.revoked) return { status: "revoked" };
        if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
          return { status: "expired" };
        }
        const nextViews = (data.view_count ?? 0) + 1;
        await sb.from("shares").update({ view_count: nextViews }).eq("id", id);

        const payload = stripCostFields(data.public_payload as SharePayload);
        const publicShare = toPublicPayload({
          ...payload,
          id: data.id,
          revoked: Boolean(data.revoked),
          expiresAt: data.expires_at,
          viewCount: nextViews,
        });
        return {
          status: "found",
          share: publicShare,
          dealerEmail: data.dealer_email ?? null,
        };
      }
    } catch {
      // ignore and fall through
    }
  }

  return { status: "not_found" };
}

export async function revokeServerShare(id: string, requesterUserId?: string | null): Promise<boolean> {
  let updated = false;
  const mem = getMemoryStore().shares.get(id);
  if (mem) {
    if (mem.userId && requesterUserId && mem.userId !== requesterUserId) {
      return false;
    }
    mem.revoked = true;
    updated = true;
  }

  const sb = createSupabaseServiceClient();
  if (sb) {
    try {
      const query = sb.from("shares").update({ revoked: true }).eq("id", id);
      if (requesterUserId) query.eq("user_id", requesterUserId);
      const { error } = await query;
      if (!error) updated = true;
    } catch {
      // ignore
    }
  }
  return updated;
}

export async function recordServerShareApproval(
  shareId: string,
  approval: ShareApprovalRecord
): Promise<{ ok: boolean; status?: "revoked" | "expired"; dealerEmail?: string | null; title?: string }> {
  const mem = getMemoryStore().shares.get(shareId);
  if (mem) {
    if (mem.revoked) return { ok: false, status: "revoked" };
    if (mem.expiresAt && new Date(mem.expiresAt).getTime() < Date.now()) {
      return { ok: false, status: "expired" };
    }
    mem.approval = approval;
  }

  let dealerEmail = mem?.dealerEmail ?? null;
  let title = mem?.title ?? "LedView Proposal";

  const sb = createSupabaseServiceClient();
  if (sb) {
    try {
      const { data: shareRow } = await sb
        .from("shares")
        .select("id, title, dealer_email, public_payload, revoked, expires_at")
        .eq("id", shareId)
        .maybeSingle();

      if (shareRow) {
        if (shareRow.revoked) return { ok: false, status: "revoked" };
        if (shareRow.expires_at && new Date(shareRow.expires_at).getTime() < Date.now()) {
          return { ok: false, status: "expired" };
        }
        dealerEmail = shareRow.dealer_email ?? dealerEmail;
        title = shareRow.title ?? title;

        const nextPayload = {
          ...(shareRow.public_payload as Record<string, unknown>),
          approval,
        };
        await sb.from("shares").update({ public_payload: stripCostFields(nextPayload) }).eq("id", shareId);
        await sb.from("share_approvals").insert({
          share_id: shareId,
          decision: approval.decision,
          reviewer_name: approval.name,
          comment: approval.comment,
          submitted_at: approval.submittedAt,
        });
      }
    } catch {
      // ignore
    }
  }

  return { ok: true, dealerEmail, title };
}

export function resetServerShareStoreForTests(): void {
  getMemoryStore().shares.clear();
}
