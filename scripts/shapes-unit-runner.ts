import type { CornerPoints, Point, ScreenShapeType } from "../src/types/editor";
import type { ScreenGeometry } from "../src/types/geometry";
import { buildWebGLScreenGeometry } from "../src/lib/render/webgl/mesh3d";
import {
  generateMeshForGeometry,
  getGeometryBounds,
  getGeometryCenter,
  getGeometryPolygonPoints,
} from "../src/lib/geometry/meshEngine";
import { convertScreenGeometry } from "../src/lib/geometry/convert";
import { scaleGeometryAxes } from "../src/lib/geometry/transform";
import { getScreenCorners } from "../src/lib/geometry/quad";
import {
  fitGeometryHandlesInsidePhoto,
  guardGeometryInPhoto,
} from "../src/lib/geometry/guards";
import {
  createDefaultCorners,
  translateCorners,
  translateLShapePoints,
} from "../src/lib/perspective";
import { DEFAULT_CATALOG } from "../src/lib/hardware/catalog";
import type { WebGLWingMesh } from "../src/lib/render/webgl/types";

export interface BugFinding {
  shape: ScreenShapeType;
  seedOrCase: string;
  eventSequence: string[];
  invariant: number;
  detail: string;
  numbers: Record<string, number | string>;
}

// Deterministic Mulberry32 PRNG
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getHandlesFromGeom(geom: ScreenGeometry): { key: string; pt: Point }[] {
  if (geom.type === "l-shape") {
    return [
      { key: "TL", pt: geom.points.topLeft },
      { key: "ST", pt: geom.points.spineTop },
      { key: "TR", pt: geom.points.topRight },
      { key: "BR", pt: geom.points.bottomRight },
      { key: "SB", pt: geom.points.spineBottom },
      { key: "BL", pt: geom.points.bottomLeft },
    ];
  }
  if (geom.type === "custom") {
    const pts = geom.points ?? [];
    return pts.map((pt, i) => ({ key: `P${i + 1}`, pt }));
  }
  const c = getScreenCorners(geom);
  return [
    { key: "TL", pt: c.topLeft },
    { key: "TR", pt: c.topRight },
    { key: "BR", pt: c.bottomRight },
    { key: "BL", pt: c.bottomLeft },
  ];
}

function projectWingVertexPhoto(
  wing: WebGLWingMesh,
  vertIdx: number
): { px: number; py: number; zc: number } {
  const x = wing.positions3d[vertIdx * 3];
  const y = wing.positions3d[vertIdx * 3 + 1];
  const z = wing.positions3d[vertIdx * 3 + 2];
  if (wing.isScreenSpace) {
    return { px: x, py: y, zc: 1000 };
  }
  const { R, t, K } = wing;
  const xc = R.r1.x * x + R.r2.x * y + R.r3.x * z + t.x;
  const yc = R.r1.y * x + R.r2.y * y + R.r3.y * z + t.y;
  const zc = R.r1.z * x + R.r2.z * y + R.r3.z * z + t.z;
  const safeZ = Math.abs(zc) < 1e-4 ? (zc >= 0 ? 1e-4 : -1e-4) : zc;
  const pinX = wing.pinOffsets[vertIdx * 2] ?? 0;
  const pinY = wing.pinOffsets[vertIdx * 2 + 1] ?? 0;
  return {
    px: K.fx * (xc / safeZ) + K.cx + pinX,
    py: K.fy * (yc / safeZ) + K.cy + pinY,
    zc,
  };
}

