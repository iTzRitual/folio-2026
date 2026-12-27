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

export const opticFragment = `
varying vec2 vPoint;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform sampler2D uPrintA;
uniform sampler2D uPrintB;
uniform vec2 uVideos;
uniform float uChange;
uniform float uDirection;
uniform float uOpen;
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

vec3 frame(sampler2D source, sampler2D poster, float video, vec2 st, vec2 split) {
  st = mix(clamp(st, 0., 1.), 1. - abs(1. - abs(st)), 4. * uChange * (1. - uChange));
  vec3 rgb = texture2D(source, st).rgb;
  if (dot(split, split) > .00000016) {
    rgb.r = texture2D(source, st + split).r;
    rgb.b = texture2D(source, st - split).b;
  }
  if (video == 0.) return sRGBTransferOETF(vec4(rgb, 1.)).rgb;
  if (video == 1.) return rgb;
  return mix(sRGBTransferOETF(texture2D(poster, st)).rgb, rgb, smoothstep(0., 1., video));
}

vec3 exposure(vec2 p, vec2 split, out float ridge) {
  vec2 st = p / span + .5;
  ridge = 0.;
  if (uChange == 0.) return frame(uFrom, uPrintA, uVideos.x, st, split);
  float phase = mix(uChange, smoothstep(0., 1., uChange), .46);
  float arc = p.y * uDirection + .25 * sq(p.x + .21) - .074 * p.x;
  float d = arc - mix(-.79, 1., phase);
  float front = 1. - smoothstep(-.116, .116, d);
  ridge = lobe(d, .088);
  vec2 normal = vec2(.5 * p.x + .031, uDirection);
  vec2 offset = normal * (ridge * .072 + lobe(d, .21) * .028);
  vec2 prism = split + normal * ridge * .009;
  vec3 a = frame(uFrom, uPrintA, uVideos.x, st - offset - normal * .045 * phase, prism);
  vec3 b = frame(uTo, uPrintB, uVideos.y, st + offset + normal * .045 * (1. - phase), prism);
  vec3 focus = vec3(lobe(d + .009, .019), lobe(d, .018), lobe(d - .009, .019));
  return mix(a, b, front) + .17 * focus + .055 * ridge;
}

vec3 studio(vec2 p, vec2 edge, vec3 ray, float wall, float depth, vec2 aim, float daylight) {
  if (wall == 0. && depth > .04) return vec3(0.);
  float u = p.x + .36 * ray.x + aim.x * .29;
  float v = p.y + .32 * ray.y + aim.y * .19;
  float axis = u - .48 * v;
  float sky = smoothstep(.18, .95, v);
  float key = lobe(axis + .22, .39) + .83 * lobe(axis - .83, .14);
  float light = .12 + .45 * sky + .57 * key;
  float streak = 1. - smoothstep(.078, .104, abs(ray.y - .77 + .12 * u + .09 * aim.y));
  float window = smoothstep(-.94, -.88, u) * (1. - smoothstep(.07, .16, u));
  float side = lobe(abs(ray.x) - .87, .094) * lobe(v + .24, .33);
  float rim = lobe(depth - .004, .0037);
  float back = lobe(depth - .021 + .012 * dot(edge, aim), .0075);
  float cut = lobe(depth - .041 + .011 * ray.x + .005 * aim.y, .0038);
  float spot = lobe(u + v * .74 + .28, .109);
  vec3 cold = vec3(.57, .88, 1.);
  vec3 warm = vec3(1., .76, .64);
  vec3 tint = mix(cold, warm, smoothstep(-.38, .56, u - v));
  vec3 shine = mix(tint, vec3(1.), .58);
  vec3 lightBox = shine * (streak * window * .44 + side * .51 + light * light * .18);
  lightBox += tint * (back * (.15 + spot * .53) + cut * (.04 + key * .34));
  float caustic = lobe(depth - .029 - .013 * ray.y, .008);
  float causticLight = lobe(u - v * .6 + .67, .27) + lobe(u + v + .14, .2);
  lightBox += causticLight * caustic * tint * .42;
  lightBox *= wall * (1. - daylight * .22);
  vec3 spectrum = vec3(lobe(depth - .010, .005), lobe(depth - .015, .005), lobe(depth - .020, .005));
  lightBox += spectrum * (.18 * causticLight + .26 * spot) * (.5 + .5 * ray.y);
  lightBox += shine * rim * (.24 + .83 * key + spot * .68);
  return lightBox;
}

void main() {
  float aa = max(fwidth(vPoint.y), .0005);
  float daylight = smoothstep(.13, .78, uBg.r);
  float roll = 1. - pow(1. - smoothstep(0., .94, uOpen), 2.);
  float rise = 1. - roll;
  float pulse = sin(uChange * 3.141593);
  float swing = sin(uChange * 6.283185) * uDirection;
  float time = uTime * ${OPTIC.DRIFT};
  vec2 aim = uAim + vec2(.38 * sin(time), .31 * sin(.83 * time + .7)) * uMotion;
  aim += vec2(.32 * pulse - rise, .36 * swing + .52 * uTravel - rise);
  vec2 bounds = vec2(span.x * .5 - .23 * pow(1. - uOpen, 4.), .5 - .445 * rise);
  vec2 p = vPoint;
  p.y -= rise * (.066 - p.x * .049) + .008 * swing * p.x;
  p.x *= 1. + crown * sq(p.y / bounds.y) + .022 * rise * p.y;
  p.y *= 1. + crown * sq(p.x / bounds.x);
  float r = min(radius + rise * .04, bounds.y);
  float tear = tracking(p, pulse + rise);
  float nearEdge = smoothstep(-.15, -.034, max(abs(p.x) - bounds.x, abs(p.y) - bounds.y));
  p.x -= ${OPTIC.TEAR} * tear * (.12 + nearEdge * (.88 + pulse));
  vec2 q = abs(p) - bounds + r;
  vec2 corner = max(q, 0.);
  float depth = r - length(corner) - min(max(q.x, q.y), 0.);
  float cover = smoothstep(-.6 * aa, .6 * aa, depth);
  float shadow = mix(.45, .21, daylight) * lobe(min(0., depth + .009 - .018 * p.y), .024);
  if (cover == 0.) {
    gl_FragColor = vec4(vec3(.002), shadow * roll);
    #include <colorspace_fragment>
    return;
  }

  vec2 edge = sign(p) * (max(q.x, q.y) > 0. ? normalize(corner) : vec2(step(q.y, q.x), step(q.x, q.y)));
  float width = shoulder * (1. - .18 * dot(edge, aim) + .23 * pulse);
  float bevel = clamp(1. - depth / width, 0., 1.);
  float wall = smoothstep(.045, .78, bevel);
  vec3 normal = normalize(vec3(edge * bevel + p * .156 + aim * .045, sqrt(max(.001, 1. - sq(bevel)))));
  vec3 eye = normalize(vec3(-p * .092 - aim * .092, 1.));
  vec3 ray = reflect(-eye, normal);
  vec3 lens = refract(-eye, normal, eta);
  vec2 glass = p + (lens.xy / -lens.z - p * .092) * (.128 + rise * .19);
  vec2 image = glass * (vec2(1.062, 1.087) + .034 * dot(p, p) + .042 * rise);
  image.y /= (.43 + roll * .57);
  image += .002 * aim + vec2(0., .018 * swing);
  vec2 split = edge * (.015 * bevel * bevel) + vec2((.0016 + .003 * nearEdge) * tear, .0014 * uTravel);
  float ridge;
  vec3 media = exposure(image, split, ridge);
  float aperture = smoothstep(.04, .63, uOpen);
  float light = lobe(p.x - .38 * p.y - mix(-1.28, 1.34, uOpen), .16);
  float fresnel = pow(1. - max(0., dot(eye, normal)), 3.);
  vec3 surface = mix(vec3(.048) + .56 * uBg, media, aperture);
  vec3 rim = media * (.12 + .25 * (1. - fresnel)) + vec3(.026, .038, .046);
  rim += vec3(.47, .54, .58) * daylight * (.19 + .43 * fresnel);
  surface = mix(surface, rim, wall);
  surface += studio(p, edge, ray, wall, depth, aim, daylight) * (1. - .32 * daylight * wall);
  float sheen = lobe(ray.x - ray.y * .4 + .25, .085) * smoothstep(.02, .54, p.y);
  surface += vec3(.83, .93, 1.) * (sheen * .087 + light * (.11 + wall * .34));
  surface += (vec3(.82, .97, 1.) * ridge + light) * wall * .26;
  surface += abs(tear) * wall * .14;
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(surface, 0., 1.), cover * smoothstep(0., .1, uOpen)));
  #include <colorspace_fragment>
}
`;
