import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import nextConfig from "../../../../next.config";
import { canUseInMemoryShareStore, getProductionEnvStatus } from "@/lib/env";
import {
  escapeHtml,
  stripExifMetadataFromJpeg,
  validateMediaUpload,
} from "../mediaValidation";
import { createServerShare, ShareStorageUnavailableError } from "@/lib/share/serverShareStore";

describe("Phase 3: Production Hardening & Security", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("disables in-memory share store and reports missing env vars in production", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.LEDVIEW_LOCAL_TEST_STORE;

    const status = getProductionEnvStatus();
    expect(status.ok).toBe(false);
    expect(status.missingRequired).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(status.missingRequired).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(canUseInMemoryShareStore()).toBe(false);

    await expect(
      createServerShare({
        payload: {
          title: "Prod Fallback Test",
          beforeDataUrl: "https://example.com/a.jpg",
          afterDayDataUrl: "https://example.com/b.jpg",
          afterNightDataUrl: "https://example.com/c.jpg",
          specs: {
            productName: "P1.95",
            buildableSize: "4000 x 2500 mm",
            cabinets: "8 x 5",
            areaM2: "10.0",
            resolution: "2048 x 1280",
            power: "3.2 kW",
            weight: "280 kg",
            dataPorts: "4 ports",
            viewingDistance: "2.0 m",
            isTypical: false,
          },
        },
      })
    ).rejects.toThrow(ShareStorageUnavailableError);
  });

  it("validates upload magic bytes, rejects SVG/HTML disguised as .jpg, and enforces size limits", () => {
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateMediaUpload(validPng, "image/png", "wall.png")).toEqual({
      ok: true,
      mime: "image/png",
      kind: "image",
    });

    const validMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    expect(validateMediaUpload(validMp4, "video/mp4", "clip.mp4")).toEqual({
      ok: true,
      mime: "video/mp4",
      kind: "video",
    });

    const disguisedSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(validateMediaUpload(disguisedSvg, "image/jpeg", "fake.jpg").ok).toBe(false);

    const disguisedHtml = new TextEncoder().encode("<!doctype html><html><script>alert(1)</script></html>");
    expect(validateMediaUpload(disguisedHtml, "image/png", "fake.png").ok).toBe(false);

    process.env.LEDVIEW_MAX_IMAGE_MB = "0.00001";
    expect(validateMediaUpload(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)]), "image/jpeg", "big.jpg").ok).toBe(false);
  });

  it("strips EXIF APP1 (GPS/camera) metadata from JPEG uploads while keeping JPEG structure intact", () => {
    // Minimal JPEG: SOI (FF D8) + APP1 EXIF (FF E1 00 08 'Exif' 00 00) + SOF0 (FF C0 00 04 08 01) + EOI (FF D9)
    const jpegWithExif = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x04, 0x08, 0x01,
      0xff, 0xd9,
    ]);
    const stripped = stripExifMetadataFromJpeg(jpegWithExif);
    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(stripped[stripped.length - 2]).toBe(0xff);
    expect(stripped[stripped.length - 1]).toBe(0xd9);
    // APP1 marker FF E1 must be gone
    let hasApp1 = false;
    for (let i = 0; i < stripped.length - 1; i++) {
      if (stripped[i] === 0xff && stripped[i + 1] === 0xe1) hasApp1 = true;
    }
    expect(hasApp1).toBe(false);
  });

  it("escapes HTML in email payloads", () => {
    const escaped = escapeHtml('<script>alert("xss")</script> & \'quote\'');
    expect(escaped).not.toContain("<script>");
    expect(escaped).toContain("&lt;script&gt;");
    expect(escaped).toContain("&quot;xss&quot;");
    expect(escaped).toContain("&#39;quote&#39;");
  });

  it("configures hardened security headers without unsafe-eval", async () => {
    const rules = await nextConfig.headers!();
    const hdrs = rules[0].headers;
    const map = new Map(hdrs.map((h) => [h.key, h.value]));

    const csp = map.get("Content-Security-Policy") || "";
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(map.get("Strict-Transport-Security")).toContain("max-age=");
    expect(map.get("X-Content-Type-Options")).toBe("nosniff");
    expect(map.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("enforces RLS for profiles, projects, shares, and share_approvals in SQL migration and ignores .env*", () => {
    const root = process.cwd();
    const sql = fs.readFileSync(path.join(root, "supabase", "migrations", "001_init.sql"), "utf8");
    expect(sql).toContain("alter table public.profiles enable row level security");
    expect(sql).toContain("alter table public.projects enable row level security");
    expect(sql).toContain("alter table public.shares enable row level security");
    expect(sql).toContain("alter table public.share_approvals enable row level security");
    expect(sql).toContain("using (auth.uid() = user_id)");

    const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/\.env/);
  });
});
