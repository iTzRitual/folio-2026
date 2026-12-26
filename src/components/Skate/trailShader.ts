export const trailShader = `
float signalNoise(vec2 cell) {
  vec3 h = fract(cell.xyx * vec3(.1031, .11369, .13787));
  h += dot(h, h.yzx + 19.19);
  return fract((h.x + h.y) * h.z);
}

vec3 trailRead(sampler2D image, vec2 uv) {
  vec4 mask = texture2D(image, uv);
  float glow = sqrt(mask.g) * mask.a;
  return vec3(mask.r * mask.a, smoothstep(.34, .94, glow), glow);
}

vec4 phosphorTrail(sampler2D image, vec2 uv, vec2 pixel, vec2 p, float field, float energy) {
  float motion = step(.5, field);
  float speed = texture2D(image, uv).b;
  float drive = (.045 + .955 * speed) * mix(.2, 1., energy) * motion;
  float row = floor(p.y / 2.);
  float grain = signalNoise(vec2(row, field));
  float block = signalNoise(vec2(floor(p.y / 6.), floor(field / 2.)));
  float column = signalNoise(vec2(floor(p.x / 13.), floor(field / 3.) + 31.));
  float band = abs(fract(p.y / 114. + field / 38.) - .5);
  float sweep = 1. - smoothstep(.008, .082, band);
  float tear = max(sweep, smoothstep(.82, .97, block)) * drive;
  float drop = smoothstep(.73, .97, column) * drive;
  float shift = (grain - .5) * (.58 * drive + 2.6 * tear) + (block - .5) * 5.2 * tear;
  vec2 center = uv + pixel * vec2(shift, drop * (grain - .15) * 2.8);
  vec2 split = pixel * vec2(.65 + 2.7 * drive + tear * 5., .42 + 1.5 * drive + 3.7 * drop + tear);
  vec3 ink = trailRead(image, center);
  vec3 left = trailRead(image, center + split);
  vec3 right = trailRead(image, center - split);
  ink.rg = mix(ink.rg, .25 * (left.rg + 2. * ink.rg + right.rg), .68 * drive);
  float smear = trailRead(image, center + 1.55 * split).b * .62
              + trailRead(image, center + 2.15 * split).b * .38;
  float pulse = (1. - smoothstep(.12, .39, band)) * drive;
  float cyan = left.g * (.3 + .33 * drive) + smear * (.31 * drive + .37 * max(tear, drop));
  float pink = right.g * (.26 + .34 * drive + .32 * max(tear, drop));
  float halo = ink.b * .46 + (left.b + right.b) * (.08 + .32 * drive);
  vec3 color = vec3(.008, .29, .72) * halo;
  color += vec3(.0, .89, 1.0) * cyan + vec3(1., .015, .36) * pink;
  color += vec3(.03, .59, .87) * ink.g + vec3(.89, 1., 1.) * ink.r;
  color *= 1. + .28 * pulse + .12 * (grain - .5) * drive;
  float alpha = min(1., ink.g + max(cyan, pink) + halo * .65);
  return vec4(min(vec3(1.), color / max(.05, alpha)), alpha);
}
`;
