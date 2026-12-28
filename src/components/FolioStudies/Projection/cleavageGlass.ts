import { CONFIG } from "@/config/constants";
import { CLEAVAGE as C } from "@/config/studyCleavage";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { radiance } from "../environment";
import { filmSample } from "../Optic/photography";

const varyings = `
varying vec3 vPoint;
varying vec2 vScreen;
varying float vHeight;
`;

const surface = `
uniform float uSide;
varying float vSlice;
varying vec3 vNormal;
varying vec3 vPlane;
`;

export const cutVertex = varyings + surface + `
void main() {
  vec3 local = mat3(modelViewMatrix) * position;
  vPoint = local / length(modelViewMatrix[0].xyz);
  vSlice = position.y * uSide;
  vPlane = -uSide * normalize(modelViewMatrix[1].xyz);
  vNormal = normalMatrix * normal;
  vec4 point = modelViewMatrix[3];
  point.xy += local.xy;
  vHeight = point.y;
  vec4 flatPoint = projectionMatrix * point;
  vScreen = .5 + flatPoint.xy * .5 / flatPoint.w;
  point.z += vPoint.z * .021;
  gl_Position = projectionMatrix * point;
  gl_Position.xy = flatPoint.xy * gl_Position.w / flatPoint.w;
}
`;

const common = SWEEP_GLSL + varyings + `
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform sampler2D uPrintA;
uniform sampler2D uPrintB;
uniform vec2 uVideos;
uniform float uDirection;
uniform float uChange;
uniform float uPresence;
uniform float uCurlDim;
uniform float uOpen;
uniform vec2 uFade;

float opacity() {
  return uPresence * (1. - uCurlDim) * (1. - smoothstep(uFade.x, uFade.y, vHeight));
}

float lobe(float d, float width) {
  float t = d / width;
  return exp2(-t * t);
}

vec3 prism(float d, float width, float split) {
  vec3 t = (vec3(d) + vec3(-split, 0., split)) / width;
  return exp2(-t * t);
}

${filmSample}

vec3 picture(vec2 uv, vec2 pixel, vec2 split) {
  if (uChange == 0.) return frame(uFrom, uPrintA, uVideos.x, uv, split, pixel);
  float phase = mix(uChange, smoothstep(0., 1., uChange), .42);
  float d = (uv.y - .5) * uDirection + (uv.x - .5) * .09 - mix(-.68, .68, phase);
  float blend = 1. - smoothstep(-.046, .046, d);
  float wave = lobe(d, .062);
  vec2 shift = vec2(.056, uDirection) * wave;
  split += shift * .009;
  vec3 a = vec3(0.);
  vec3 b = vec3(0.);
  if (blend < 1.) a = frame(uFrom, uPrintA, uVideos.x, uv - .052 * shift, split, pixel);
  if (blend > 0.) b = frame(uTo, uPrintB, uVideos.y, uv + .052 * shift, split, pixel);
  return mix(a, b, blend) + .21 * prism(d, .021, .009);
}
`;

export const filmFragment = common + `
const vec2 filmSize = vec2(${C.width}, ${C.width / CONFIG.projectPreview.ASPECT});

void main() {
  float alpha = opacity();
  if (alpha < .001 || uOpen < .002) discard;
  vec2 p = vPoint.xy;
  vec2 extent = filmSize * vec2(.39 + .61 * uOpen, uOpen) * .5;
  float radius = min(.034, extent.y);
  vec2 q = abs(p) - extent + radius;
  float d = min(max(q.x, q.y), 0.) + length(max(q, 0.)) - radius;
  float aa = max(fwidth(d), .0005);
  vec2 uv = p / filmSize + .5;
  vec2 pixel = fwidth(uv);
  if (d > .11) discard;
  vec3 bg = themeSweptColor(vScreen);
  float white = smoothstep(.08, .73, bg.r);
  float cover = 1. - smoothstep(-.58 * aa, .58 * aa, d);
  float halo = lobe(max(d, 0.), .046);
  vec3 tint = mix(vec3(.39,.68,1.), vec3(1.,.75,.52), smoothstep(-.3,.28,p.x - p.y));
  vec3 color = mix(bg + tint * .046, bg * .83, white);
  if (cover > 0.) {
    float seam = lobe(d, .004);
    vec3 image = picture(uv, pixel, seam * (uv - .5) * .003);
    image += .14 * tint * seam + .28 * (1. - smoothstep(.015, .24, uOpen));
    color = mix(color, sRGBTransferEOTF(vec4(image, 1.)).rgb, cover);
  }
  gl_FragColor = vec4(color, alpha * max(cover, .58 * halo) * smoothstep(0., .045, uOpen));
  #include <colorspace_fragment>
}
`;

