import { describe, it, expect } from "vitest";
import {
  isConvexQuad,
  clampHandleToPhotoMargin,
  clampPhysicalSpecToMinCabinet,
  computeReliabilitySummary,
} from "../guards";
import type { LedScreenConfig } from "../../../types/editor";

describe("Input Guards & Reliability (Part 5)", () => {
  it("rejects non-convex and self-intersecting chords", () => {
    expect(
      isConvexQuad({
        topLeft: { x: 100, y: 100 },
        topRight: { x: 500, y: 100 },
        bottomRight: { x: 500, y: 300 },
        bottomLeft: { x: 100, y: 300 },
      })
    ).toBe(true);

    // Bowtie self-intersecting quad
    expect(
      isConvexQuad({
        topLeft: { x: 100, y: 100 },
        topRight: { x: 500, y: 300 },
        bottomRight: { x: 500, y: 100 },
        bottomLeft: { x: 100, y: 300 },
      })
    ).toBe(false);

    // Concave quad (bottomRight pushed inside)
    expect(
      isConvexQuad({
        topLeft: { x: 100, y: 100 },
        topRight: { x: 500, y: 100 },
        bottomRight: { x: 200, y: 150 },
        bottomLeft: { x: 100, y: 300 },
      })
    ).toBe(false);
  });

  it("clamps handles within 20% outside the photo bounds", () => {
    const p1 = clampHandleToPhotoMargin({ x: -500, y: 1500 }, 1000, 800, 0.2);
    expect(p1).toEqual({ x: -200, y: 960 });

    const p2 = clampHandleToPhotoMargin({ x: 500, y: 400 }, 1000, 800, 0.2);
    expect(p2).toEqual({ x: 500, y: 400 });
  });

  it("enforces minimum 1-cabinet physical size", () => {
    expect(clampPhysicalSpecToMinCabinet(100, 200, 500, 500)).toEqual({
      widthMm: 500,
      heightMm: 500,
    });
    expect(clampPhysicalSpecToMinCabinet(4000, 2500, 500, 500)).toEqual({
      widthMm: 4000,
      heightMm: 2500,
    });
  });

  it("flags indicative banner when scale is not set", () => {
    const screen = {
      id: "s1",
      name: "Screen 1",
      visible: true,
      opacity: 1,
      brightness: 100,
      pitchMm: 2.5,
      geometry: {
        type: "flat",
        corners: {
          topLeft: { x: 300, y: 200 },
          topRight: { x: 900, y: 200 },
          bottomRight: { x: 900, y: 500 },
          bottomLeft: { x: 300, y: 500 },
        },
      },
      physicalSpec: { widthMm: 4000, heightMm: 2000, pitchMm: 2.5 },
      content: null,
    } as LedScreenConfig;

    const summary = computeReliabilitySummary(screen, 1280, 720);
    expect(summary.scaleSource).toBe("none");
    expect(summary.showIndicativeBanner).toBe(true);
  });
});
