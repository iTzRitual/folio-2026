import { IMPRINT } from "@/config/studyImprint";

const { transfer, firstName, unfold, expand, corner, spread, overscan, type } = IMPRINT;

const imprint = `
uniform sampler2D uRoom;
uniform sampler2D uLetterpress;
uniform vec4 uDriftFront;
uniform vec4 uTitle;
uniform vec4 uPlate;
uniform float uProgress;

float fibre(float x) {
  vec3 p = fract(vec3(floor(x)) * vec3(.1031, .11369, .13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z) - .5;
}

float tooth(float x) {
  return mix(fibre(x), fibre(x + 1.), smoothstep(0., 1., fract(x)));
}

vec2 screenUv(vec2 p) {
  return vec2(p.x / uTitle.w, 1. - p.y);
}

float glyph(vec2 p, float start, float end) {
  vec2 texel = vec2((p.x + start + ${type.inset}) / ${type.width}, 1. - p.y / ${type.height});
  float ink = texture2D(uLetterpress, texel, -.35).a;
  if (p.y < .018 || p.y > 1.16 || p.x < -.095 || p.x > end) return 0.;
  return ink;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float t = uProgress;
  if (t >= .945) {
    outputColor = inputColor;
    return;
  }
  vec3 room = texture2D(uRoom, uv).rgb;
  if (t <= ${transfer[0]} || uPlate.z < .001) {
    outputColor = vec4(room, 1.);
    return;
  }
  float aspect = uTitle.w;
  vec2 p = vec2(uv.x * aspect, 1. - uv.y);
  float aa = 1. / resolution.y;
  float px = length(uDriftFront.zw);
  float grow = smoothstep(${unfold.join(", ")}, t);
  float open = smoothstep(${expand.join(", ")}, t);
  float gather = smoothstep(.485, .745, t);
  float settle = smoothstep(.528, .857, t);
  float pickup = smoothstep(${transfer.join(", ")}, t);
  float swell = 4. * grow * (1. - grow);
  float roll = atan(uDriftFront.w, uDriftFront.z) * (1. - grow);
  vec2 sheet = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * (p - uPlate.xy);
  vec2 range = sheet / uPlate.zw;
  float bow = swell * (.011 * sin(5.3 * range.x - 3. * t) + .013 * range.x * range.x);
  sheet.y -= bow;
  float lift = smoothstep(.11, .26, t) * (1. - open);
  float rough = lift * (.003 * tooth(74. * sheet.x) + .0018 * fibre(520. * sheet.x));
  vec2 edge = min(sheet, uPlate.zw - sheet);
  float distanceToEdge = min(edge.x, edge.y + rough);
  float cover = smoothstep(-aa, aa, distanceToEdge);
  float shade = lift * exp(-abs(distanceToEdge) * 55.);
  room *= 1. - shade * .56;

  vec3 base = texture2D(inputBuffer, vec2(.003, .003)).rgb;
  bool dark = base.g < .4;
  float run = sheet.x - .32 * sheet.y;
  float fold = mix(-.56, aspect + .35, smoothstep(.18, .62, t));
  float split = run - fold + .012 * tooth(sheet.y * 8.) + .003 * tooth(sheet.y * 70.);
  float row = fibre(sheet.y * 166.);
  float pulse = exp(-abs(split) * 23.);
  float line = pulse * smoothstep(.31, .49, abs(row));
  float slip = line * row * .032;
  split += slip;
  float reverse = 1. - smoothstep(-aa, aa, split);
  float grain = fibre(dot(floor(p * resolution.y), vec2(1., 1777.)));
  vec3 stock = vec3(.973 + grain * .049) * vec3(1., .996, .982);
  vec3 paper = mix(stock, base, reverse);
  vec3 pigment = mix(vec3(.019), dark ? vec3(1.) : vec3(.007), reverse);

  float advance = 3.15;
  float large = min(aspect * .184, .329);
  float em = mix(mix(px * 32., large, grow), uTitle.z, gather);
  vec2 origin = mix(vec2(6., 2.) * px, vec2((aspect * ${spread.width} - large * 4.72) * .5, (${spread.height} - large * 1.96) * .5), grow);
  origin += vec2(${overscan.width / 2} * aspect, ${overscan.height / 2}) * open;
  vec2 target = uTitle.xy - uPlate.xy;
  vec2 first = vec2(mix(origin.x, target.x, gather), mix(origin.y, target.y, settle));
  vec2 last = vec2(mix(origin.x, target.x + advance * uTitle.z, gather),
    mix(origin.y + mix(29. * px, large * .87, grow), target.y, smoothstep(.484, .796, t)));
  float press = exp(-abs(split) * 14.);
  vec2 warped = sheet + vec2(slip + .016 * press, -.005 * press);
  vec2 a = (warped - first) / em;
  vec2 b = (warped - last) / em;
  float pass = 1. - smoothstep(${corner.width}. * pickup - ${corner.fade}., ${corner.width}. * pickup, sheet.x / px);
  float stamp = mix(pass, 1., smoothstep(${transfer[1]}, ${unfold[0]}, t));
  float name = glyph(a, 0., 2.953) * smoothstep(${firstName.join(", ")}, t);
  float surname = glyph(b, advance, 4.91) * stamp;
  float ink = max(name, surname);
  vec3 printColor = mix(paper, pigment, ink);
  float crease = exp(-abs(split) * 150.);
  printColor *= 1. - .32 * press - .27 * crease;
  printColor += (.08 * pulse + .19 * crease) * (1. - reverse);
  printColor += mix(vec3(.025,.39,.45), vec3(.95,.053,.025), step(0., row)) * line * .39;
  printColor += lift * .024 * exp(-abs(distanceToEdge) * 220.);
  vec3 field = mix(room, printColor, cover * smoothstep(${transfer[0]}, .026, t));

  if (t <= .594) {
    outputColor = vec4(field, 1.);
    return;
  }
  float head = smoothstep(.594, .718, t);
  float face = smoothstep(.685, .843, t);
  float registerInk = smoothstep(.851, .917, t);
  float bend = 1. - mix(head, face, smoothstep(.20, .365, p.y));
  vec2 center = vec2(.5 * aspect, .49);
  vec2 page = p + (p - center) * (.095 * bend);
  page.y += .022 * bend;
  float depth = mix(head, face, smoothstep(.224, .252, page.y));
  float fringe = .004 * bend * depth;
  vec3 hero = texture2D(inputBuffer, screenUv(page)).rgb;
  hero.r = texture2D(inputBuffer, screenUv(page + vec2(fringe, 0.))).r;
  hero.b = texture2D(inputBuffer, screenUv(page - vec2(fringe, 0.))).b;
  float foot = smoothstep(uTitle.y - .006, uTitle.y + .008, page.y);
  float exposed = depth * mix(1., registerInk, foot);
  vec3 color = mix(field, hero, exposed * (1. - ink * (1. - registerInk)));
  outputColor = vec4(color, 1.);
}
`;

export default imprint;
