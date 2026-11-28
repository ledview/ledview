import { LIGHTING_ENVIRONMENTS, type LightingEnvironment } from "./build";

export interface LightingSimulationResult {
  /** CSS canvas 2D filter string */
  cssFilter: string;
  /** Milky daylight washout overlay alpha (0..0.72) */
  washoutAlpha: number;
  /** Whether the product is visibly under-bright for the environment */
  isWashedOut: boolean;
  /** Effective contrast ratio indicator (1.0 = ideal) */
  nitsRatio: number;
}

/**
 * Physically based LED luminance & ambient washout calculation.
 * Compares the selected product's real nits against the environment's
 * ambient light floor. An under-bright indoor panel placed in direct sun
 * loses contrast and receives a realistic surface glare veil.
 */
export function computeLightingSimulation(
  productNits: number,
  lightingEnv: LightingEnvironment = "indoor_windows",
  userBrightnessPct = 100,
  userAmbientGlarePct?: number
): LightingSimulationResult {
  const env = LIGHTING_ENVIRONMENTS[lightingEnv];
  const safeNits = Math.max(100, productNits);
  const nitsRatio = safeNits / env.minNits;

  const brightnessScale = Math.max(0.5, Math.min(1.6, userBrightnessPct / 100));
  const effectiveRatio = nitsRatio * brightnessScale;

  const baseAmbient =
    userAmbientGlarePct !== undefined
      ? Math.max(0, Math.min(100, userAmbientGlarePct)) / 100
      : env.ambientWashoutPct / 100;

  let brightnessCss = 100;
  let contrastCss = 100;
  let saturateCss = 100;
  let washoutAlpha = 0;

  if (effectiveRatio >= 1.0) {
    // Product meets or exceeds environment nits requirement
    const headroom = Math.min(0.6, (effectiveRatio - 1.0) * 0.25);
    brightnessCss = Math.round((100 + headroom * 30) * (0.9 + brightnessScale * 0.1));
    contrastCss = Math.round(104 + headroom * 20);
    saturateCss = Math.round(102 + headroom * 15);
    washoutAlpha = Number((baseAmbient * 0.14).toFixed(3));
  } else {
    // Under-bright product: visible washout and contrast compression
    const deficit = 1.0 - effectiveRatio; // 0..0.9
    brightnessCss = Math.round(95 - deficit * 18);
    contrastCss = Math.round(Math.max(42, 100 - deficit * 55));
    saturateCss = Math.round(Math.max(45, 100 - deficit * 48));
    washoutAlpha = Number(Math.min(0.72, baseAmbient * (0.35 + deficit * 0.65)).toFixed(3));
  }

  return {
    cssFilter: `brightness(${brightnessCss}%) contrast(${contrastCss}%) saturate(${saturateCss}%)`,
    washoutAlpha,
    isWashedOut: nitsRatio < 1.0,
    nitsRatio: Number(nitsRatio.toFixed(2)),
  };
}
