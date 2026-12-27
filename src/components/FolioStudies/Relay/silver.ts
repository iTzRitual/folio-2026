import { SWEEP_GLSL } from "@/lib/themeSweep";
import { radiance } from "../environment";

export const vertex = `
varying vec3 vFace;
varying vec3 vPoint;
varying vec2 vScreen;

void main() {
  vec4 eye = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * eye;
  gl_Position.xy *= eye.z / modelViewMatrix[3].z;
  vFace = normalMatrix * normal;
  vPoint = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
  vScreen = gl_Position.xy / gl_Position.w * .5 + .5;
}
`;

export const fragment = SWEEP_GLSL + `
varying vec3 vFace;
varying vec3 vPoint;
varying vec2 vScreen;
uniform sampler2D uEnvironment;
uniform sampler2D uReflection;
uniform float uPresence;
uniform float uStrength;
uniform vec2 uLight;
uniform float uLeave;
uniform float uPageTop;

${radiance}

float beam(float p, float w) {
  return exp2(-p * p / (w * w));
}

vec3 softbox(vec3 r) {
  float a = r.y + r.x * .27;
  float b = r.x - r.y * .23;
  float front = smoothstep(-.46, .42, r.z);
  float top = beam(a - .8, .124) + 1.3 * beam(a - .92, .025);
  float strip = (beam(b - .69, .086) + .67 * beam(b - .48, .021)) * beam(a - .2, .53);
  float rim = beam(b + .72, .055) * beam(a + .07, .42);
  float bounce = beam(a + .78, .08) * beam(b, .33);
  return vec3(.71, .86, 1.) * (top * front + strip * (.48 + .4 * front)) +
    vec3(1., .91, .86) * (rim * (1. - front) + bounce * .35) +
    vec3(.34, .41, .5) * smoothstep(.2, 1., a) * (1. - front);
}

vec3 proof(vec3 r) {
  vec2 uv = (r.xy - vec2(.63, -.14) - .22 * uLight) * vec2(1.48, 2.03) + .5;
  float mask = 1. - smoothstep(.4, .5, max(abs(uv.x - .5), abs(uv.y - .5)));
  return texture2D(uReflection, uv, 1.).rgb * mask * smoothstep(-.35, .63, r.z);
}

void main() {
  vec3 n = normalize(vFace);
  vec3 eye = normalize(vec3(-.14 * vPoint.xy, 1.));
  float facing = clamp(dot(n, eye), 0., 1.);
  float rim = pow(1. - facing, 3.);
  vec3 r = reflect(-eye, n);
  vec3 ray = refract(-eye, n, .66);
  vec3 inner = reflect(ray, normalize(vPoint + ray * (1. + .5 * facing)));
  r = normalize(r + vec3(uLight, 0.));
  float sky = smoothstep(-.42, 1., n.y + .28 * vPoint.y);
  float depth = smoothstep(-.45, .54, vPoint.z);
  vec3 bg = themeSweptColor(vScreen);
  float daylight = smoothstep(.09, .66, bg.r);
  vec3 ambient = environment(r);
  vec3 studio = softbox(r) * (.38 + .79 * rim) + ambient * ambient * (.17 + .39 * rim);
  vec3 body = vec3(.016, .023, .034) * (.38 + sky) +
    vec3(.049, .072, .106) * (environment(inner) + softbox(inner));
  body += bg * vec3(.24, .28, .34) * (.27 + sky) * (.52 + .48 * facing);
  vec3 led = 1. - smoothstep(.018, .065, abs(inner.y + .22 * inner.x - .42 + vec3(.023, 0., -.023)));
  body += led * vec3(.15, .21, .29) * smoothstep(-.28, .74, inner.z);
  float socket = smoothstep(-.04, .28, vPoint.z) * (.17 + .83 * smoothstep(-.72, .46, n.y));
  vec3 glass = (body + studio) * (.04 + .94 * socket * depth);
  glass += vec3(.16, .21, .27) * rim * (1. - .7 * daylight);
  glass += vec3(.32, .4, .52) * (1. - .54 * daylight) * smoothstep(.68, .99, n.y + .27 * n.x) * smoothstep(.1, .53, vPoint.y);
  glass += vec3(.054, .069, .096) * pow(max(0., dot(n, normalize(vec3(.74, .51, .28)))), 1.8) * depth;
  glass += uStrength * (proof(r) + .53 * proof(inner)) * depth;
  float line = r.x + .3 * r.y + .52 - 1.51 * uLeave;
  glass += vec3(.58, .79, 1.) * beam(line, .034) * smoothstep(.1, .8, r.z) * (.26 + uLeave);
  float plane = r.y + r.x * .58 + .14;
  glass += vec3(.38, .56, .82) * beam(plane, .022) * smoothstep(.28, .94, r.z);
  glass += vec3(.36, .44, .54) * beam(inner.y + .28 * inner.x - .36, .025) * depth;
  glass += vec3(.38, .38, .35) * beam(inner.y - .48 * inner.x + .54, .031) * smoothstep(-.2, .4, inner.z);
  glass = mix(glass, vec3(dot(glass, vec3(.21, .72, .07))), .34);
  glass = pow(glass, vec3(1.19));
  float d = vPoint.x - uLeave * 3.42 + 2.45 - .18 * vPoint.y;
  float edge = smoothstep(-.18, .24, d);
  glass += vec3(.56, .79, 1.) * beam(d - .19, .092) * (.06 + rim + studio);
  float mask = smoothstep(.008, .097, vScreen.y - uPageTop);
  float opacity = uPresence * edge * mask;
  gl_FragColor = vec4(mix(bg, glass, opacity), 1.);
  #include <colorspace_fragment>
}
`;
