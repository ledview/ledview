import { describe, it, expect } from "vitest";
import {
  recoverFlatQuadAspectRatio,
  computeMmPerPixelFromReference,
} from "../homographyScale";

describe("Real-world Scale & Homography Aspect Recovery (Part C)", () => {
  it("falls back cleanly on fronto-parallel near-parallel edges", () => {
    const res = recoverFlatQuadAspectRatio(
      {
        topLeft: { x: 200, y: 200 },
        topRight: { x: 1000, y: 200 },
        bottomRight: { x: 1000, y: 600 },
        bottomLeft: { x: 200, y: 600 },
      },
      1280,
      720
    );

    expect(res.method).toBe("pixel_fallback");
    expect(res.aspectRatio).toBeCloseTo(2.0, 2);
    expect(res.reason).toBeTruthy();
  });

  it("computes mm per pixel accurately from a reference line", () => {
    const mmPerPx = computeMmPerPixelFromReference(
      { x: 100, y: 100 },
      { x: 100, y: 310 },
      2100
    );
    expect(mmPerPx).toBeCloseTo(10, 4);
  });
});
