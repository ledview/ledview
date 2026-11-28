import { describe, it, expect } from "vitest";
import { buildWebGLScreenGeometry } from "../mesh3d";
import { isWebGL2Supported, shouldForceCanvas2D } from "../detect";
import { MAX_INTERACTIVE_TEXTURE_DIM } from "../../worker/mediaWorkerClient";
import { muxH264ToMp4 } from "../../../export/mp4Muxer";

describe("WebGL2 3D geometry & MP4 muxer", () => {
  it("builds a single perspective 2-triangle 3D quad with normals for flat screens", () => {
    const geom = {
      type: "flat" as const,
      corners: {
        topLeft: { x: 400, y: 200 },
        topRight: { x: 1200, y: 240 },
        bottomRight: { x: 1180, y: 580 },
        bottomLeft: { x: 420, y: 600 },
      },
    };
    const data = buildWebGLScreenGeometry(geom, {
      photoWidth: 1600,
      photoHeight: 900,
      cols: 8,
      rows: 4,
      cabW: 500,
      cabH: 500,
    });
    expect(data.wings).toHaveLength(1);
    const wing = data.wings[0];
    expect(wing.positions3d.length / 3).toBe(4);
    expect(wing.normals3d.length / 3).toBe(4);
    expect(wing.indices.length).toBe(6);
    expect(wing.K.fx).toBeGreaterThan(0);
    expect(wing.t.z).toBeGreaterThan(0);
  });

  it("builds a 1-row cylindrical arc strip with curved surface normals for curved screens", () => {
    const geom = {
      type: "curved" as const,
      corners: {
        topLeft: { x: 300, y: 250 },
        topRight: { x: 1300, y: 250 },
        bottomRight: { x: 1300, y: 620 },
        bottomLeft: { x: 300, y: 620 },
      },
      curveIntensity: -40,
      radiusMm: 6000,
      arcDirection: "concave" as const,
    };
    const data = buildWebGLScreenGeometry(geom, {
      photoWidth: 1600,
      photoHeight: 900,
      cols: 12,
      rows: 4,
      cabW: 500,
      cabH: 500,
    });
    expect(data.wings).toHaveLength(1);
    const wing = data.wings[0];
    // 1 vertical row -> 2 rows * (cols*3 + 1) = 74 vertices
    expect(wing.positions3d.length / 3).toBe(74);
    // Outward X normal component flips sign from left edge to right edge
    const leftNx = wing.normals3d[0];
    const rightNx = wing.normals3d[36 * 3];
    expect(leftNx).not.toBe(0);
    expect(Math.sign(leftNx)).toBe(-Math.sign(rightNx));
  });

  it("builds independent Left and Right 3D pose wings for l-shape corner screens", () => {
    const geom = {
      type: "l-shape" as const,
      points: {
        topLeft: { x: 400, y: 220 },
        spineTop: { x: 780, y: 195 },
        topRight: { x: 1120, y: 245 },
        bottomRight: { x: 1120, y: 540 },
        spineBottom: { x: 780, y: 520 },
        bottomLeft: { x: 440, y: 535 },
      },
      splitRatio: 0.5,
    };
    const data = buildWebGLScreenGeometry(geom, {
      photoWidth: 1600,
      photoHeight: 1200,
      cols: 9,
      rows: 3,
      cabW: 960,
      cabH: 960,
    });
    expect(data.wings).toHaveLength(2);
    expect(data.wings[0].uvs[2]).toBeCloseTo(0.5, 4);
    expect(data.wings[1].uvs[0]).toBeCloseTo(0.5, 4);
    expect(data.wings[1].uvs[2]).toBeCloseTo(1.0, 4);
  });

  it("feature-detects WebGL2 safely and enforces 2560px interactive ceiling", () => {
    expect(typeof isWebGL2Supported()).toBe("boolean");
    expect(shouldForceCanvas2D()).toBe(false);
    expect(MAX_INTERACTIVE_TEXTURE_DIM).toBe(2560);
  });

  it("muxes H.264 AVCC samples into a fast-start ISO BMFF MP4 container", () => {
    const fakeAvcC = new Uint8Array([1, 0x4d, 0x00, 0x33, 0xff, 0xe1, 0, 2, 0x67, 0x4d, 1, 0, 2, 0x68, 0xee]);
    const sample1 = new Uint8Array([0, 0, 0, 4, 0x65, 0x88, 0x84, 0x21]);
    const sample2 = new Uint8Array([0, 0, 0, 3, 0x41, 0x9a, 0x22]);
    const mp4 = muxH264ToMp4({
      width: 1920,
      height: 1080,
      fps: 30,
      avcC: fakeAvcC,
      samples: [
        { data: sample1, durationUs: 33333, isKey: true },
        { data: sample2, durationUs: 33333, isKey: false },
      ],
    });
    const tag0 = String.fromCharCode(mp4[4], mp4[5], mp4[6], mp4[7]);
    expect(tag0).toBe("ftyp");
    const ascii = new TextDecoder().decode(mp4);
    expect(ascii).toContain("moov");
    expect(ascii).toContain("avc1");
    expect(ascii).toContain("avcC");
    expect(ascii).toContain("mdat");
  });
});