function isFiniteArray(arr: ArrayLike<number>): boolean {
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

function checkAllNumbersFinite(
  geom: ScreenGeometry,
  photoW: number,
  photoH: number,
  cols: number,
  rows: number,
  cabW: number,
  cabH: number,
  focal35mm: number,
  shape: ScreenShapeType,
  seedOrCase: string,
  seq: string[],
  findings: BugFinding[]
): void {
  const glData = buildWebGLScreenGeometry(geom, {
    photoWidth: photoW,
    photoHeight: photoH,
    cols,
    rows,
    cabW,
    cabH,
    focal35mm,
    lensSource: "assumed",
  });

  const mesh2d = generateMeshForGeometry(geom, cols, rows, cabW, cabH, {
    imageWidthPx: photoW,
    imageHeightPx: photoH,
    focal35mm,
    lensSource: "assumed",
    cabW,
    cabH,
  });

  const polyPts = getGeometryPolygonPoints(geom, cols, rows, {
    imageWidthPx: photoW,
    imageHeightPx: photoH,
    focal35mm,
    lensSource: "assumed",
    cabW,
    cabH,
  });

  const handles = getHandlesFromGeom(geom);

  // Invariant 2: Finite check
  if (
    !isFiniteArray(polyPts) ||
    mesh2d.vertices.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y)) ||
    handles.some((h) => !Number.isFinite(h.pt.x) || !Number.isFinite(h.pt.y))
  ) {
    findings.push({
      shape,
      seedOrCase,
      eventSequence: [...seq],
      invariant: 2,
      detail: "NaN or Infinity detected in 2D mesh vertices, polygon boundary, or handles",
      numbers: { photoW, photoH, cols, rows, focal35mm },
    });
    return;
  }

  for (let wi = 0; wi < glData.wings.length; wi++) {
    const w = glData.wings[wi];
    const uniformsOk =
      isFiniteArray(w.positions3d) &&
      isFiniteArray(w.normals3d) &&
      isFiniteArray(w.uvs) &&
      isFiniteArray(w.pinOffsets) &&
      Number.isFinite(w.K.fx) &&
      Number.isFinite(w.K.fy) &&
      Number.isFinite(w.K.cx) &&
      Number.isFinite(w.K.cy) &&
      Number.isFinite(w.t.x) &&
      Number.isFinite(w.t.y) &&
      Number.isFinite(w.t.z);

    if (!uniformsOk) {
      findings.push({
        shape,
        seedOrCase,
        eventSequence: [...seq],
        invariant: 2,
        detail: `NaN or Infinity in WebGL wing ${wi} buffers or camera uniforms`,
        numbers: { fx: w.K.fx, tz: w.t.z },
      });
      return;
    }

    // Invariant 1 & 3 (from WebGL projected vertices)
    const vCount = w.positions3d.length / 3;
    let minZc = Infinity;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    const wingProjected: { px: number; py: number; zc: number }[] = [];
    for (let vi = 0; vi < vCount; vi++) {
      const p = projectWingVertexPhoto(w, vi);
      wingProjected.push(p);
      if (p.zc < minZc) minZc = p.zc;
      if (p.px < minX) minX = p.px;
      if (p.px > maxX) maxX = p.px;
      if (p.py < minY) minY = p.py;
      if (p.py > maxY) maxY = p.py;
    }

    if (!w.isScreenSpace) {
      const minSafeZ = Math.max(10, Math.abs(w.t.z) * 0.05);
      if (minZc <= 10 || minZc < minSafeZ) {
        findings.push({
          shape,
          seedOrCase,
          eventSequence: [...seq],
          invariant: 1,
          detail: `Camera-space vertex depth minZc=${minZc.toFixed(2)} <= safe threshold (${minSafeZ.toFixed(1)} mm)`,
          numbers: {
            minZc: Number(minZc.toFixed(2)),
            tz: Number(w.t.z.toFixed(2)),
            cols,
            rows,
            radiusMm: (geom as { radiusMm?: number }).radiusMm ?? 0,
          },
        });
      }
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const intersects = maxX >= 0 && minX <= photoW && maxY >= 0 && minY <= photoH;
    const centerInPhoto = cx >= 0 && cx <= photoW && cy >= 0 && cy <= photoH;
    if (!intersects || !centerInPhoto || !Number.isFinite(cx) || !Number.isFinite(cy)) {
      findings.push({
        shape,
        seedOrCase,
        eventSequence: [...seq],
        invariant: 3,
        detail: `Projected WebGL bbox [${minX.toFixed(1)}, ${minY.toFixed(1)}, ${maxX.toFixed(1)}, ${maxY.toFixed(1)}] center (${cx.toFixed(1)}, ${cy.toFixed(1)}) escaped photo ${photoW}x${photoH}`,
        numbers: {
          minX: Number(minX.toFixed(1)),
          minY: Number(minY.toFixed(1)),
          maxX: Number(maxX.toFixed(1)),
          maxY: Number(maxY.toFixed(1)),
          cx: Number(cx.toFixed(1)),
          cy: Number(cy.toFixed(1)),
          photoW,
          photoH,
        },
      });
    }

    // Invariant 5: Handle to corresponding WebGL corner vertex distance <= 1 px
    if (!w.isScreenSpace && (geom.type === "flat" || geom.type === "curved" || geom.type === "cylindrical")) {
      const c = getScreenCorners(geom);
      // Compare 4 corners of vertex grid (for quad: idx 0=TL, 1=TR, 2=BR, 3=BL; for strip uSegs: row0=0..uSegs, row1=stride..stride+uSegs)
      const isQuad = vCount === 4;
      let trIdx = 1;
      let blIdx = Math.max(0, vCount - 1);
      if (!isQuad) {
        trIdx = 0;
        for (let vi = 0; vi < vCount; vi++) {
          const vCoord = w.uvs[vi * 2 + 1];
          if (Math.abs(vCoord) < 1e-4) trIdx = vi;
          if (Math.abs(vCoord - 1) < 1e-4 && blIdx === vCount - 1) blIdx = vi;
        }
      }
      const topLeftIdx = 0;
      const topRightIdx = isQuad ? 1 : trIdx;
      const botRightIdx = isQuad ? 2 : vCount - 1;
      const botLeftIdx = isQuad ? 3 : blIdx;

      const checks: [string, Point, number][] = [
        ["TL", c.topLeft, topLeftIdx],
        ["TR", c.topRight, topRightIdx],
        ["BR", c.bottomRight, botRightIdx],
        ["BL", c.bottomLeft, botLeftIdx],
      ];
      for (const [label, hPt, vIdx] of checks) {
        const vp = wingProjected[vIdx];
        if (!vp) continue;
        const errPx = Math.hypot(vp.px - hPt.x, vp.py - hPt.y);
        if (errPx > 1.0 || !Number.isFinite(errPx)) {
          findings.push({
            shape,
            seedOrCase,
            eventSequence: [...seq],
            invariant: 5,
            detail: `Handle ${label} (${hPt.x.toFixed(1)}, ${hPt.y.toFixed(1)}) differs from WebGL vertex (${vp.px.toFixed(1)}, ${vp.py.toFixed(1)}) by ${errPx.toFixed(2)} px (> 1.0 px)`,
            numbers: {
              handleX: Number(hPt.x.toFixed(1)),
              handleY: Number(hPt.y.toFixed(1)),
              vertexX: Number(vp.px.toFixed(1)),
              vertexY: Number(vp.py.toFixed(1)),
              errPx: Number(errPx.toFixed(2)),
            },
          });
        }
      }
    }
  }

  // Invariant 4: Every handle within photo + 10% margin (can still lie inside viewport)
  const marginX = photoW * 0.1;
  const marginY = photoH * 0.1;
  for (const h of handles) {
    if (
      h.pt.x < -marginX ||
      h.pt.x > photoW + marginX ||
      h.pt.y < -marginY ||
      h.pt.y > photoH + marginY
    ) {
      findings.push({
        shape,
        seedOrCase,
        eventSequence: [...seq],
        invariant: 4,
        detail: `Handle ${h.key} (${h.pt.x.toFixed(1)}, ${h.pt.y.toFixed(1)}) outside photo + 10% margin ([${(-marginX).toFixed(0)}..${(photoW + marginX).toFixed(0)}])`,
        numbers: {
          hx: Number(h.pt.x.toFixed(1)),
          hy: Number(h.pt.y.toFixed(1)),
          photoW,
          photoH,
        },
      });
    }
  }

  // Invariant 7: Determinism check
  const glData2 = buildWebGLScreenGeometry(geom, {
    photoWidth: photoW,
    photoHeight: photoH,
    cols,
    rows,
    cabW,
    cabH,
    focal35mm,
    lensSource: "assumed",
  });
  if (
    glData.wings.length !== glData2.wings.length ||
    (glData.wings[0] &&
      glData2.wings[0] &&
      Math.abs((glData.wings[0].t.z ?? 0) - (glData2.wings[0].t.z ?? 0)) > 1e-6)
  ) {
    findings.push({
      shape,
      seedOrCase,
      eventSequence: [...seq],
      invariant: 7,
      detail: "Non-deterministic WebGL geometry build",
      numbers: {},
    });
  }
}

