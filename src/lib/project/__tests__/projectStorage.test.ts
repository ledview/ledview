import { describe, it, expect } from "vitest";
import {
  serializeScreenConfig,
  deserializeScreenConfig,
} from "../projectStorage";
import type { LedScreenConfig } from "@/types/editor";

describe("Project Save / Load Round-Trip (Part 1)", () => {
  it("preserves productId, lightingEnv, showCabinetGrid, scaleBadge, curve params, and occlusionMasks", () => {
    const original: LedScreenConfig = {
      id: "screen-test-1",
      name: "Stage Wall",
      geometry: {
        type: "curved",
        corners: {
          topLeft: { x: 100, y: 100 },
          topRight: { x: 900, y: 100 },
          bottomRight: { x: 900, y: 500 },
          bottomLeft: { x: 100, y: 500 },
        },
        curveIntensity: -40,
        curveMode: "inside",
        radiusMm: 6000,
        centralAngleDeg: 38.2,
        arcDirection: "concave",
      },
      brightness: 100,
      blackLevel: 6,
      rotation: 0,
      tilt: 0,
      glow: 15,
      pitchMm: 2.5,
      physicalSpec: { widthMm: 4000, heightMm: 2500, pitchMm: 2.5 },
      productId: "typical-indoor-p25",
      showCabinetGrid: true,
      lightingEnv: "indoor_dark",
      scaleBadge: "Scale: reference door, ±5%",
      scaleSource: "reference",
      statedViewingDistanceM: 8,
      occlusionMasks: [
        {
          id: "mask-1",
          name: "Dancer",
          points: [
            { x: 400, y: 300 },
            { x: 450, y: 300 },
            { x: 450, y: 500 },
          ],
          featherPx: 2,
        },
      ],
      focal35mm: 28,
      lensSource: "exif",
      cameraConfidence: "high",
      reprojectionRmsPx: 0.42,
      visible: true,
      opacity: 0.95,
      content: null,
    };

    const json = JSON.stringify(serializeScreenConfig(original, null));
    const parsed = JSON.parse(json);
    const restored = deserializeScreenConfig(parsed, null);

    expect(restored).toEqual(original);
  });
});
