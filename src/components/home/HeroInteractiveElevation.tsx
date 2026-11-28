"use client";

import React from "react";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import { WallElevationSvg, type ElevationLayer } from "@/components/drawings/WallElevationSvg";

export interface HeroInteractiveElevationProps {
  buildSheet: BuildSheet;
  shape: ScreenShapeType;
  layer: ElevationLayer;
  drawingCode: string;
}

export function HeroInteractiveElevation({
  buildSheet,
  shape,
  layer,
  drawingCode,
}: HeroInteractiveElevationProps) {
  return (
    <WallElevationSvg
      buildSheet={buildSheet}
      shape={shape}
      layer={layer}
      drawingCode={drawingCode}
      svgTestId="hero-wall-elevation"
    />
  );
}
