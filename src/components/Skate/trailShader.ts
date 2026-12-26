export const trailShader = `
float signalNoise(vec2 cell) {
  vec3 h = fract(cell.xyx * vec3(.1031, .11369, .13787));
  h += dot(h, h.yzx + 19.19);
  return fract((h.x + h.y) * h.z);
}

vec3 trailRead(sampler2D image, vec2 uv) {
  vec4 mask = texture2D(image, uv);
  return vec3(mask.rg, 1.) * mask.a;
}

vec4 phosphorTrail(sampler2D image, vec2 uv, vec2 pixel, vec2 p, float field, float energy) {
  float motion = step(.5, field);
  float drive = mix(.29, 1., energy) * motion;
  float row = floor(p.y / 2.);
  float grain = signalNoise(vec2(row, field));
  float block = signalNoise(vec2(floor(p.y / 6.), floor(field / 2.)));
  float column = signalNoise(vec2(floor(p.x / 13.), floor(field / 3.) + 31.));
  float band = abs(fract(p.y / 114. + field / 38.) - .5);
  float sweep = 1. - smoothstep(.008, .082, band);
  float tear = max(sweep, smoothstep(.82, .97, block)) * drive;
  float drop = smoothstep(.73, .97, column) * drive;
  float shift = (grain - .5) * (.45 * drive + 2.4 * tear) + (block - .5) * 4.8 * tear;
  vec2 center = uv + pixel * vec2(shift, drop * (grain - .15) * 2.8);
  vec2 split = pixel * vec2(2.6 + tear * 6., 1.5 + 3.9 * drop + 1.4 * tear);
  vec3 ink = trailRead(image, center);
  vec3 left = trailRead(image, center + split);
  vec3 right = trailRead(image, center - split);
  float smear = trailRead(image, center + 1.65 * split).g * .6
              + trailRead(image, center + 2.2 * split).g * .4;
  float pulse = (1. - smoothstep(.12, .39, band)) * motion;
  float cyan = left.g * .62 + smear * (.12 + .38 * max(tear, drop));
  float pink = right.g * (.58 + .33 * max(tear, drop));
  float halo = ink.b * .54 + (left.b + right.b) * .23;
  vec3 color = vec3(.008, .29, .72) * halo;
  color += vec3(.0, .89, 1.0) * cyan + vec3(1., .015, .36) * pink;
  color += vec3(.03, .59, .87) * ink.g + vec3(.89, 1., 1.) * ink.r;
  color *= 1. + .28 * pulse + .12 * (grain - .5) * drive;
  float alpha = min(1., ink.g + max(cyan, pink) + halo * .65);
  return vec4(min(vec3(1.), color / max(.05, alpha)), alpha);
}
`;
