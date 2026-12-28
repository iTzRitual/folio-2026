import { LOOP_VARIANTS } from "@/lib/scrollLoop";
import { CONFIG } from "@/config/constants";

const driftShader = `
uniform sampler2D uRoom;
uniform vec4 uDriftFront;
uniform float uProgress;

float hashCell(vec2 p) {
  vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}

float field(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(hashCell(i), hashCell(i + vec2(1, 0)), f.x),
             mix(hashCell(i + vec2(0, 1)), hashCell(i + 1.0), f.x), f.y);
}

vec3 splitLight(sampler2D source, vec2 uv, vec2 offset) {
  return vec3(texture2D(source, uv + offset).r, texture2D(source, uv).g, texture2D(source, uv - offset).b);
}

float trackShift(float row, float tick) {
  vec2 id = vec2(row, floor(tick));
  float a = hashCell(id) * 2.0 - 1.0;
  float b = hashCell(id + vec2(0.0, 1.0)) * 2.0 - 1.0;
  float offset = mix(a, b, smoothstep(0.68, 1.0, fract(tick)));
  return offset * smoothstep(0.45, 0.9, abs(offset));
}

vec3 drift(vec2 uv, float t, vec2 ratio) {
  if (t >= 1.0) return texture2D(inputBuffer, uv).rgb;
  float wave = smoothstep(0.0, 1.0, t);
  float swell = 4.0 * wave * (1.0 - wave);
  vec2 q = uv * ratio;
  vec2 point = vec2(q.x, 1.0 - q.y);
  bool circular = ${process.env.NODE_ENV === "development" ? "uDriftFront.w > 0.5" : "false"};
  vec2 axis = uDriftFront.xy;
  vec2 radius = point - axis;
  float distanceToFront = uDriftFront.z - (circular ? length(radius) : dot(point, axis));
  vec2 normal = (circular ? radius / max(length(radius), 0.0001) : axis) * vec2(1.0, -1.0);
  vec2 flow = q + vec2(t * 0.12, 0.0) - normal * (t * 0.72);
  float fog = field(flow * 3.8) * 0.65 + field(flow * 11.0) * 0.25 + field(flow * 32.0) * 0.1;
  float crest = sin(dot(q, vec2(normal.y, -normal.x)) * 5.2 + t * 5.0);
  float edge = distanceToFront + swell * ((fog - 0.5) * 0.22 + 0.039 * crest);
  float band = swell * exp(-abs(edge) * 8.0);
  vec2 bend = vec2((fog - 0.5) * 0.13, (fog - 0.4) * 0.22) * band;
  float row = floor(uv.y * ${CONFIG.scrollLoop.DRIFT_ROWS.toFixed(1)});
  float tick = t * ${CONFIG.scrollLoop.DRIFT_TRACKS.toFixed(1)};
  float tear = trackShift(row, tick);
  float scanRow = floor(uv.y * ${(CONFIG.scrollLoop.DRIFT_ROWS * 4).toFixed(1)});
  float fine = trackShift(scanRow, tick + 9.0);
  float fault = band * band;
  float scaleX = 1.0 / max(1.0, ratio.x);
  float slip = (tear + fine * 0.18) * fault;
  vec2 shift = vec2(slip * scaleX * ${CONFIG.scrollLoop.DRIFT_TEAR}, 0.0);
  vec2 rgb = normal * (0.008 * band);
  rgb.x += (0.002 * band + ${CONFIG.scrollLoop.DRIFT_FRINGE} * (fault + abs(slip))) * scaleX;
  float soften = smoothstep(-0.12, 0.04, distanceToFront);
  vec2 outUv = uv + (bend + shift) * soften;
  vec2 origin = vec2(axis.x / ratio.x, 1.0 - axis.y);
  vec2 entry = circular ? 0.5 + (uv - origin) * 0.68 : uv + normal * vec2(0.49, 0.61);
  vec2 inUv = mix(entry, uv, wave) - bend - shift;
  vec3 room = splitLight(uRoom, outUv, rgb * soften);
  vec3 hero = splitLight(inputBuffer, inUv, -rgb);
  vec3 color = mix(room, hero, smoothstep(-0.17, 0.17, edge));
  float scan = sin(uv.y * min(resolution.y, 1080.0) * 1.57 + t * 24.0);
  float packet = hashCell(vec2(floor(uv.x * 6.0 + fine * 2.0), scanRow));
  float line = fault * smoothstep(0.45, 0.95, abs(fine)) * smoothstep(0.18, 0.87, packet);
  vec3 phosphor = mix(vec3(0.12, 0.79, 0.87), vec3(1.0, 0.085, 0.16), step(0.0, fine));
  color *= 1.0 + band * (0.11 * scan - 0.08) - 0.3 * line;
  return color + phosphor * (line * 0.14 + 0.011 * abs(slip));
}
`;

