import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as createSharePost } from "@/app/api/share/route";
import { GET as getShareByIdRoute } from "@/app/api/share/[id]/route";
import { POST as revokeShareRoute } from "@/app/api/share/[id]/revoke/route";
import { POST as approveShareRoute } from "@/app/api/share/approve/route";
import { POST as subscribeRoute } from "@/app/api/billing/subscribe/route";
import { POST as webhookRoute } from "@/app/api/billing/webhook/route";
import { POST as analyticsRoute } from "@/app/api/analytics/route";
import { POST as waitlistRoute } from "@/app/api/waitlist/route";
import { resetServerShareStoreForTests } from "@/lib/share/serverShareStore";
import { resetRateLimitBucketsForTests } from "@/lib/security/rateLimit";
import { resetWebhookEventsForTests } from "@/lib/billing/idempotency";
import { computeRazorpayHmacHex } from "@/lib/billing/razorpay";
import {
  clearMemoryEmailOutboxForTests,
  getMemoryEmailOutboxForTests,
} from "@/lib/email/provider";
import {
  canCreateShareLink,
  canSaveProject,
  shouldWatermarkExport,
} from "@/lib/billing/gating";
import {
  CURRENT_PROJECT_SCHEMA_VERSION,
  migrateProjectDocument,
} from "@/lib/project/projectStorage";