export function runUnitAndSeededShapeSweep(): {
  findings: BugFinding[];
  totalChecks: number;
} {
  const findings: BugFinding[] = [];
  let totalChecks = 0;

  const shapes: ScreenShapeType[] = ["flat", "curved", "cylindrical", "l-shape", "custom"];
  const photoW = 1600;
  const photoH = 900;
  const pDefault = DEFAULT_CATALOG[1]; // 500x500 mm
  const pOutdoor = DEFAULT_CATALOG[4]; // 960x960 mm

  // Part A: Scripted lifecycle event sequence per shape
  for (const targetShape of shapes) {
    const seq: string[] = [];
    let cols = 8;
    let rows = 5;
    let cabW = pDefault.cabinetMm.w;
    let cabH = pDefault.cabinetMm.h;
    let focal35mm = 26;

    const initCorners = createDefaultCorners(
      photoW / 2,
      photoH / 2,
      Math.round(photoW * 0.35),
      Math.round(photoW * 0.35 * (9 / 16))
    );
    let geom: ScreenGeometry = { type: "flat", corners: initCorners };

    const record = (stepName: string) => {
      seq.push(stepName);
      totalChecks++;
      checkAllNumbersFinite(
        geom,
        photoW,
        photoH,
        cols,
        rows,
        cabW,
        cabH,
        focal35mm,
        targetShape,
        "lifecycle",
        seq,
        findings
      );
    };

    // 1. Add fresh
    geom = convertScreenGeometry({ type: "flat", corners: initCorners }, targetShape);
    record(`add(${targetShape})`);

    // 2. Switch from every other shape -> targetShape & check Invariant 6
    for (const prevShape of shapes) {
      if (prevShape === targetShape) continue;
      const beforeGeom = convertScreenGeometry({ type: "flat", corners: initCorners }, prevShape);
      const beforeBounds = getGeometryBounds(beforeGeom);
      const beforeCenter = getGeometryCenter(beforeGeom);
      const switched = convertScreenGeometry(beforeGeom, targetShape);
      const afterBounds = getGeometryBounds(switched);
      const afterCenter = getGeometryCenter(switched);

      const dxRatio = Math.abs(afterCenter.x - beforeCenter.x) / photoW;
      const dyRatio = Math.abs(afterCenter.y - beforeCenter.y) / photoH;
      const wRatio = afterBounds.width / Math.max(1, beforeBounds.width);
      const hRatio = afterBounds.height / Math.max(1, beforeBounds.height);
      totalChecks++;
      if (dxRatio > 0.05 || dyRatio > 0.05 || wRatio < 0.75 || wRatio > 1.25 || hRatio < 0.75 || hRatio > 1.25) {
        findings.push({
          shape: targetShape,
          seedOrCase: `switch:${prevShape}->${targetShape}`,
          eventSequence: [`add(${prevShape})`, `switch(${targetShape})`],
          invariant: 6,
          detail: `Shape switch jumped center (${(dxRatio * 100).toFixed(1)}%, ${(dyRatio * 100).toFixed(1)}%) or size (${wRatio.toFixed(2)}x, ${hRatio.toFixed(2)}x)`,
          numbers: { dxRatio, dyRatio, wRatio, hRatio },
        });
      }
      geom = switched;
      record(`switch(${prevShape}->${targetShape})`);
    }

    // 3. Change radius (tight to wide)
    if (geom.type === "curved" || geom.type === "cylindrical") {
      for (const radMm of [1500, 3000, 6000, 12000]) {
        geom = { ...geom, radiusMm: radMm };
        record(`radius(${radMm}mm)`);
      }
    }

    // 4. Change width and height dramatically (e.g., 4000->12000 mm -> 2000 mm)
    const oldW = cols * cabW;
    const oldH = rows * cabH;
    const newW = 12000;
    const newH = 6000;
    cols = Math.round(newW / cabW);
    rows = Math.round(newH / cabH);
    geom = fitGeometryHandlesInsidePhoto(
      scaleGeometryAxes(geom, newW / oldW, newH / oldH),
      photoW,
      photoH,
      0.04
    );
    record(`resize(${newW}x${newH}mm)`);

    // 5. Change product (switch cabinet size)
    cabW = pOutdoor.cabinetMm.w;
    cabH = pOutdoor.cabinetMm.h;
    cols = Math.max(1, Math.round(newW / cabW));
    rows = Math.max(1, Math.round(newH / cabH));
    record(`product(${pOutdoor.id})`);

    // 6. Change focal length (18mm wide -> 85mm tele)
    for (const f of [18, 50, 85]) {
      focal35mm = f;
      record(`focal(${f}mm)`);
    }

    // 7. Drag corner handles & whole screen (with runtime keep-in-view guard)
    if (geom.type === "l-shape") {
      geom = guardGeometryInPhoto(
        { ...geom, points: translateLShapePoints(geom.points, 120, -60) },
        photoW,
        photoH
      ).geometry;
      record("moveWhole(+120,-60)");
    } else if (geom.type === "custom" && geom.points) {
      geom = guardGeometryInPhoto(
        { ...geom, points: geom.points.map((p) => ({ x: p.x + 120, y: p.y - 60 })) },
        photoW,
        photoH
      ).geometry;
      record("moveWhole(+120,-60)");
    } else if ("corners" in geom && geom.corners) {
      geom = guardGeometryInPhoto(
        { ...geom, corners: translateCorners(geom.corners, 120, -60) },
        photoW,
        photoH
      ).geometry;
      record("moveWhole(+120,-60)");
    }
  }

  // Part B: 300 seeded random perspective/corner layouts per shape (deterministic)
  for (let sIdx = 0; sIdx < shapes.length; sIdx++) {
    const shape = shapes[sIdx];
    for (let layoutSeed = 1; layoutSeed <= 300; layoutSeed++) {
      const rng = createRng(10000 * (sIdx + 1) + layoutSeed);
      // Generate realistic & stressed random convex quad inside 1600x900 photo (with perspective taper & slant)
      const cx = 320 + rng() * 960;
      const cy = 200 + rng() * 500;
      const halfW = 140 + rng() * 340;
      const halfH = 90 + rng() * 220;
      const perspL = 0.5 + rng() * 0.9;
      const perspR = 0.5 + rng() * 0.9;
      const shearY = (rng() - 0.5) * 180;
      const radiusMm = shape === "cylindrical" ? 400 + rng() * 1400 : 1200 + rng() * 8800;
      const cols = 3 + Math.floor(rng() * 10);
      const rows = 2 + Math.floor(rng() * 6);
      const focal = [20, 26, 35, 50][Math.floor(rng() * 4)];

      const corners: CornerPoints = {
        topLeft: {
          x: Math.max(20, Math.min(photoW - 40, cx - halfW)),
          y: Math.max(20, Math.min(photoH - 40, cy - halfH * perspL)),
        },
        topRight: {
          x: Math.max(40, Math.min(photoW - 20, cx + halfW)),
          y: Math.max(20, Math.min(photoH - 40, cy + shearY - halfH * perspR)),
        },
        bottomRight: {
          x: Math.max(40, Math.min(photoW - 20, cx + halfW)),
          y: Math.max(40, Math.min(photoH - 20, cy + shearY + halfH * perspR)),
        },
        bottomLeft: {
          x: Math.max(20, Math.min(photoW - 40, cx - halfW)),
          y: Math.max(40, Math.min(photoH - 20, cy + halfH * perspL)),
        },
      };

      let geom = convertScreenGeometry({ type: "flat", corners }, shape);
      if (geom.type === "curved") {
        geom = {
          ...geom,
          radiusMm,
          curveIntensity: rng() > 0.5 ? -55 : 55,
          arcDirection: rng() > 0.5 ? "concave" : "convex",
        };
      } else if (geom.type === "cylindrical") {
        geom = {
          ...geom,
          radiusMm,
          curveIntensity: 45,
        };
      }

      totalChecks++;
      checkAllNumbersFinite(
        geom,
        photoW,
        photoH,
        cols,
        rows,
        500,
        500,
        focal,
        shape,
        `random-seed-${layoutSeed}`,
        [`random(${shape}, cols=${cols}, rows=${rows}, R=${Math.round(radiusMm)}, f=${focal})`],
        findings
      );
    }
  }

  return { findings, totalChecks };
}