export const cutFragment = common + surface + `
uniform sampler2D uEnvironment;

${radiance}

vec3 studio(vec3 r) {
  float arc = r.y - .24 * r.x;
  float softbox = lobe(arc - .66, .22) * smoothstep(-.65, .26, r.z);
  float strip = lobe(arc - .83, .033) * smoothstep(-.36, .3, r.z);
  float side = lobe(r.x + .21 * r.y - .53, .092) * smoothstep(-.24, .38, -r.z);
  float floorLight = lobe(arc + .74, .096) * smoothstep(-.56, .34, -r.x);
  return vec3(.71,.86,1.) * (.79 * softbox + 1.65 * strip + 1.4 * side)
       + vec3(.37,.54,.87) * (.58 * floorLight + .46 * smoothstep(.49, .96, -r.z));
}

vec3 mirror(vec3 p, float thickness, vec3 bg) {
  vec2 uv = vec2(.5 + .71 * p.x, .5 - uSide * 1.12 * p.z);
  uv.x += .27 * vPlane.x + p.x * p.z * .16;
  vec3 film = picture(uv, vec2(.008, .041), vec2(.002, .008 * uSide));
  float back = smoothstep(-.28, .32, p.z);
  float line = p.x + .58 * p.z + vPlane.x * 2.;
  float edge = lobe(thickness, .032);
  vec3 tint = mix(vec3(.44,.67,1.), vec3(1.,.79,.61), smoothstep(-.25,.25,line));
  vec3 color = bg * .26 + tint * (.034 + .12 * back);
  color += sRGBTransferEOTF(vec4(film, 1.)).rgb * (.21 + .23 * back);
  color += prism(line + .28, .042, .016) * .15 + tint * .23 * lobe(line - .18, .092);
  return color + (.34 + .45 * back) * edge * tint;
}

vec3 crystal(vec3 p, vec3 n, vec3 bg) {
  float white = smoothstep(.08, .73, bg.r);
  vec3 eye = normalize(vec3(-.32 * p.xy, 1.));
  float facing = clamp(dot(eye, n), 0., 1.);
  float fresnel = pow(1. - facing, 3.);
  vec3 r = reflect(-eye, n);
  vec3 ray = refract(-eye, n, .66);
  vec3 inner = reflect(ray, normalize(p + ray * (.54 + .25 * facing)));
  float sky = smoothstep(-.55, .91, n.y + .68 * p.y);
  float socket = smoothstep(-.13, .22, p.z) * (.29 + .71 * smoothstep(-.73, .42, n.y));
  vec3 city = environment(r);
  vec3 key = studio(r) * (.31 + .76 * fresnel) + (.16 + .28 * fresnel) * city * city;
  vec3 body = mix(vec3(.003,.005,.009), vec3(.023,.037,.065), sky);
  body += bg * vec3(.22,.28,.36) * (.27 + sky);
  body += studio(inner) * vec3(.074,.12,.19) + environment(inner) * vec3(.04,.062,.088);
  float arc = inner.y + .26 * inner.x - .43;
  body += prism(arc, .068, .034) * vec3(.13,.21,.31) * smoothstep(-.2,.78,inner.z);
  vec3 glass = (body + key) * (.14 + .79 * socket) + fresnel * vec3(.13,.21,.32);
  glass += prism(r.x - .35 * r.y - .76, .039, .026) * (.08 + .52 * socket) * smoothstep(.09,.6,r.z);
  glass = mix(glass, bg * vec3(.82,.9,1.), white * (.07 + .24 * facing * socket));
  glass *= 1. - .68 * white * fresnel;

  float glow = lobe(vSlice, .112);
  float caustic = vSlice - .044 + .038 * ray.y * uSide + .027 * inner.x;
  vec3 tint = mix(vec3(.36,.67,1.), vec3(1.,.66,.38), smoothstep(-.34,.32,p.x + .21 * inner.x));
  if (uOpen > .001 && glow > .01) {
    vec2 uv = vec2(.5 + .7 * p.x, .5 + uSide * (.39 - vSlice * 2.3)) + .18 * ray.xy;
    vec3 spill = picture(uv, vec2(.016), n.xy * .008);
    glass += uOpen * glow * (.12 * tint + .21 * spill * spill) * (.39 + .61 * socket);
  }
  glass += uOpen * prism(caustic, .014, .009) * (.12 + .31 * socket) * tint;
  glass += uOpen * lobe(vSlice, .005) * mix(tint, vec3(1.), .53) * (.38 + .72 * facing);
  return glass;
}

void main() {
  float alpha = opacity();
  if (alpha < .001 || vSlice < 0.) discard;
  vec3 bg = themeSweptColor(vScreen);
  vec3 color;
  if (gl_FrontFacing) {
    color = crystal(vPoint, normalize(vNormal), bg);
  } else {
    float thickness = vSlice / max(.0001, vPlane.z);
    color = mirror(vPoint + vec3(0., 0., thickness), thickness, bg);
  }
  gl_FragColor = vec4(mix(bg, color, alpha), 1.);
  #include <colorspace_fragment>
}
`;
