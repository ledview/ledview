import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import {
  buildPdfProposalBytes,
  DETERMINISTIC_EXPORT_DATE,
} from "@/lib/export/pdfProposal";
import { DEFAULT_DEALER_PROFILE } from "@/lib/export/dealerProfile";
import { DEFAULT_USER_SETTINGS } from "@/config/units";

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".css",
  ".svg",
  ".html",
  ".json",
  ".txt",
]);

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

describe("Phase 7 Release Gate: Banned Words, Competitors, Gradients & PDF Copy", () => {
  it("finds zero competitor names or banned hype words across src/, public/, and generated PDFs", () => {
    const root = process.cwd();
    const cfg = JSON.parse(
      fs.readFileSync(path.join(root, "scripts", "banned-words.json"), "utf8")
    ) as { hypeWords: string[]; competitorNames: string[] };
    const allTerms = [...cfg.hypeWords, ...cfg.competitorNames];

    const filesToScan = [
      ...walkFiles(path.join(root, "src")),
      ...walkFiles(path.join(root, "public")),
    ].filter((f) => !f.endsWith("releaseGate.test.ts") && !f.endsWith("LedSketchIllustrations.tsx"));

    const violations: string[] = [];
    for (const filePath of filesToScan) {
      const text = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(root, filePath);
      for (const term of allTerms) {
        const re = new RegExp(`\\b${escapeRegex(term)}\\b`, "i");
        if (re.test(text)) {
          violations.push(`${rel}: matched banned term "${term}"`);
        }
      }
    }

    // Also scan generated Technical Pack PDF stream text
    const p195 = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p195") ?? DEFAULT_CATALOG[0];
    const sheet = computeBuild({
      targetWidthMm: 4000,
      targetHeightMm: 2500,
      product: p195,
    });
    const pdfBytes = buildPdfProposalBytes({
      template: "technical",
      buildSheet: sheet,
      screenName: "Atrium Screen",
      accuracyLabel: "Photo accuracy: Good",
      scaleBadge: "Scale: reference width",
      isIndicative: false,
      dealerBranding: DEFAULT_DEALER_PROFILE,
      userSettings: DEFAULT_USER_SETTINGS,
      fixedDate: DETERMINISTIC_EXPORT_DATE,
    });
    const pdfLatin1 = Buffer.from(pdfBytes).toString("latin1");
    for (const term of allTerms) {
      const re = new RegExp(`\\b${escapeRegex(term)}\\b`, "i");
      if (re.test(pdfLatin1)) {
        violations.push(`generated PDF: matched banned term "${term}"`);
      }
    }

    expect(pdfLatin1).toContain("Photo accuracy: Good");
    expect(violations).toEqual([]);
  });

  it("contains zero synthetic gradient images in public/, CSS, or UI showcase views", () => {
    const root = process.cwd();
    const filesToScan = [
      ...walkFiles(path.join(root, "src")),
      ...walkFiles(path.join(root, "public")),
    ].filter((f) => !f.endsWith("releaseGate.test.ts") && !f.endsWith("LedSketchIllustrations.tsx"));

    const cssOrSvgGradientPattern = /(linear-gradient|radial-gradient|<linearGradient|<radialGradient)/i;
    const gradientHits: string[] = [];

    for (const filePath of filesToScan) {
      const text = fs.readFileSync(filePath, "utf8");
      if (cssOrSvgGradientPattern.test(text)) {
        gradientHits.push(path.relative(root, filePath));
      }
    }

    // Ensure home/marketing/showcase components also never paint synthetic canvas gradient backdrops
    const sitePagesAndHome = [
      ...walkFiles(path.join(root, "src", "app")),
      ...walkFiles(path.join(root, "src", "components", "home")),
      ...walkFiles(path.join(root, "src", "config")),
      ...walkFiles(path.join(root, "public")),
    ].filter((f) => !f.endsWith("LedSketchIllustrations.tsx"));
    for (const filePath of sitePagesAndHome) {
      const text = fs.readFileSync(filePath, "utf8");
      if (/(createLinearGradient|createRadialGradient)/i.test(text)) {
        gradientHits.push(path.relative(root, filePath));
      }
    }

    expect(gradientHits).toEqual([]);
  });

  it("never copies fixture photos, exported PNGs, or customer report PDFs into public/ or .next/static/", () => {
    const root = process.cwd();
    const forbiddenBasenames = new Set<string>();
    const fixturePhotosDir = path.join(root, "fixtures", "photos");
    if (fs.existsSync(fixturePhotosDir)) {
      for (const name of fs.readdirSync(fixturePhotosDir)) {
        forbiddenBasenames.add(name.toLowerCase());
      }
    }
    const exportsDir = path.join(root, "exports");
    if (fs.existsSync(exportsDir)) {
      for (const name of fs.readdirSync(exportsDir)) {
        if (/\.(png|jpg|jpeg|pdf)$/i.test(name)) {
          forbiddenBasenames.add(name.toLowerCase());
        }
      }
    }
    forbiddenBasenames.add("ledview_visual_design_report.pdf");
    forbiddenBasenames.add("ledview_complete_tool_journey.pdf");
    forbiddenBasenames.add("ledview_complete_tool_journey.html");

    const leaks: string[] = [];
    const scanAllFiles = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanAllFiles(full);
        } else if (forbiddenBasenames.has(entry.name.toLowerCase())) {
          leaks.push(path.relative(root, full));
        }
      }
    };

    scanAllFiles(path.join(root, "public"));
    scanAllFiles(path.join(root, ".next", "static"));
    expect(leaks).toEqual([]);
  });
});
