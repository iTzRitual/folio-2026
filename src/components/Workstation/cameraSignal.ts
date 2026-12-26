import { SKATE_GESTURE } from "@/config/skateGesture";
import { trailShader } from "../Skate/trailShader";

const { tile, x, y, radius } = SKATE_GESTURE.trail.replay;

export const cameraSignalShader = `
uniform vec3 cameraSignal;
uniform sampler2D cameraHud;
uniform sampler2D cameraTrace;
uniform vec2 cameraInk;
uniform float cameraMeter;
uniform float cameraStamp;
${trailShader}
vec3 cameraOverlay(vec3 color, vec2 uv) {
  float edge = min(uv.y, 1. - uv.y);
  if (edge < .2) {
    vec2 sampleUv = vec2(uv.x, 2.5 * edge);
    if (uv.y > .5) sampleUv.y = 1. - sampleUv.y;
    else if (cameraStamp > 0.) {
      vec2 center = vec2(.5, .25);
      sampleUv = center + (sampleUv - center) * (1. - vec2(.03, .09) * cameraStamp);
      sampleUv.y = min(sampleUv.y, .5);
    }
    vec4 hud = texture2D(cameraHud, sampleUv);
    color = mix(color, hud.rgb, hud.a);
  }
  if (cameraInk.x > 0.) {
    vec2 p = uv * vec2(960., 720.) - vec2(${x}., ${y}.);
    if (dot(p, p) < ${(radius + 5) ** 2}.) {
      vec2 pixel = 1. / vec2(${tile * 2}., ${tile}.);
      vec2 path = (p + ${tile / 2}.) * pixel;
      vec4 dial = texture2D(cameraTrace, path + vec2(.5, 0.));
      vec4 trail = phosphorTrail(cameraTrace, path, pixel, p, cameraSignal.x, cameraInk.y);
      float mask = (1. - smoothstep(42., 48., length(p))) * (1. - smoothstep(.08, .7, dial.r));
      dial.rgb = mix(dial.rgb, trail.rgb, trail.a * mask);
      color = mix(color, dial.rgb, dial.a * cameraInk.x);
    }
  }
  vec2 bar = (vec2(uv.x, 1. - uv.y) * vec2(960., 720.) - vec2(93., 66.)) / vec2(207., 16.);
  if (bar.x > 0. && bar.x < 1. && bar.y > 0. && bar.y < 1.) {
    float fill = step(bar.x, cameraMeter);
    float rib = smoothstep(.08, .19, fract(bar.x * 14. + bar.y * .21));
    vec3 cyan = mix(vec3(.01, .09, .16), vec3(.03, .38, .68), rib);
    vec3 heat = mix(vec3(.93, .018, .035), vec3(1., .74, .04), bar.x * bar.x);
    color = mix(cyan, heat * (.58 + .42 * rib), fill) * (1.1 - .35 * bar.y);
  }
  return color;
}
vec2 fpvReception(inout vec2 uv, inout vec2 fringe) {
  float field = cameraSignal.x;
  float edge = smoothstep(.16, .6, length((uv - vec2(.5, .415)) * vec2(1.4, 1.)));
  float strength = mix(.18, .65, edge);
  float loss = cameraSignal.y;
  float hit = cameraSignal.z;
  float row = floor(uv.y * 150.);
  float line = signalNoise(vec2(row, field));
  float block = signalNoise(vec2(floor(row / 7.), floor(field / 2.)));
  float wave = abs(fract(uv.y + field / 72. + .17) - .5);
  float band = 1. - smoothstep(.007, .04 + .055 * loss, wave);
  float tear = max(band * (.15 + loss), hit * smoothstep(.55, .94, block));
  float slip = (line - .5) * (.7 + 2. * loss + 6. * tear) + (block - .5) * tear * 25.;
  float snow = signalNoise(vec2(floor(uv.x * 240.), row) + field * vec2(3.1, 7.7));
  float streak = signalNoise(vec2(floor(uv.x * (12. + block * 21.) + line * 5.), row + field));
  float dropout = step(.995 - .011 * loss - .17 * tear, line) * smoothstep(.62, .83, streak);
  uv.x += texel.x * slip * strength;
  fringe.x += texel.x * (.6 + loss + 1.7 * tear) * strength;
  float grain = (snow - .5) * (.012 + .027 * loss + .075 * tear);
  float gain = (line - .5) * .13 * loss - .2 * tear - .36 * dropout;
  return vec2(1. + gain * strength, (grain + dropout * (.04 + .2 * snow)) * strength);
}
`;
