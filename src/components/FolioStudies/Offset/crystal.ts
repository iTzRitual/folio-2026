import { SWEEP_GLSL } from "@/lib/themeSweep";

export const crystalVertex = `
varying vec3 vNormalView;
varying vec3 vPoint;
varying vec2 vScreen;

void main() {
  vec4 origin = modelViewMatrix[3];
  vec4 vertex = modelViewMatrix * vec4(position, 1.);
  vec4 projected = projectionMatrix * vertex;
  projected.xy *= vertex.z / origin.z;
  gl_Position = projected;
  vScreen = projected.xy / projected.w * .5 + .5;
  vNormalView = normalMatrix * normal;
  vPoint = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
}
`;

export const crystalFragment = SWEEP_GLSL + `
varying vec3 vNormalView;
varying vec3 vPoint;
varying vec2 vScreen;
uniform float illumination;
uniform float shift;

float panel(float distance, float width, float feather) {
  return 1. - smoothstep(width, width + feather, abs(distance));
}

vec3 studio(vec3 r) {
  float diagonal = r.y - r.x * .27;
  float edge = r.x + .26 * r.y;
  float roof = smoothstep(.05, 1.1, diagonal) * (.5 + .5 * r.z);
  float softbox = panel(diagonal - .74, .034, .26) * smoothstep(-.4,.45,r.z);
  float line = panel(diagonal - .87, .012, .032) * smoothstep(-.25,.25,r.z);
  float window = panel(edge + .72, .026, .14) * smoothstep(-.45,.3,r.z) * panel(r.y,.34,.2);
  float strip = panel(edge - .48, .022, .096) * smoothstep(.0,.48,-r.z);
  float rim = smoothstep(.4,.96,-r.z) * smoothstep(-.85,.54,r.y);
  float floorLight = panel(r.y + .76, .02, .12) * smoothstep(-.8,.65,-r.x);
  return vec3(.16,.22,.33) * roof + vec3(.76,.88,1.) * (softbox + 1.65 * line)
    + vec3(1.,.92,.8) * window + vec3(.58,.73,1.) * (strip * 1.8 + rim * .55)
    + vec3(.22,.37,.77) * floorLight;
}

void main() {
  vec3 n = normalize(vNormalView);
  vec3 eye = normalize(vec3(-vPoint.xy * .17, 1.));
  float facing = clamp(dot(eye, n), 0., 1.);
  float fresnel = pow(1. - facing, 3.);
  vec3 r = reflect(-eye,n);
  r.xz = mat2(cos(shift),sin(shift),-sin(shift),cos(shift)) * r.xz;
  vec3 ray = refract(-eye,n,.65);
  vec3 exitNormal = normalize(vPoint + ray * (1.05 + .48 * facing));
  vec3 inner = reflect(ray, exitNormal);
  float depth = smoothstep(-.44, .54, vPoint.z);
  float sky = smoothstep(-.4,1.,n.y + .32 * vPoint.y);
  vec3 bg = themeSweptColor(vScreen);
  vec3 smoke = mix(vec3(.002,.003,.006),vec3(.02,.031,.061),sky);
  vec3 light = studio(r) * (.32 + .65 * fresnel);
  vec3 caustic = studio(inner) * vec3(.055,.105,.25);
  float vein = inner.y + .28 * inner.x - .4;
  vec3 glint = 1. - smoothstep(.015,.11,abs(vein + vec3(.024,0.,-.024)));
  vec3 body = smoke + caustic + bg * vec3(.048,.078,.115) * (.12 + sky)
    + glint * vec3(.103,.163,.34) * smoothstep(-.15,.84,inner.z);
  float socket = smoothstep(-.04,.22, vPoint.z) * (.28 + .72 * smoothstep(-.8, .45, n.y));
  float cut = r.x - r.y * .32 - .67;
  vec3 spectrum = 1. - smoothstep(.014,.081,abs(cut + vec3(.026,0.,-.026)));
  vec3 edge = spectrum * vec3(.41,.57,.72) * smoothstep(.1,.55,r.z);
  float bounce = panel(vPoint.y + .38 * vPoint.x + .26 * ray.x + .42, .024, .17);
  float crown = smoothstep(.6,.95,n.y - .38 * n.x);
  float sheen = panel(r.y - .4 * r.x - .55, .012,.046) * (1. - smoothstep(-.8,-.4,r.z));
  vec3 color = (body + light) * mix(.03,.94,depth * socket) + fresnel * vec3(.126,.19,.28);
  color += edge * (.14 + socket) + vec3(.29,.48,.96) * sheen;
  color += vec3(.036,.122,.36) * bounce * depth * (.35 + .65 * facing);
  color += vec3(.40,.54,.79) * (1. - .58 * bg.r) * crown * smoothstep(.14,.66,vPoint.y);
  color = mix(bg, color, illumination);
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
`;
