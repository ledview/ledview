import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  serializeScreenConfig,
  deserializeScreenConfig,
} from "../projectStorage";
import type { LedViewProject } from "../../../types/editor";

const SCENE_FILES = [
  "auditorium-stage.ledview",
  "brown-facade-flat.ledview",
  "brown-facade-convex.ledview",
  "ksfe-corner.ledview",
  "window-opening.ledview",
  "feroze-storefront.ledview",
];

describe("Fixture Scenes Round-Trip (Part 5 & 6)", () => {
  for (const file of SCENE_FILES) {
    it(`loads and round-trips ${file} without data loss`, () => {
      const fullPath = path.join(process.cwd(), "fixtures", "scenes", file);
      const raw = fs.readFileSync(fullPath, "utf8");
      const doc = JSON.parse(raw) as LedViewProject;

      expect(doc.screens.length).toBeGreaterThanOrEqual(1);

      const screens = doc.screens.map((s) => deserializeScreenConfig(s, null));
      const reserialized = screens.map((s) => serializeScreenConfig(s));
      const roundTripped = reserialized.map((s) =>
        serializeScreenConfig(deserializeScreenConfig(s, null))
      );
      expect(roundTripped).toEqual(reserialized);
      expect(reserialized).toMatchObject(doc.screens);
    });
  }
});
