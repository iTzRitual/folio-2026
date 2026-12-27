import { CONFIG } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { projectGlitchShader } from "@/lib/projectGlitch";

const aspect = CONFIG.projectPreview.ASPECT;

export const opticVertex = `
varying vec2 vPoint;

void main() {
  vPoint = (uv - .5) * vec2(${aspect + 2 * OPTIC.PAD}, ${1 + 2 * OPTIC.PAD});
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const exposureOnly = `
vec3 develop(vec2 p, vec2 split, vec2 pixel, out float ridge) {
  return exposure(p, split, pixel, ridge);
}
`;

export function opticGlass(develop = exposureOnly) {
  return `
varying vec2 vPoint;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform sampler2D uPrintA;
uniform sampler2D uPrintB;
uniform vec2 uVideos;
uniform float uChange;
uniform float uDirection;
uniform float uOpen;
uniform float uClearance;
uniform float uTime;
uniform float uMotion;
uniform vec2 uAim;
uniform float uTravel;
uniform vec3 uBg;

const vec2 span = vec2(${aspect}, 1.);
const float shoulder = ${OPTIC.SHOULDER};
const float radius = ${OPTIC.RADIUS};
const float crown = ${OPTIC.CROWN};
const float eta = 1. / ${OPTIC.IOR};

${projectGlitchShader}

float sq(float x) { return x * x; }

float lobe(float x, float width) {
  return exp2(-sq(x / width));
}

float tracking(vec2 p, float pulse) {
  float tick = floor(uTime * ${CONFIG.projectPreview.GLITCH_HZ.toFixed(1)});
  float row = floor(p.y * ${CONFIG.cvProjects.EDGE.BANDS.toFixed(1)});
  float h = previewHash(vec2(row, tick));
  float scan = fract(uTime * .24) - .5;
  float lock = lobe(p.y - scan, .019);
  float gate = max(smoothstep(.945 - pulse * .064, .98, h), lock);
  return uMotion * gate * (previewHash(vec2(row * 2.1, tick)) * 2. - 1.);
}

vec3 frame(sampler2D source, sampler2D poster, float video, vec2 st, vec2 split, vec2 pixel) {
  st = mix(clamp(st, 0., 1.), 1. - abs(1. - abs(st)), 4. * uChange * (1. - uChange));
  vec3 rgb;
  if (video > 0.) {
    vec2 a = pixel * vec2(.375, .125);
    vec2 b = pixel * vec2(-.125, .375);
    rgb = .25 * (texture2D(source, st + a).rgb + texture2D(source, st - a).rgb
               + texture2D(source, st + b).rgb + texture2D(source, st - b).rgb);
  } else {
    rgb = texture2D(source, st).rgb;
  }
  float dispersion = smoothstep(.0005, .0032, length(split));
  if (dispersion > 0.) {
    rgb.r = mix(rgb.r, texture2D(source, st + split).r, dispersion);
    rgb.b = mix(rgb.b, texture2D(source, st - split).b, dispersion);
  }
  if (video == 0.) return sRGBTransferOETF(vec4(rgb, 1.)).rgb;
  if (video == 1.) return rgb;
  return mix(sRGBTransferOETF(texture2D(poster, st)).rgb, rgb, smoothstep(0., 1., video));
}

