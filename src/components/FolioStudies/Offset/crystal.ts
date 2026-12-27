import { Vector3, type WebGLProgramParametersWithUniforms } from "three";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { radiance } from "../environment";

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
uniform sampler2D uEnvironment;
uniform vec2 uTitle;
uniform vec2 uWeave;
uniform float uDissolve;
#ifdef INCOMING_LIGHT
uniform float uIncoming;
#endif
uniform float uContact;
uniform float uInk;

${radiance}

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
  vec3 city = environment(r);
  vec3 light = studio(r) * (.326 + .67 * fresnel) + (.16 + .28 * fresnel) * city * city;
  vec3 caustic = studio(inner) * vec3(.061,.098,.153) + environment(inner) * vec3(.055,.066,.087);
  float vein = inner.y + .28 * inner.x - .4;
  vec3 glint = 1. - smoothstep(.015,.11,abs(vein + vec3(.024,0.,-.024)));
  vec3 body = smoke + caustic + bg * vec3(.186,.22,.28) * (.14 + sky)
    + glint * vec3(.103,.163,.243) * smoothstep(-.15,.84,inner.z);
  float socket = smoothstep(-.04,.22, vPoint.z) * (.28 + .72 * smoothstep(-.8, .45, n.y));
  float cut = r.x - r.y * .32 - .67;
  vec3 spectrum = 1. - smoothstep(.014,.081,abs(cut + vec3(.026,0.,-.026)));
  vec3 edge = spectrum * vec3(.41,.57,.72) * smoothstep(.1,.55,r.z);
  float bounce = panel(vPoint.y + .38 * vPoint.x + .26 * ray.x + .42, .024, .17);
  float crown = smoothstep(.6,.95,n.y - .38 * n.x);
  float sheen = panel(r.y - .4 * r.x - .55, .012,.046) * (1. - smoothstep(-.8,-.4,r.z));
  vec3 color = (body + light) * mix(.03,.94,depth * socket) + fresnel * vec3(.126,.19,.28);
  color += edge * (.14 + socket) + vec3(.29,.48,.96) * sheen;
  color += vec3(.027,.069,.142) * bounce * depth * (.35 + .65 * facing);
  color += vec3(.29,.44,.69) * (1. - .58 * bg.r) * crown * smoothstep(.14,.66,vPoint.y);
  float face = max(0.,dot(n,normalize(vec3(-.72,.59,.22))));
  color += vec3(.127,.151,.237) * pow(face,1.8) * depth;
  #ifdef INCOMING_LIGHT
    if (uIncoming > 0. && uIncoming < 1.) {
      float travel = mix(1.17, -.97, uIncoming);
      float x = vPoint.x + vPoint.y * .24 + r.x * .12 - travel;
      float crest = exp(-x*x*15.) + .84*exp(-x*x*125.);
      color += vec3(.21,.4,.92) * crest * smoothstep(-.05,.44,vPoint.y)
        * (4.*uIncoming*(1.-uIncoming)) * (.42 + .58*sky);
    }
  #endif
  float luminance = dot(color,vec3(.2126,.7152,.0722));
  float distanceToInk = (vScreen.y - uTitle.x) / uTitle.y;
  float mask = smoothstep(-.24,.084,distanceToInk);
  vec2 raster = vScreen * uWeave;
  float grain = length(fract(raster)-.5);
  float aa = clamp(fwidth(raster.x)*.46,.05,.256);
  float lightPaper = smoothstep(.08,.72,bg.r);
  float highlight = smoothstep(.005,.5,luminance);
  float relief = .08 * (depth - .5) + .08 * highlight + .05 * n.x;
  float behind = smoothstep(-.59,.1,distanceToInk + relief);
  float shadow = smoothstep(-.29,.04,distanceToInk + .5 * relief);
  mask = mix(mask, behind * mix(.43 + .35 * lightPaper, 1., shadow), uContact);
  float spot = mix(mix(.122,.616,highlight),mix(.67,.196,highlight),lightPaper);
  float grid = 1. - smoothstep(spot-aa,spot+aa,grain);
  float band = panel(vPoint.y-vPoint.x*.28-shift*.61-.11,.048,.29);
  float print = mix(0.,.34+.31*band,uInk);
  float etch = mix(print,.84,smoothstep(.13,.74,uDissolve));
  vec3 silver = mix(vec3(.44,.67,.95),vec3(.99,.96,.93),smoothstep(.06,.38,luminance));
  vec3 screen = mix(bg,silver,grid*smoothstep(.002,.25,luminance));
  screen = mix(screen,mix(bg,color*.82,grid),lightPaper);
  color = mix(color,screen,etch);
  color = mix(bg,color,illumination*mask);
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
`;

export function createReflection() {
  const glass = new Vector3();
  function apply(shader: WebGLProgramParametersWithUniforms) {
    shader.uniforms.uGlass = { value: glass };
    const header = "uniform vec3 uGlass;\nvarying vec2 vGlass;\n";
    shader.vertexShader = header + shader.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      vGlass = (mvPosition.xy - vec2(uGlass.x, modelViewMatrix[3].y)) * uGlass.y;
    `);
    shader.fragmentShader = header + shader.fragmentShader.replace("#include <opaque_fragment>", `
      float contact = 1. - smoothstep(.35, 1.12, abs(vGlass.x));
      float reflection = contact * smoothstep(-.58, -.21, vGlass.y);
      diffuseColor.a *= 1. - reflection * uGlass.z * mix(.18, .35, diffuseColor.r);
      #include <opaque_fragment>
    `);
  }
  return { glass, apply };
}
