import { SWEEP_GLSL } from "@/lib/themeSweep";

export const vertex = `
attribute vec4 baked;
uniform vec2 uBounds;
varying vec4 vBaked;
varying vec3 vNormal;
varying vec3 vPoint;
varying vec3 vLocal;
varying vec2 vScreen;

void main() {
  vec4 point = modelViewMatrix * vec4(position, 1.);
  vec4 clip = projectionMatrix * point;
  clip.xy *= point.z / modelViewMatrix[3].z;
  gl_Position = clip;
  vScreen = clip.xy / clip.w * .5 + .5;
  vPoint = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
  vPoint.y -= uBounds.y;
  vPoint /= uBounds.x;
  vLocal = position / uBounds.x;
  vNormal = normalMatrix * normal;
  vBaked = baked;
}
`;

export const fragment = SWEEP_GLSL + `
varying vec4 vBaked;
varying vec3 vNormal;
varying vec3 vPoint;
varying vec3 vLocal;
varying vec2 vScreen;
uniform vec2 uBeam;
uniform vec2 uName;
uniform float uPresence;
uniform float uPageTop;
uniform float uExit;

float grain(vec3 p) {
  vec3 q = fract(p * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float etch(float h) {
  float w = fwidth(h);
  float d = abs(fract(h) - .5);
  return (1. - smoothstep(.024, .024 + max(.001, w), d)) * (1. - smoothstep(.26, .72, w));
}

void main() {
  float gate = smoothstep(.014, .19, vScreen.y - uPageTop);
  if (gate < .001) discard;
  vec3 bg = themeSweptColor(vScreen);
  vec3 n = normalize(vNormal);
  vec3 p = vPoint;
  float day = smoothstep(.18, .64, bg.r);
  float facing = max(n.z, 0.);
  float rim = pow(1. - facing, 3.);
  vec3 key = normalize(vec3(-.84 + uBeam.x * .36, .72 + uBeam.y * .28, -.16));
  vec3 edge = normalize(vec3(.86, .3, -.37));
  float local = vBaked.r;
  float ao = mix(vBaked.g, local, .18);
  float thin = smoothstep(.018, .205, vBaked.b);
  float sky = vBaked.a;
  float shadow = pow(ao, 5.);
  float diffuse = smoothstep(-.26, 1.06, dot(n, key));
  float fill = smoothstep(-.12, .98, dot(n, edge));
  float highlight = pow(max(dot(n, normalize(key + vec3(0.,0.,1.))),0.), 18.);
  float crescent = pow(max(dot(n, edge), 0.), 2.8);
  float window = smoothstep(-.19, .23, p.y - p.x * .23 - .05 + uBeam.y * .12);
  float direct = (.135 + .865 * window) * diffuse * shadow;
  float bounce = (.008 + sky * .024) * ao * ao;
  float back = fill * fill * (.135 + .35 * thin) + thin * (.095 + diffuse * .2);
  float polish = highlight * (.14 + .3 * window) + rim * (.21 + .37 * sky) + .21 * crescent;
  float relief = (1. - ao) * (1. - sky);
  float seed = grain(floor(vLocal * 1460.));
  vec3 ivory = vec3(.976,.873,.742);
  vec3 blue = vec3(.51,.682,.955);
  vec3 dark = vec3(.0025) + bounce * vec3(.5,.52,.62) + ivory * direct * .72 + back * blue * .78;
  vec3 light = vec3(.115,.108,.103) + ivory * (direct * .62 + bounce * 3.8) + back * blue * .82;
  vec3 stone = mix(dark, light, day) * (1. - .86 * relief);
  stone += polish * mix(vec3(1.,.945,.84), blue, fill) * ao;
  float band = abs((vScreen.y - uName.x) / max(.002, uName.y));
  float contrast = (1. - smoothstep(.19, .87, band)) * (1. - smoothstep(.22, .76, uExit));
  vec3 plate = mix(stone / (1. + 4.7 * stone), stone * .8 + vec3(.25,.232,.21), day);
  stone = mix(stone, plate, contrast);
  stone *= .946 + .108 * seed;
  float line = etch((p.y - p.x * .22 + p.z * .16) * 55.);
  float trace = smoothstep(.33, .85, uExit + p.y * .38);
  vec3 drawing = mix(bg, mix(ivory, vec3(.045), day), min(1., .34 * line + rim) * ao);
  vec3 color = mix(stone, drawing, trace);
  gl_FragColor = vec4(mix(bg, color, uPresence * gate), 1.);
  #include <colorspace_fragment>
}
`;