vec3 exposure(vec2 p, vec2 split, vec2 pixel, out float ridge) {
  vec2 st = p / span + .5;
  ridge = 0.;
  if (uChange == 0.) return frame(uFrom, uPrintA, uVideos.x, st, split, pixel);
  float phase = mix(uChange, smoothstep(0., 1., uChange), .24);
  float arc = p.y * uDirection + .25 * sq(p.x + .21) - .074 * p.x;
  float d = arc - mix(-.68, .87, phase);
  float front = 1. - smoothstep(-.092, .092, d);
  ridge = lobe(d, .088);
  vec2 normal = vec2(.5 * p.x + .031, uDirection);
  vec2 offset = normal * (ridge * .041 + lobe(d, .21) * .022);
  vec2 prism = split + normal * ridge * .006;
  vec3 a = vec3(0.);
  vec3 b = vec3(0.);
  if (front < 1.) a = frame(uFrom, uPrintA, uVideos.x, st - offset - normal * .026 * phase, prism, pixel);
  if (front > 0.) b = frame(uTo, uPrintB, uVideos.y, st + offset + normal * .026 * (1. - phase), prism, pixel);
  vec3 focus = vec3(lobe(d + .009, .016), lobe(d, .014), lobe(d - .009, .016));
  return mix(a, b, front) + .19 * focus + .035 * ridge;
}

vec3 studio(vec2 p, vec2 edge, vec3 ray, float wall, float depth, vec2 aim, float daylight) {
  if (wall == 0.) return vec3(0.);
  depth /= shoulder;
  float u = p.x + .36 * ray.x + aim.x * .29;
  float v = p.y + .32 * ray.y + aim.y * .19;
  float axis = u - .48 * v;
  float sky = smoothstep(.18, .95, v);
  float key = lobe(axis + .22, .39) + .83 * lobe(axis - .83, .14);
  float light = .12 + .45 * sky + .57 * key;
  float streak = 1. - smoothstep(.078, .104, abs(ray.y - .77 + .12 * u + .09 * aim.y));
  float window = smoothstep(-.94, -.88, u) * (1. - smoothstep(.07, .16, u));
  float side = lobe(abs(ray.x) - .87, .094) * lobe(v + .24, .33);
  float rim = lobe(depth - .105, .094);
  float back = lobe(depth - .34 + .14 * dot(edge, aim), .12);
  float cut = lobe(depth - .61 + .16 * ray.x + .074 * aim.y, .068);
  float spot = lobe(u + v * .74 + .28, .109);
  vec3 cold = vec3(.57, .88, 1.);
  vec3 warm = vec3(1., .76, .64);
  vec3 tint = mix(cold, warm, smoothstep(-.38, .56, u - v));
  vec3 shine = mix(tint, vec3(1.), .58);
  vec3 lightBox = shine * (streak * window * .44 + side * .51 + light * light * .18);
  lightBox += tint * (back * (.15 + spot * .53) + cut * (.04 + key * .34));
  float caustic = lobe(depth - .43 - .19 * ray.y, .12);
  float causticLight = lobe(u - v * .6 + .67, .27) + lobe(u + v + .14, .2);
  lightBox += causticLight * caustic * tint * .42;
  lightBox *= wall * (1. - daylight * .22);
  vec3 spectrum = vec3(lobe(depth - .15, .08), lobe(depth - .22, .08), lobe(depth - .29, .08));
  lightBox += spectrum * (.18 * causticLight + .26 * spot) * (.5 + .5 * ray.y);
  lightBox += shine * rim * (.24 + .83 * key + spot * .68);
  return lightBox;
}

${develop}

