export const referenceWidth = 1680;
export const referenceHeight = 946;
const bowX = 4;
const bowY = 6;
const bulgeX = 1.6;
const bulgeY = 1;

export function sourcePoint(x: number, y: number, intensity: number) {
  const u = x * 2 - 1;
  const v = y * 2 - 1;
  return {
    x: Math.max(0, Math.min(1, x + intensity * u * (bowX * v * v + bulgeX * u * u) / referenceWidth)),
    y: Math.max(0, Math.min(1, y + intensity * v * (bowY * u * u + bulgeY * v * v) / referenceHeight)),
  };
}

export const vertex = `#version 300 es
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 content;
uniform bool projected;
out vec2 uv;

void main() {
  if (projected) {
    uv = content;
    gl_Position = vec4(corner.xy, 0.0, corner.z);
  } else {
    uv = vec2(corner.x, 1.0 - corner.y);
    gl_Position = vec4(corner.xy * 2.0 - 1.0, 0.0, 1.0);
  }
}
`;

export const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D frame;
uniform bool projected;
uniform float intensity;
uniform float tick;
uniform vec2 glowLevels;
uniform float rows;
uniform float spread;
in vec2 uv;
out vec4 color;

const vec2 reference = vec2(${referenceWidth}, ${referenceHeight});
const vec2 bow = vec2(${bowX}, ${bowY});
const vec2 bulge = vec2(${bulgeX}, ${bulgeY});

float grain(vec2 pixel) {
  vec3 p = fract(vec3(pixel.xyx) * 0.1031 + tick);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z) - 0.5;
}

void main() {
  vec2 p = uv * 2.0 - 1.0;
  vec2 squared = p * p;
  vec2 curve = projected ? vec2(0.0) : bow * squared.yx;
  vec2 sampleUv = projected ? uv : uv + intensity * p * (curve + bulge * squared) / reference;
  vec3 ink = textureLod(frame, sampleUv, 0.0).rgb;
  vec2 glowUv = mix(sampleUv, uv, smoothstep(0.75, 1.0, spread));
  float nearGlow = textureLod(frame, glowUv, glowLevels.x).g * 255.0 - 21.0;
  float glow = nearGlow * 0.247;
  if (glowLevels.y > 0.0) {
    float farGlow = textureLod(frame, glowUv, glowLevels.y).g * 255.0 - 21.0;
    glow += farGlow * 0.142;
  }

  vec2 inset = min(uv, 1.0 - uv) * reference - curve;
  float edge = min(inset.x, inset.y);
  if (projected && edge < 0.0) discard;
  float mask = clamp(edge * 0.25, 0.0, 1.0);
  float vignette = 1.053 - 0.054 * dot(p, p);
  float row = uv.y * rows;
  float visibility = 1.0 - smoothstep(1.0, 1.5, fwidth(row));
  float scan = 0.973 + 0.028 * cos((row - 0.5) * 2.095) * visibility;
  float signal = (ink.g * 255.0 - 21.0 + glow) * mask * vignette * scan;
  float q = floor(clamp(15.0 + signal, 0.0, 255.0));
  q = mix(4.0, q, smoothstep(0.0, max(0.8, fwidth(edge)), edge));
  float n = q - 15.0;
  vec3 phosphor = vec3(3.0 + n * (0.46 + n * 0.00065), q, 7.0 + n * 0.659);
  phosphor = floor(phosphor) + grain(gl_FragCoord.xy) * vec3(1.2, 2.4, 1.6);
  vec3 signalColor = mix(ink, phosphor / 255.0, intensity);
  color = vec4(signalColor, projected ? max(0.67, max(signalColor.r, max(signalColor.g, signalColor.b))) : 1.0);
}
`;
