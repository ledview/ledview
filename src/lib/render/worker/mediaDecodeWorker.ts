/// <reference lib="webworker" />

interface DecodeRequest {
  id: number;
  blob: Blob;
  maxInteractiveDim: number;
}

self.addEventListener("message", async (ev: MessageEvent<DecodeRequest>) => {
  const { id, blob, maxInteractiveDim } = ev.data;
  try {
    const fullBitmap = await createImageBitmap(blob);
    const width = fullBitmap.width;
    const height = fullBitmap.height;
    const longSide = Math.max(width, height);

    if (maxInteractiveDim > 0 && longSide > maxInteractiveDim) {
      const scale = maxInteractiveDim / longSide;
      const previewWidth = Math.max(1, Math.round(width * scale));
      const previewHeight = Math.max(1, Math.round(height * scale));
      const previewBitmap = await createImageBitmap(fullBitmap, {
        resizeWidth: previewWidth,
        resizeHeight: previewHeight,
        resizeQuality: longSide > 3000 ? "low" : "medium",
      });
      fullBitmap.close();
      self.postMessage(
        {
          id,
          ok: true,
          width,
          height,
          previewWidth,
          previewHeight,
          bitmap: previewBitmap,
        },
        [previewBitmap]
      );
      return;
    }

    self.postMessage(
      {
        id,
        ok: true,
        width,
        height,
        previewWidth: width,
        previewHeight: height,
        bitmap: fullBitmap,
      },
      [fullBitmap]
    );
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Worker image decode failed",
    });
  }
});

export {};
