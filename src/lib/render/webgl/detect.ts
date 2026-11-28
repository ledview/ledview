export function shouldForceCanvas2D(): boolean {
  if (typeof window === "undefined") return false;
  if ((window as { __LEDVIEW_FORCE_2D?: boolean }).__LEDVIEW_FORCE_2D === true) {
    return true;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("renderer") === "2d";
  } catch {
    return false;
  }
}

export function isWebGL2Supported(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) return false;
    const ext = gl.getExtension("WEBGL_lose_context");
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function isWebGL2Active(): boolean {
  return !shouldForceCanvas2D() && isWebGL2Supported();
}
