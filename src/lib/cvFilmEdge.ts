import { CONFIG } from "@/config/constants";

const edge = CONFIG.cvProjects.EDGE;

export const cvFilmEdge = `
uniform vec3 uCvLight;
vec2 edgeUv;
float edgeStrength;

const vec2 filmSize = vec2(${CONFIG.projectPreview.ASPECT.toFixed(4)}, 1.0);
const float glassWidth = ${edge.WIDTH.toFixed(5)};

float filmDistance(vec2 uv) {
  vec2 q = (abs(uv - .5) - .5) * filmSize + uPreviewRadiusUv.y;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uPreviewRadiusUv.y;
}

vec2 filmNormal(vec2 uv) {
  vec2 q = (abs(uv - .5) - .5) * filmSize + uPreviewRadiusUv.y;
  vec2 n = max(q, 0.0);
  return sign(uv - .5) * (max(q.x, q.y) > 0.0 ? normalize(n) : vec2(step(q.y, q.x), step(q.x, q.y)));
}

float filmNoise(vec2 uv, out float strength) {
  float tick = floor(uPreviewTime * uPreviewGlitchParams.w);
  float row = floor(uv.y * ${edge.BANDS.toFixed(1)});
  float r = previewHash(vec2(row + 5.17, tick));
  float scan = fract(uPreviewTime * .29 + .32);
  float track = 1.0 - smoothstep(.003, .024, abs(uv.y - scan));
  strength = uCvLight.z * max(step(.955, r), track);
  float rough = 1.0 - smoothstep(.0, .076, abs(filmDistance(uv)));
  float band = projectGlitchSlice(floor(uv.y * 29.0), uPreviewTime, 1.0, vec4(0.0, 1.0, 0.0, uPreviewGlitchParams.w));
  float jump = previewHash(vec2(row, tick + .71)) * 2.0 - 1.0;
  return (jump * strength * (1.0 + 2.7 * rough) + uCvLight.z * rough * band * ${edge.JITTER.toFixed(3)}) * ${edge.SLICE.toFixed(5)};
}

vec2 filmLens(vec2 uv, out vec2 split, float strength) {
  float d = filmDistance(uv);
  vec2 n = filmNormal(uv) / filmSize;
  split = vec2(strength * ${edge.SPLIT.toFixed(5)}, 0.0);
  #ifdef CV_ECHO
    float roll = smoothstep(-.012, .012, d);
    split += vec2(.003, -.0015) * roll;
    return uv - n * roll * .04;
  #else
    float roll = smoothstep(-glassWidth, glassWidth, d);
    split += n * roll * .008;
    return uv - n * roll * glassWidth * 2.32;
  #endif
}

void filmFinish(vec2 uv, vec3 media, float strength, inout vec3 color, inout float opacity) {
  float d = filmDistance(uv);
  float aa = max(fwidth(vPreviewWin.y) * .75, .0005);
  if (d < min(-glassWidth, -aa * 1.28)) return;
  vec2 n = filmNormal(uv);
  vec2 p = (uv - .5) * filmSize;
  float phase = uPreviewTime * .91 + uCvLight.x * 1.15 - uCvLight.y * .57;
  float amplitude = 1.0 - smoothstep(.14, .75, uPreviewGlitch);
  #ifdef CV_ECHO
    float daylight = smoothstep(.2, .8, uPreviewBg.r);
    float scan = .5 + .5 * cos(p.y * 377.0 + phase * 3.0);
    float flicker = previewHash(vec2(floor(uv.y * 43.0), floor(uPreviewTime * 8.0)));
    float tear = strength * .021 + step(.91, flicker) * .009 * uCvLight.z;
    vec2 bias = vec2(.006 * sin(phase), .003 * cos(phase + .3)) - uPreviewSplit * .62;
    vec2 offset = uv - bias;
    offset.x -= sign(p.x) * tear;
    float twin = filmDistance(offset) - .012;
    float ghost = filmDistance(uv - (uv - offset) * 1.56) - .024;
    float line = 1.0 - smoothstep(0.0, aa * 1.66, abs(d));
    float one = 1.0 - smoothstep(0.0, aa * 1.74, abs(twin));
    float two = 1.0 - smoothstep(0.0, aa * 1.48, abs(ghost));
    float roll = .5 + .5 * sin(p.x * 6.7 + p.y * 5.3 - phase);
    float band = .5 + .5 * cos(p.y * 10.1 - p.x * 5.6 + phase * 1.21);
    float field = 1.0 - smoothstep(.0, .042 + tear, d);
    float peak = max(line * .75, max(one * (.32 + .68 * roll), two * band * band * .85));
    float streak = field * scan * (.25 + .34 * band + .38 * strength);
    vec3 fringe = mix(vec3(.1,.77,1.0), vec3(1.0,.13,.06), smoothstep(-.7,.67,n.x + n.y));
    vec3 tint = mix(mix(uFilmTint, fringe, .48), vec3(.79), .105);
    vec3 ink = mix(mix(media, tint, .74), vec3(1.0 - daylight), .46 * line);
    ink += (.35 * one + two + .3 * strength) * tint;
    ink *= 1.0 - daylight * .6;
    float grain = strength * field * .8;
    float presence = max(peak, max(grain, streak * .76));
    presence *= 1.0 + daylight * .22;
    float edge = smoothstep(-aa * 1.28, 0.0, d) * amplitude;
    color = mix(color, ink, edge);
    opacity = max(opacity, edge * min(presence, 1.0));
  #else
    float direction = dot(n, normalize(vec2(-.64, .79) + .42 * uCvLight.xy));
    float reflection = .5 + .5 * sin(p.x * 5.7 + p.y * 4.1 + .68 * sin(phase));
    float highlight = .5 + .5 * cos(p.x * 8.6 - p.y * 10.1 - phase);
    float glint = pow(highlight, 10.0) * (.54 + .46 * reflection);
    float key = (.5 + .5 * direction) * (.15 + .85 * reflection);
    float field = 1.0 - smoothstep(glassWidth - aa, glassWidth + aa, d);
    float wall = smoothstep(-glassWidth * .95, .0, d);
    float bevel = smoothstep(-glassWidth * 1.5, 0.0, d) * (1.0 - smoothstep(.0, glassWidth, d));
    float seam = 1.0 - smoothstep(.0, aa * 1.48, abs(d + .002));
    float tip = 1.0 - smoothstep(.0, aa * 1.68, abs(d - glassWidth + aa * .92));
    float tint = .5 + .5 * sin(phase * .64 + 9.0 * p.y - 5.1 * p.x + 2.4 * n.x);
    vec3 ice = mix(vec3(.34,.87,1.0), vec3(1.0,.45,.29), tint);
    vec3 shine = mix(ice, vec3(1.0), .54);
    vec3 body = media * (.14 + key * .42) + shine * (.012 + key * .09 + glint * .16);
    body += ice * (.035 + .44 * key + glint * .4) * bevel;
    body += shine * (seam * (.13 + key * .43) + tip * (.08 + key * .68 + glint));
    body += ice * (.095 * strength + pow(reflection, 9.0) * .08);
    color = mix(color, body, wall * amplitude);
    opacity = max(opacity, field * wall * amplitude);
  #endif
}
`;
