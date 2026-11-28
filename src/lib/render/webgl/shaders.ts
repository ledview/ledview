export const PHOTO_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_pos;
uniform vec2 u_photoSize;
uniform float u_viewScale;
uniform vec2 u_panOffset;
uniform vec2 u_viewport;

out vec2 v_uv;

void main() {
  vec2 photoPx = a_pos * u_photoSize;
  vec2 stagePx = photoPx * u_viewScale + u_panOffset;
  float ndcX = (stagePx.x / u_viewport.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (stagePx.y / u_viewport.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  v_uv = a_pos;
}
`;

export const PHOTO_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_photoTex;
in vec2 v_uv;
out vec4 fragColor;

void main() {
  fragColor = texture(u_photoTex, v_uv);
}
`;

export const SCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_pos3d;
in vec3 a_normal3d;
in vec2 a_uv;
in vec2 a_pinOffset;

uniform mat3 u_R;
uniform vec3 u_t;
uniform float u_fx;
uniform float u_fy;
uniform float u_cx;
uniform float u_cy;
uniform float u_viewScale;
uniform vec2 u_panOffset;
uniform vec2 u_viewport;
uniform float u_isScreenSpace;

out vec2 v_uv;
out vec3 v_camPos;
out vec3 v_camNorm;
out vec3 v_photoHomog;

void main() {
  if (u_isScreenSpace > 0.5) {
    vec2 p = a_pos3d.xy;
    vec2 stagePx = p * u_viewScale + u_panOffset;
    float ndcX = (stagePx.x / u_viewport.x) * 2.0 - 1.0;
    float ndcY = 1.0 - (stagePx.y / u_viewport.y) * 2.0;
    gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
    v_uv = a_uv;
    v_camPos = vec3(0.0, 0.0, 1.0);
    v_camNorm = vec3(0.0, 0.0, -1.0);
    v_photoHomog = vec3(p, 1.0);
  } else {
    vec3 camPos = u_R * a_pos3d + u_t;
    float zc = abs(camPos.z) < 0.0001 ? (camPos.z >= 0.0 ? 0.0001 : -0.0001) : camPos.z;
    float px = u_fx * camPos.x + u_cx * zc + a_pinOffset.x * zc;
    float py = u_fy * camPos.y + u_cy * zc + a_pinOffset.y * zc;
    float clipX = ((2.0 * u_viewScale) / u_viewport.x) * px + ((2.0 * u_panOffset.x / u_viewport.x) - 1.0) * zc;
    float clipY = ((-2.0 * u_viewScale) / u_viewport.y) * py + (1.0 - (2.0 * u_panOffset.y / u_viewport.y)) * zc;
    gl_Position = vec4(clipX, clipY, 0.0, zc);
    v_uv = a_uv;
    v_camPos = camPos;
    v_camNorm = u_R * a_normal3d;
    v_photoHomog = vec3(px, py, zc);
  }
}
`;

export const SCREEN_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_contentTex;
uniform sampler2D u_occlusionTex;
uniform vec2 u_photoSize;
uniform vec2 u_ledPixels;
uniform vec2 u_cabinetGrid;
uniform float u_hasContent;
uniform float u_hasOcclusion;
uniform float u_opacity;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturate;
uniform float u_washoutAlpha;
uniform float u_boundsMinY;
uniform float u_boundsHeight;
uniform float u_showCabinetGrid;
uniform float u_angleFalloff;
uniform float u_passType;
uniform float u_bloomThreshold;
uniform float u_bloomIntensity;
uniform float u_uvPhase;
uniform float u_isCylindrical;

in vec2 v_uv;
in vec3 v_camPos;
in vec3 v_camNorm;
in vec3 v_photoHomog;

out vec4 fragColor;

void main() {
  vec2 photoPx = v_photoHomog.xy / max(0.0001, v_photoHomog.z);
  vec2 occUv = clamp(photoPx / max(vec2(1.0), u_photoSize), 0.0, 1.0);
  float occ = u_hasOcclusion > 0.5 ? texture(u_occlusionTex, occUv).r : 0.0;
  float visMask = 1.0 - clamp(occ, 0.0, 1.0);

  if (visMask < 0.004) {
    discard;
  }

  vec2 wrappedUv = vec2(v_uv.x + u_uvPhase, v_uv.y);
  vec3 rgb;
  float alpha = u_opacity * visMask;

  if (u_hasContent > 0.5) {
    vec4 tex = texture(u_contentTex, wrappedUv);
    rgb = tex.rgb;
    alpha *= tex.a;

    // 1. Hardware brightness, contrast & saturation curve
    rgb *= u_brightness;
    rgb = (rgb - 0.5) * u_contrast + 0.5;
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(luma), rgb, u_saturate);
    rgb = clamp(rgb, 0.0, 1.0);

    // 2. Physical viewing-angle cosine falloff
    vec3 nCam = normalize(v_camNorm);
    vec3 viewDir = normalize(-v_camPos);
    float cosAngle = clamp(abs(dot(nCam, viewDir)), 0.0, 1.0);
    float angleAtten = mix(1.0 - u_angleFalloff, 1.0, pow(cosAngle, 0.75));
    rgb *= angleAtten;

    // 3. True pitch LED diode dot pattern (fades smoothly below 1.5 screen px)
    vec2 ledCoord = wrappedUv * max(vec2(1.0), u_ledPixels);
    vec2 ddx = dFdx(ledCoord);
    vec2 ddy = dFdy(ledCoord);
    float ledCellPx = 1.0 / max(0.00001, max(length(ddx), length(ddy)));
    float dotVis = smoothstep(1.5, 3.2, ledCellPx);
    if (dotVis > 0.001) {
      vec2 cell = fract(ledCoord) - 0.5;
      float r = length(cell);
      float diode = 1.0 - smoothstep(0.28, 0.48, r);
      vec3 subTint = cell.x < -0.16
        ? vec3(1.10, 0.92, 0.92)
        : (cell.x > 0.16 ? vec3(0.92, 0.92, 1.10) : vec3(0.92, 1.10, 0.92));
      vec3 pitched = rgb * mix(vec3(0.55), subTint * 1.16, diode);
      rgb = clamp(mix(rgb, pitched, dotVis), 0.0, 1.0);
    }

    // 4. Ambient daylight washout & vertical skylight reflection gradient
    if (u_washoutAlpha > 0.001) {
      float gradT = clamp((photoPx.y - u_boundsMinY) / max(1.0, u_boundsHeight), 0.0, 1.0);
      vec3 skyTop = vec3(225.0 / 255.0, 236.0 / 255.0, 250.0 / 255.0);
      vec3 skyBot = vec3(195.0 / 255.0, 210.0 / 255.0, 230.0 / 255.0);
      vec3 skyColor = mix(skyTop, skyBot, gradT);
      float skyAlpha = mix(min(0.85, u_washoutAlpha * 1.2), min(0.75, u_washoutAlpha * 0.8), gradT);
      rgb = 1.0 - (1.0 - rgb) * (1.0 - skyColor * skyAlpha);
    }
  } else {
    rgb = vec3(15.0 / 255.0, 23.0 / 255.0, 42.0 / 255.0);
    alpha = 0.75 * visMask;
  }

  // 5. Anti-aliased cabinet seams from cabinet UVs
  if (u_showCabinetGrid > 0.5) {
    vec2 cabUv = wrappedUv * max(vec2(1.0), u_cabinetGrid);
    vec2 fw = max(fwidth(cabUv), vec2(0.00001));
    vec2 distToEdge = min(fract(cabUv), 1.0 - fract(cabUv)) / fw;
    float xMask = u_isCylindrical > 0.5
      ? step(0.02, v_camNorm.z)
      : (step(0.002, v_uv.x) * step(v_uv.x, 0.998));
    float innerMask = xMask * step(0.002, v_uv.y) * step(v_uv.y, 0.998);
    float seam = (1.0 - smoothstep(0.0, 1.15, min(distToEdge.x, distToEdge.y))) * innerMask;
    vec3 cyanSeam = vec3(56.0 / 255.0, 225.0 / 255.0, 1.0);
    rgb = mix(rgb, cyanSeam, seam * 0.45);
  }

  // Plain dark top/bottom edges for Round Column without circular end caps
  if (u_isCylindrical > 0.5 && (v_uv.y < 0.015 || v_uv.y > 0.985)) {
    rgb = vec3(17.0 / 255.0, 19.0 / 255.0, 24.0 / 255.0);
    alpha = visMask;
  }

  if (u_passType > 0.5) {
    if (u_hasContent < 0.5) {
      fragColor = vec4(0.0);
      return;
    }
    float finalLuma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    float bright = max(0.0, finalLuma - u_bloomThreshold);
    float normBright = bright / max(0.05, 1.0 - u_bloomThreshold);
    vec3 glow = rgb * normBright * u_bloomIntensity * alpha;
    fragColor = vec4(glow, 1.0);
    return;
  }

  fragColor = vec4(rgb * alpha, alpha);
}
`;

export const FULLSCREEN_QUAD_VS = `#version 300 es
precision highp float;

in vec2 a_pos;
out vec2 v_uv;

void main() {
  gl_Position = vec4(a_pos * 2.0 - 1.0, 0.0, 1.0);
  v_uv = a_pos;
}
`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform vec2 u_texelOffset;

in vec2 v_uv;
out vec4 fragColor;

void main() {
  vec3 result = texture(u_tex, v_uv).rgb * 0.227027;
  result += texture(u_tex, v_uv + u_texelOffset * 1.3846153846).rgb * 0.3162162162;
  result += texture(u_tex, v_uv - u_texelOffset * 1.3846153846).rgb * 0.3162162162;
  result += texture(u_tex, v_uv + u_texelOffset * 3.2307692308).rgb * 0.0702702703;
  result += texture(u_tex, v_uv - u_texelOffset * 3.2307692308).rgb * 0.0702702703;
  fragColor = vec4(result, 1.0);
}
`;

export const LINE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_photoPos;
uniform float u_viewScale;
uniform vec2 u_panOffset;
uniform vec2 u_viewport;

void main() {
  vec2 stagePx = a_photoPos * u_viewScale + u_panOffset;
  float ndcX = (stagePx.x / u_viewport.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (stagePx.y / u_viewport.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
}
`;

export const LINE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_color;
out vec4 fragColor;

void main() {
  fragColor = u_color;
}
`;