function makeJsonRequest(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "10.0.0.42",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("Phase 6: Accounts, Server Share, Gating, Billing & Versioned Files", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    resetServerShareStoreForTests();
    resetRateLimitBucketsForTests();
    resetWebhookEventsForTests();
    clearMemoryEmailOutboxForTests();
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("strips every cost/price field from /api/share/* responses, tracks views, and supports revocation", async () => {
    const createReq = makeJsonRequest("http://localhost:3000/api/share", {
      dealerEmail: "dealer@example.com",
      payload: {
        title: "Hotel Atrium Wall",
        scaleBadge: "Scale: reference door",
        dealerBranding: {
          companyName: "Test AV",
          contactLine: "sales@testav.example",
          primaryColorHex: "#B85028",
        },
        beforeDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        afterDayDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        afterNightDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        specs: {
          productName: "Typical Indoor P1.95",
          buildableSize: "4.00 x 2.50 m",
          cabinets: "8 x 5",
          areaM2: "10.00 m2",
          resolution: "2048 x 1280 px",
          power: "5.2 kW max",
          weight: "210 kg",
          dataPorts: "4 ports",
          viewingDistance: "2.0 m min",
          isTypical: true,
          // Attempted leak keys injected in payload:
          totalWithTax: 999999,
          taxAmount: 180000,
          pricePerCabinet: 45000,
          currency: "INR",
          cost: { cabinetsCost: 400000 },
        },
      },
    });

    const createRes = await createSharePost(createReq);
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      id: string;
      url: string;
      share: Record<string, unknown>;
    };
    expect(createdJson.ok).toBe(true);
    // >= 128-bit ID (24 bytes base64url = 32 chars)
    expect(createdJson.id.length).toBeGreaterThanOrEqual(22);

    const getRes1 = await getShareByIdRoute(
      new NextRequest(`http://localhost:3000/api/share/${createdJson.id}`, {
        headers: { "x-forwarded-for": "10.0.0.99" },
      }),
      { params: Promise.resolve({ id: createdJson.id }) }
    );
    expect(getRes1.status).toBe(200);
    const fetched1 = await getRes1.json();
    const rawStr = JSON.stringify(fetched1);
    expect(rawStr).not.toContain("totalWithTax");
    expect(rawStr).not.toContain("taxAmount");
    expect(rawStr).not.toContain("pricePerCabinet");
    expect(rawStr).not.toContain("cabinetsCost");
    expect(rawStr).not.toContain("dealerEmail");
    expect(rawStr).not.toContain("999999");
    expect(fetched1.share.viewCount).toBe(1);

    const getRes2 = await getShareByIdRoute(
      new NextRequest(`http://localhost:3000/api/share/${createdJson.id}`, {
        headers: { "x-forwarded-for": "10.0.0.99" },
      }),
      { params: Promise.resolve({ id: createdJson.id }) }
    );
    const fetched2 = await getRes2.json();
    expect(fetched2.share.viewCount).toBe(2);

    // Approve share triggers EmailProvider notification
    const approveRes = await approveShareRoute(
      makeJsonRequest("http://localhost:3000/api/share/approve", {
        shareId: createdJson.id,
        decision: "approved",
        name: "Vikram Rao",
        comment: "Approved for phase 1",
      })
    );
    expect(approveRes.status).toBe(200);
    const sent = getMemoryEmailOutboxForTests();
    expect(sent).toHaveLength(1);
    expect(sent[0].toEmail).toBe("dealer@example.com");
    expect(sent[0].decision).toBe("approved");

    // Revoke link blocks further GET & approvals
    const revokeRes = await revokeShareRoute(
      new NextRequest(`http://localhost:3000/api/share/${createdJson.id}/revoke`, {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.42" },
      }),
      { params: Promise.resolve({ id: createdJson.id }) }
    );
    expect(revokeRes.status).toBe(200);

    const afterRevokeGet = await getShareByIdRoute(
      new NextRequest(`http://localhost:3000/api/share/${createdJson.id}`, {
        headers: { "x-forwarded-for": "10.0.0.99" },
      }),
      { params: Promise.resolve({ id: createdJson.id }) }
    );
    expect(afterRevokeGet.status).toBe(410);
  });

  it("enforces central plan gating and single gating rules", () => {
    expect(canSaveProject("free", 0).allowed).toBe(true);
    expect(canSaveProject("free", 5).allowed).toBe(false);
    expect(canSaveProject("pro", 200).allowed).toBe(true);

    expect(canCreateShareLink("free", 9).allowed).toBe(true);
    expect(canCreateShareLink("free", 10).allowed).toBe(false);
    expect(canCreateShareLink("pro", 99).allowed).toBe(true);

    expect(shouldWatermarkExport("free")).toBe(true);
    expect(shouldWatermarkExport("pro")).toBe(false);
  });

  it("enforces BILLING_ENABLED flag and verifies Razorpay HMAC webhook signatures & idempotency", async () => {
    process.env.BILLING_ENABLED = "false";
    const disabledSub = await subscribeRoute(
      makeJsonRequest("http://localhost:3000/api/billing/subscribe", {})
    );
    expect(disabledSub.status).toBe(503);

    process.env.BILLING_ENABLED = "true";
    process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_test_webhook_secret_123";

    const webhookPayloadObj = {
      event: "subscription.activated",
      payload: {
        subscription: {
          entity: {
            id: "sub_Test123",
            plan_id: "plan_ProTest",
            status: "active",
            current_end: 1800000000,
            notes: { user_id: "11111111-1111-1111-1111-111111111111" },
          },
        },
      },
    };
    const rawBody = JSON.stringify(webhookPayloadObj);
    const validSig = computeRazorpayHmacHex(rawBody, process.env.RAZORPAY_WEBHOOK_SECRET);

    const invalidSigRes = await webhookRoute(
      new NextRequest("http://localhost:3000/api/billing/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": "bad_signature_hex",
          "x-razorpay-event-id": "evt_invalid_1",
        },
        body: rawBody,
      })
    );
    expect(invalidSigRes.status).toBe(401);

    const validRes = await webhookRoute(
      new NextRequest("http://localhost:3000/api/billing/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": "evt_valid_1",
        },
        body: rawBody,
      })
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.update.targetTier).toBe("pro");

    // Duplicate delivery is cleanly deduplicated
    const dupRes = await webhookRoute(
      new NextRequest("http://localhost:3000/api/billing/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": "evt_valid_1",
        },
        body: rawBody,
      })
    );
    expect(dupRes.status).toBe(200);
    const dupJson = await dupRes.json();
    expect(dupJson.deduplicated).toBe(true);
  });

  it("migrates legacy unversioned .ledview files to schemaVersion 2 and rejects future versions", () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "fixtures", "scenes", "auditorium-stage.ledview"),
      "utf8"
    );
    const legacyJson = JSON.parse(raw) as Record<string, unknown>;
    delete legacyJson.schemaVersion;

    const migrated = migrateProjectDocument(legacyJson);
    expect(migrated.schemaVersion).toBe(CURRENT_PROJECT_SCHEMA_VERSION);
    expect(migrated.ledviewVersion).toBe("2.0.0");
    expect(migrated.screens.length).toBeGreaterThanOrEqual(1);
    expect(migrated.screens[0].showCabinetGrid).toBeDefined();

    expect(() =>
      migrateProjectDocument({ schemaVersion: 999, screens: [] })
    ).toThrow(/Unsupported .ledview schemaVersion/);
  });

  it("validates waitlist & funnel analytics routes with zod and rate limits excessive requests", async () => {
    const badAnalytics = await analyticsRoute(
      makeJsonRequest("http://localhost:3000/api/analytics", { milestone: "unknown_event" })
    );
    expect(badAnalytics.status).toBe(400);

    const goodAnalytics = await analyticsRoute(
      makeJsonRequest("http://localhost:3000/api/analytics", {
        milestone: "pdf_exported",
        elapsedSecFromStart: 12.4,
      })
    );
    expect(goodAnalytics.status).toBe(202);

    const badWaitlist = await waitlistRoute(
      makeJsonRequest("http://localhost:3000/api/waitlist", { email: "not-an-email" })
    );
    expect(badWaitlist.status).toBe(400);

    // Rate-limit check on waitlist (>15 rapid hits from same IP)
    let hit429 = false;
    for (let i = 0; i < 18; i++) {
      const r = await waitlistRoute(
        makeJsonRequest(
          "http://localhost:3000/api/waitlist",
          { email: `user${i}@example.com` },
          { "x-forwarded-for": "203.0.113.77" }
        )
      );
      if (r.status === 429) hit429 = true;
    }
    expect(hit429).toBe(true);
  });
});
