import type { Transition } from "./passage";
import { optics } from "./shaders";

const fragment = optics + `
vec3 spectrum(float d, float width, float spread) {
  vec3 edges = (d + vec3(-spread, 0., spread)) / width;
  return exp2(-edges * edges);
}

vec3 page(vec2 p, vec2 shift) {
  return vec3(texture2D(inputBuffer, p + shift).r, texture2D(inputBuffer, p).g, texture2D(inputBuffer, p - shift).b);
}

vec3 splitGlass() {
  float t = uOpening;
  float press = smoothstep(0., 1., uHold);
  float sweep = smoothstep(.015, 1., t);
  float travel = sin(3.141593 * sweep);
  float h = uLens.z;
  vec2 metric = uSize / uSize.y;
  vec2 q = (vUv - mix(uLens.xy, vec2(.5), sweep)) * metric;
  float height = q.y / h;
  float slope = .35 + .14 * travel;
  float wave = .044 * sin(4.3 * q.y + 2.8 * sweep) - .2 * q.y * q.y;
  float seam = q.x - slope * q.y + wave * travel;
  float side = sign(seam);
  float p = height + .62 - 1.34 * uHold;
  float engraving = smoothstep(-.91, -.55, height) * (1. - smoothstep(-.09,.22,p));
  float reach = mix(engraving, 1., smoothstep(0., .175, t));
  float catchLight = band(p, .16) * (1. - smoothstep(.01,.15,t));
  float slit = press * h * (.013 + .031 * catchLight) * (1. - sweep);
  float lengthwise = smoothstep(.02,.87,abs(q.y)) * travel;
  float gap = (metric.x * .531 + .26) * sweep - .079 * lengthwise;
  float d = abs(seam) - max(.0, gap + slit) * reach;
  float etched = reach * press;
  float width = .004 + .035 * press + .225 * travel;
  float plane = d / width;
  float outside = max(0.,plane);
  float bend = exp2(-outside * 1.95);
  float glass = etched * band(plane - .19, .67);
  float flex = press * band(height, .8) * (1. - sweep);
  float pull = flex * h * .039 * band(seam, h * 1.9);
  float slide = max(.0,gap) * (.47 + .37 * bend);
  float bow = (.132 * travel + pull) * bend;
  float mirror = clamp(.36 - outside, 0., .36);
  vec2 shift = vec2(side, -.155 * side);
  vec2 delta = shift * (slide + pull + width * (1.66 * mirror - .24 * bend) * etched);
  delta.y += q.y * (.44 * bend * travel + .13 * flex * band(seam, h));
  delta.y += bow * (.68 * side + q.y * .58) + travel * .043 * sin(plane * 4.2 + 1.54) * bend;
  vec2 ink = vUv - delta / metric;
  vec2 split = shift * ((.0015 * etched + .012 * travel) * bend + .0031 * catchLight * glass) / metric;
  vec3 face = page(ink, split);
  face *= 1. - .29 * glass - .39 * travel;
  float slopeLight = .08 * sin(q.y * 5.2 + sweep * 4.);
  float facet = plane - .22 + slopeLight;
  float ridge = band(facet, .12);
  float bevel = smoothstep(-.17,-.145,facet) * (1. - smoothstep(.086,.113,facet));
  vec2 chrome = ink + shift * (width * (.67 - 1.49 * plane)) / metric;
  chrome.y += side * travel * (facet * .58 - .065);
  vec3 foil = page(chrome, split * .77);
  face = mix(face, foil * vec3(.55,.69,.96), .69 * bevel * glass * travel);
  face += (foil * .28 + .016) * ridge * glass;
  float swell = band(plane + .04, .45);
  vec2 portal = mix(displayCenter() + q / metric * (.58 + .42 * sweep), vUv, sweep);
  vec2 warp = shift * swell * width * (.34 + .6 * band(plane + .15,.15)) / metric;
  vec3 desk = photograph(portal + warp, warp * .086);
  vec3 reflection = mix(vec3(.20,.47,1.),vec3(1.,.68,.37),smoothstep(-.07,.15,side * q.y + .063 * side));
  float fire = .35 + .38 * band(q.y + .21 * side - sweep * .47,.19) + catchLight * .94;
  float front = 1. - smoothstep(-.004, .002, d);
  vec3 color = mix(face, desk, front * etched);
  color += (.21 * reflection + .41 * desk) * glass * (.41 * ridge + .16 * swell);
  vec3 edge = spectrum(d, .0011 + travel * .0019, .0009 + .0013 * travel);
  vec3 ray = spectrum(facet + .11,.032,.031);
  float hair = band(facet - .095,.008);
  color += etched * fire * (edge * .76 + ray * .16 + reflection * (swell * .108 + hair * .14));
  color += vec3(.45,.7,1.) * catchLight * press * band(seam, h * .33) * .15;
  return color;
}

void main() {
  vec3 color;
  if (uOpening >= 1.) {
    color = mix(texture2D(inputBuffer, vUv).rgb, texture2D(uRoom, cameraUV(vUv)).rgb, uOpacity);
  } else {
    color = splitGlass();
  }
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
`;

export const prism = { style: "prism", fragment } satisfies Transition;
