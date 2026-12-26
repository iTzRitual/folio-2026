export const cameraSignalShader = `
uniform vec3 cameraSignal;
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
