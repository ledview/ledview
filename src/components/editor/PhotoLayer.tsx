"use client";

import React from "react";
import { Layer, Image as KonvaImage } from "react-konva";
import type Konva from "konva";

interface PhotoLayerProps {
  image: HTMLImageElement | HTMLVideoElement;
  width: number;
  height: number;
}

export const PhotoLayer = React.forwardRef<Konva.Layer, PhotoLayerProps>(
  ({ image, width, height }, ref) => {
    return (
      <Layer ref={ref} id="photo-layer" listening={false}>
        <KonvaImage
          image={image}
          width={width}
          height={height}
        />
      </Layer>
    );
  }
);

PhotoLayer.displayName = "PhotoLayer";
