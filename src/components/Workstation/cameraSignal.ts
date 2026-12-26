export const cameraSignalShader = `
uniform vec3 cameraSignal;
uniform sampler2D cameraHud;
uniform float cameraMeter;
uniform float cameraStamp;
vec3 cameraOverlay(vec3 color, vec2 uv) {
  float edge = min(uv.y, 1. - uv.y);
  if (edge < .2) {
    vec2 sampleUv = vec2(uv.x, 2.5 * edge);
    if (uv.y > .5) sampleUv.y = 1. - sampleUv.y;
    else if (cameraStamp > 0.) {
      vec2 center = vec2(.5, .25);
      sampleUv = center + (sampleUv - center) * (1. + .15 * cameraStamp);
      sampleUv.y = min(sampleUv.y, .5);
    }
    vec4 hud = texture2D(cameraHud, sampleUv);
    color = mix(color, hud.rgb, hud.a);
  }
  if (cameraMeter > 0. && abs(uv.x - .5) < .16 && abs(uv.y - .031) < .006)
    color = uv.x < .34 + cameraMeter * .32 ? vec3(.72, 1., .07) : vec3(.014);
  return color;
}
float fpvNoise(vec2 cell) {
  vec3 h = fract(cell.xyx * vec3(.1031, .11369, .13787));
  h += dot(h, h.yzx + 19.19);
  return fract((h.x + h.y) * h.z);
}
vec2 fpvReception(inout vec2 uv, inout vec2 fringe) {
  float field = cameraSignal.x;
  float edge = smoothstep(.16, .6, length((uv - vec2(.5, .415)) * vec2(1.4, 1.)));
  float strength = mix(.18, .65, edge);
  float loss = cameraSignal.y;
  float hit = cameraSignal.z;
  float row = floor(uv.y * 150.);
  float line = fpvNoise(vec2(row, field));
  float block = fpvNoise(vec2(floor(row / 7.), floor(field / 2.)));
  float wave = abs(fract(uv.y + field / 72. + .17) - .5);
  float band = 1. - smoothstep(.007, .04 + .055 * loss, wave);
  float tear = max(band * (.15 + loss), hit * smoothstep(.55, .94, block));
  float slip = (line - .5) * (.7 + 2. * loss + 6. * tear) + (block - .5) * tear * 25.;
  float snow = fpvNoise(vec2(floor(uv.x * 240.), row) + field * vec2(3.1, 7.7));
  float streak = fpvNoise(vec2(floor(uv.x * (12. + block * 21.) + line * 5.), row + field));
  float dropout = step(.995 - .011 * loss - .17 * tear, line) * smoothstep(.62, .83, streak);
  uv.x += texel.x * slip * strength;
  fringe.x += texel.x * (.6 + loss + 1.7 * tear) * strength;
  float grain = (snow - .5) * (.012 + .027 * loss + .075 * tear);
  float gain = (line - .5) * .13 * loss - .2 * tear - .36 * dropout;
  return vec2(1. + gain * strength, (grain + dropout * (.04 + .2 * snow)) * strength);
}
`;