vec4 glassColor(vec2 size, float pan, float cornerRadius, float matte) {
  float aa = max(fwidth(vPoint.y), .0005);
  float daylight = smoothstep(.13, .78, uBg.r);
  float roll = (1. - pow(1. - uOpen, 3.)) * mix(.66, 1., uClearance);
  float rise = 1. - roll;
  float pulse = sin(uChange * 3.141593);
  float swing = sin(uChange * 6.283185) * uDirection;
  float time = uTime * ${OPTIC.DRIFT};
  vec2 aim = uAim + vec2(.38 * sin(time), .31 * sin(.83 * time + .7)) * uMotion;
  aim += vec2(.32 * pulse - rise, .36 * swing + .52 * uTravel - rise);
  vec2 bounds = size * .5 - vec2(.23 * pow(1. - uOpen, 4.), .445 * rise);
  vec2 p = vPoint;
  p.y -= rise * (.066 - p.x * .049) + .004 * swing * p.x;
  p.x *= 1. + crown * sq(p.y / bounds.y) + .022 * rise * p.y;
  p.y *= 1. + crown * sq(p.x / bounds.x);
  float r = min(cornerRadius + rise * .04, bounds.y);
  float tear = tracking(p, pulse + rise);
  float nearEdge = smoothstep(-.12, -.014, abs(p.x) - bounds.x);
  p.x -= ${OPTIC.TEAR} * tear * (.12 + nearEdge * (.88 + .5 * pulse));
  vec2 q = abs(p) - bounds + r;
  vec2 corner = max(q, 0.);
  float depth = r - length(corner) - min(max(q.x, q.y), 0.);
  float cover = smoothstep(-.6 * aa, .6 * aa, depth);
  float shadow = mix(.29, .15, daylight) * lobe(min(0., depth + .005 - .012 * p.y), .018);
  if (cover == 0.) {
    return vec4(vec3(.002), shadow * roll * uClearance);
  }

  vec2 edge = sign(p) * (max(q.x, q.y) > 0. ? normalize(corner) : vec2(step(q.y, q.x), step(q.x, q.y)));
  float width = shoulder * (1. - .18 * dot(edge, aim) + .23 * pulse);
  float bevel = clamp(1. - depth / width, 0., 1.);
  float wall = smoothstep(.045, .78, bevel);
  vec3 normal = normalize(vec3(edge * bevel + p * .156 + aim * .045, sqrt(max(.001, 1. - sq(bevel)))));
  vec3 eye = normalize(vec3(-p * .092 - aim * .092, 1.));
  vec3 ray = reflect(-eye, normal);
  vec3 lens = refract(-eye, normal, eta);
  vec2 glass = p + (lens.xy / -lens.z - p * .092) * (.05 + rise * .12);
  vec2 image = glass * (vec2(1.044, 1.055) + .008 * dot(p, p) + .042 * rise);
  image.y /= (.43 + roll * .57);
  image += .002 * aim + vec2(pan, .007 * swing);
  vec2 split = edge * (.007 * bevel * bevel) + vec2((.0007 + .0025 * nearEdge) * tear, .0011 * uTravel);
  float ridge;
  vec3 media = develop(image, split, aa / span, ridge);
  float aperture = smoothstep(.01, .5, uOpen);
  float light = lobe(p.x - .38 * p.y - mix(-1.28, 1.34, uOpen), .16);
  float fresnel = pow(1. - max(0., dot(eye, normal)), 3.);
  vec3 surface = mix(vec3(.048) + .56 * uBg, media, aperture);
  vec3 rim = media * (.12 + .25 * (1. - fresnel)) + vec3(.026, .038, .046);
  rim += vec3(.47, .54, .58) * daylight * (.19 + .43 * fresnel);
  surface = mix(surface, rim, .72 * wall);
  surface += studio(p, edge, ray, wall, depth, aim, daylight) * (.83 - .26 * daylight * wall);
  float sheen = lobe(ray.x - ray.y * .4 + .25, .085) * smoothstep(.02, .54, p.y);
  surface += vec3(.83, .93, 1.) * (sheen * .045 + light * (.11 + wall * .34));
  surface += (vec3(.82, .97, 1.) * ridge + light) * wall * .26;
  float glint = lobe(p.y + .56 * uDirection, .19) * lobe(p.x + .71, .15);
  surface += vec3(.76, .9, 1.) * glint * wall * lobe(uChange - .17, .082) * pulse;
  surface += abs(tear) * wall * .14;
  float alpha = cover * smoothstep(0., .1, uOpen) * uClearance;
  return sRGBTransferEOTF(vec4(clamp(mix(surface, media, matte), 0., 1.), alpha));
}
`;
}

export const opticFragment = opticGlass() + `
void main() {
  gl_FragColor = glassColor(span, 0., radius, 0.);
  #include <colorspace_fragment>
}
`;