export const loopShader = process.env.NODE_ENV !== "development" ? `${driftShader}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 ratio = vec2(resolution.x / resolution.y, 1.0);
  outputColor = vec4(drift(uv, uProgress, ratio), 1.0);
}
` : `${driftShader}
uniform int uMode;

vec3 orbit(vec2 uv, float t, vec2 ratio) {
  float sweep = smoothstep(0.0, 1.0, t);
  float turn = sin(sweep * 3.14159265);
  float y = uv.y - 0.5;
  float seam = uv.x + 1.42 * sweep - 1.21 + (0.15 - y * y * 0.72) * turn;
  float arc = exp(-abs(seam) * 12.0) * turn;
  float curl = turn * 0.15 * sin((uv.x - 0.5) * 3.14159265);
  vec2 point = vec2(uv.x + curl, 0.5 + y * (1.0 - arc * 0.3));
  vec2 fringe = vec2(0.006 * arc + 0.0015 * turn, 0.0);
  vec3 room = splitLight(uRoom, point + vec2(sweep * 0.38, 0.0), fringe);
  vec3 hero = splitLight(inputBuffer, point - vec2((1.0 - sweep) * 0.62, 0.0), fringe);
  vec3 color = mix(room, hero, smoothstep(-0.035, 0.035, seam));
  float halo = exp(-abs(seam) * ratio.x * 135.0);
  float thread = exp(-abs(seam - 0.022) * resolution.x * 0.7);
  return color * (1.0 - arc * 0.47) + vec3(0.5, 0.72, 1.0) * (arc * 0.08 + turn * (halo * 0.55 + thread * 0.66));
}

vec3 raster(vec2 uv, float t, vec2 ratio) {
  vec2 pitch = vec2(1.0) / (ratio * 38.0);
  vec2 tile = floor(uv / pitch);
  vec2 center = (tile + 0.5) * pitch;
  float rnd = hashCell(tile);
  float dist = length((center - 0.5) * ratio) / length(ratio);
  float phase = (t - (0.06 + dist * 1.03 + rnd * 0.19)) / 0.23;
  float block = smoothstep(0.0, 0.34, phase) * (1.0 - smoothstep(0.65, 1.0, phase));
  float mask = smoothstep(0.4, 0.61, phase);
  vec2 coord = mix(uv, center, block);
  coord.y += block * (rnd - 0.5) * 0.18;
  vec3 color = mix(texture2D(uRoom, coord).rgb, texture2D(inputBuffer, coord).rgb, mask);
  vec2 f = abs(fract(uv / pitch) - 0.5);
  float line = 1.0 - smoothstep(0.43, 0.5, max(f.x, f.y));
  float crosshair = 1.0 - smoothstep(0.022, 0.065, min(f.x, f.y));
  vec3 tone = mix(vec3(0.08, 0.33, 0.5), vec3(0.75, 0.93, 1.0), rnd);
  color *= 1.0 - block * (1.0 - 0.6 * line);
  return color + block * tone * (0.16 * line * rnd + crosshair * step(0.77, rnd) + 0.54 * step(0.96, rnd));
}

vec3 lens(vec2 uv, float t, vec2 ratio) {
  vec2 d = (uv - 0.5) * ratio;
  float r = length(d);
  float width = length(ratio) * 0.5;
  float front = mix(-0.21, width + 0.24, smoothstep(0.0, 1.0, t));
  float x = r - front;
  float rim = 1.0 - smoothstep(0.0, 0.18, abs(x));
  float glass = sin(17.45 * x) * rim;
  vec2 normal = d / max(0.001, r) / ratio;
  vec2 bend = normal * (glass * 0.21 + 0.025 * rim);
  vec2 dispersion = normal * (rim * 0.012);
  vec3 room = splitLight(uRoom, uv + bend, dispersion);
  vec3 hero = splitLight(inputBuffer, 0.5 + (uv - 0.5) * (1.0 - 0.16 * (1.0 - t)) + bend, dispersion);
  vec3 color = mix(hero, room, smoothstep(-0.032, 0.032, x));
  float glint = pow(abs(dot(normal * ratio, vec2(-0.6, 0.8))), 6.0);
  vec3 fresnel = vec3(0.72, 0.85, 1.0) * (0.1 + glint);
  return color * (1.0 - 0.42 * rim) + fresnel * (0.26 * rim + 0.9 * exp(-abs(x + 0.024) * 350.0));
}

vec3 prism(vec2 uv, float t, vec2 ratio) {
  float count = clamp(floor(9.0 * ratio.x), 6.0, 22.0);
  float index = floor(uv.x * count);
  float local = fract(uv.x * count);
  float delay = abs((index + 0.5) / count - 0.5) * 0.88;
  float phase = smoothstep(delay, delay + 0.56, t);
  float angle = phase * 1.57079633;
  float a = cos(angle);
  float b = sin(angle);
  float hinge = a / max(0.0001, a + b);
  bool entering = local >= hinge;
  float x = entering ? (local - hinge) / max(0.0001, 1.0 - hinge) : local / max(0.0001, hinge);
  float depth = (entering ? 1.0 - x : x) * a * b;
  vec2 coord = vec2((index + x) / count, 0.5 + (uv.y - 0.5) * (1.0 - 0.32 * depth));
  vec3 color = entering ? texture2D(inputBuffer, coord).rgb : texture2D(uRoom, coord).rgb;
  float shine = exp(-abs(local - hinge) * 50.0);
  return color * (0.16 + 0.84 * (entering ? b : a)) + vec3(0.68, 0.8, 1.0) * a * b * (shine + 0.22 * depth);
}

vec3 signal(vec2 uv, float t, vec2 ratio) {
  vec2 p = uv * 2.0 - 1.0;
  bool powerOn = t >= 0.5;
  float clock = powerOn ? (1.0 - t) * 2.0 : t * 2.0;
  float squash = smoothstep(0.0, 0.7, clock);
  float pinch = smoothstep(0.61, 1.0, clock);
  float height = mix(1.0, 0.0025, squash);
  float width = mix(1.0, 0.012 / ratio.x, pinch);
  vec2 coord = p / vec2(width, height);
  coord.y *= 1.0 + squash * p.x * p.x * 0.7;
  vec2 edge = 1.0 - smoothstep(vec2(1.0 - squash * 0.12), vec2(1.001), abs(coord));
  vec2 shift = vec2(0.009 * squash, 0.0);
  vec3 color = powerOn ? splitLight(inputBuffer, coord * 0.5 + 0.5, shift)
                       : splitLight(uRoom, coord * 0.5 + 0.5, shift);
  color *= 1.0 - squash * (0.15 + 0.15 * sin(uv.y * resolution.y * 2.6));
  vec2 beam = vec2(max(abs(p.x) - width, 0.0) * ratio.x, p.y);
  float r = length(beam);
  float line = exp(-r * 380.0) + 0.19 * exp(-r * 39.0);
  float glow = smoothstep(0.32, 0.72, clock);
  float spot = exp(-length(p * ratio) * 19.0) * pinch;
  vec3 phosphor = mix(vec3(0.48, 0.74, 1.0), vec3(0.95, 1.0, 1.0), exp(-r * 190.0));
  return color * edge.x * edge.y * (1.0 - glow) + phosphor * (glow * line + spot);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float t = uMode < 0 || uMode == ${LOOP_VARIANTS.indexOf("return")} ? uProgress :
    max(0.0, (uProgress - ${CONFIG.scrollLoop.LETTER_EXIT.toFixed(3)}) / ${(1 - CONFIG.scrollLoop.LETTER_EXIT).toFixed(3)});
  vec2 ratio = vec2(resolution.x / resolution.y, 1.0);
  vec3 color;
  if (uMode == ${LOOP_VARIANTS.indexOf("drift")}) color = drift(uv, uProgress, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("orbit")}) color = orbit(uv, t, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("raster")}) color = raster(uv, t, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("lens")}) color = lens(uv, t, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("prism")}) color = prism(uv, t, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("signal")}) color = signal(uv, t, ratio);
  else if (uMode == ${LOOP_VARIANTS.indexOf("return")}) color = mix(texture2D(uRoom, uv).rgb, inputColor.rgb, smoothstep(${CONFIG.scrollLoop.RETURN_MATCH.toFixed(3)}, 0.99, t));
  else color = mix(texture2D(uRoom, uv).rgb, inputColor.rgb, t);
  outputColor = vec4(color, 1.0);
}
`;
