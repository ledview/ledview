import { describe, it, expect } from "vitest";
import { clampFeatherPx, isPointInPolygon } from "../occlusion";

describe("Occlusion Masks (Part 4)", () => {
  it("clamps feather between 0 and 4 px", () => {
    expect(clampFeatherPx(-2)).toBe(0);
    expect(clampFeatherPx(0)).toBe(0);
    expect(clampFeatherPx(2.5)).toBe(2.5);
    expect(clampFeatherPx(10)).toBe(4);
    expect(clampFeatherPx(Number.NaN)).toBe(0);
  });

  it("detects interior vs exterior points for foreground occlusion polygons", () => {
    const pillar = [
      { x: 100, y: 50 },
      { x: 140, y: 50 },
      { x: 140, y: 300 },
      { x: 100, y: 300 },
    ];
    expect(isPointInPolygon({ x: 120, y: 150 }, pillar)).toBe(true);
    expect(isPointInPolygon({ x: 50, y: 150 }, pillar)).toBe(false);
    expect(isPointInPolygon({ x: 200, y: 150 }, pillar)).toBe(false);
  });
});
