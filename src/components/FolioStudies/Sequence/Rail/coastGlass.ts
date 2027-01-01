import type { WebGLProgramParametersWithUniforms } from "three";
import { RAIL, railModes } from "@/config/studyRail";
import { curlUniforms, SHEET_CURL_GLSL } from "@/lib/detailsCurl";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import type { Spine, TypeRange } from "@/lib/rail/spine";

const C = RAIL.coast;
const { aspect, gap } = railModes.coast;
const surface = SHEET_CURL_GLSL + `
uniform vec4 uSpine[${C.knots}];
uniform float uLevel;
#ifdef COAST_TEXT
uniform vec4 uTitle;
uniform float uEm;
uniform float uInkDepth;
uniform vec2 uCurve;
#else
uniform float uOffset;
#endif
varying float vSheet;
varying float vDepth;

vec4 projectStrip(vec2 p) {
#ifdef COAST_TEXT
  float t = uTitle.x + p.x * (uTitle.y + p.x * (uCurve.x + p.x * uCurve.y));
#else
  float t = uOffset + p.x / ${aspect + gap};
#endif
  float sampleT = clamp((t - (${C.start.toFixed(5)})) * ${((C.knots - 1) / C.span).toFixed(5)}, 0., ${C.knots - 1.001});
  int i = int(sampleT);
  vec4 path = mix(uSpine[i], uSpine[i+1], fract(sampleT));
#ifdef COAST_TEXT
  float scale = uTitle.z * mix(1., path.z, uInkDepth);
  vec2 ribbon = path.xy + vec2(0., -.5*path.z + (p.y - uEm * ${C.label}) * scale);
#else
  float bow = path.w * cos(3.14159265 * clamp(p.y, -.5, .5));
  vec2 ribbon = path.xy + vec2(bow, path.z * p.y);
#endif
  vec4 world = modelMatrix * vec4(ribbon, 0., 1.);
  vec2 curl = sheetCurlOffset(world.xyz, vSheet);
  world.yz += curl;
  world.x *= 1. - abs(curl.y) / uCurlRadius * ${C.pull} * (1. - uLevel);
#ifdef COAST_TEXT
  vSheet *= uTitle.w;
#endif
  vDepth = path.z;
  vec4 eye = viewMatrix * world;
  return projectionMatrix * vec4(eye.xyz / max(.18,path.z), 1.);
}
`;

export const coastVertex = surface + `
uniform vec4 uPlate;
varying vec2 vUV;
varying vec2 vScreen;
varying float vSide;

void main(){
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
  vSide = uOffset + p.x / ${aspect + gap};
  gl_Position = projectStrip(p);
  vUV = uv;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
}
`;

export const coastFragment = SWEEP_GLSL + `
uniform sampler2D uPoster;
uniform sampler2D uLoop;
uniform float uPlay;
uniform float uSpeed;
uniform float uFinish;
uniform float uMirror;
uniform vec4 uCrop;
uniform vec4 uLoopCrop;
uniform vec4 uPlate;
uniform float uCurlDim;
varying vec2 vUV;
varying vec2 vScreen;
varying float vSheet;
varying float vDepth;
varying float vSide;

vec3 stillOrLoop(vec2 at) {
  if (uPlay <= 0.) return texture2D(uPoster, uCrop.xy + at * uCrop.zw).rgb;
  vec3 film = sRGBTransferEOTF(texture2D(uLoop, uLoopCrop.xy + at * uLoopCrop.zw)).rgb;
  if (uPlay >= 1.) return film;
  return mix(texture2D(uPoster, uCrop.xy + at * uCrop.zw).rgb, film, smoothstep(0., 1., uPlay));
}

void main(){
  vec2 p = vUV - .5;
  float corner = min(${RAIL.surface.rounding}, min(uPlate.z,uPlate.w) * .084);
  vec2 q = (abs(p)-.5) * uPlate.zw + corner;
  float edge = corner - length(max(q, vec2(0.))) - min(0.,max(q.x, q.y));
  float aa = max(fwidth(edge), .0004);
  float opacity = smoothstep(0.,aa,edge) * vSheet * (1.-uCurlDim);
  if (opacity < .001) discard;
  float weight = vSide < 0. ? uMirror : 1. - uMirror;
  float side = smoothstep(.22, 1.32, abs(vSide)) * weight;
  float depth = clamp(1. - vDepth, 0., 1.);
  vec2 sampleAt = p;
  float rush = uFinish > 1.5 ? smoothstep(.02,.94,abs(uSpeed)) * side : 0.;
  sampleAt.x += (1. - p.x * p.x * 4.) * uSpeed * rush * (.075 + .03*p.y);
  vec3 image = stillOrLoop(sampleAt);
  if (rush > .001) {
    vec2 shift = vec2(uSpeed, .24*p.y) * rush * ${C.dispersion};
    vec3 lead = stillOrLoop(sampleAt + shift);
    vec3 trail = stillOrLoop(sampleAt - shift);
    vec3 fringe = vec3(lead.r, image.g, trail.b);
    vec3 smear = .25 * (lead + trail + stillOrLoop(sampleAt - 2.7 * shift) + stillOrLoop(sampleAt + 2.7 * shift));
    image = mix(image, mix(fringe, smear, .42), rush);
  }
  image = sRGBTransferOETF(vec4(image, 1.)).rgb;
  vec3 bg = sRGBTransferOETF(vec4(themeSweptColor(vScreen), 1.)).rgb;
  float paper = smoothstep(.35, .76, bg.r);
  float hinge = exp(-14. * abs(abs(vSide) - .51)) * weight;
  image *= 1. - (.063 * depth + .039 * hinge);
  image = mix(image, bg, .086 * side * (1. + paper * .44));
  if (uFinish > .5 && uFinish < 1.5) {
    float dist = edge / aa;
    float rim = smoothstep(.18,1.,dist)*(1.-smoothstep(1.05,2.4,dist));
    float inner = exp(-.52 * dist);
    float rimSide = smoothstep(.17,.95,abs(vSide)) * weight;
    float falloff = smoothstep(-.4,.28,p.x + p.y*.36);
    float glint = rimSide * (.37+.63*falloff) * (.8+.2*sin(7.*p.y + vSide*2.7 + 4.*uSpeed));
    vec3 color = mix(vec3(.57,.72,1.),vec3(1.,.86,.68),smoothstep(-.26,.5,p.y+uSpeed*.25));
    image = mix(image, color, glint * (rim * ${C.rim} * 2.5 + inner * .43));
  }
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image,0.,1.),opacity));
  #include <colorspace_fragment>
}
`;

export function coastInk(spine: Spine, title: TypeRange, em: number) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, curlUniforms, {
      uSpine: { value: spine.values }, uTitle: { value: title.box }, uCurve: { value: title.curve }, uEm: { value: em },
      uLevel: spine.level, uInkDepth: spine.inkDepth,
    });
    shader.vertexShader = "#define COAST_TEXT\n" + surface + shader.vertexShader.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
       gl_Position = projectStrip(transformed.xy);`,
    );
    shader.fragmentShader = "varying float vSheet; varying float vDepth; uniform float uCurlDim;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `diffuseColor.a *= vSheet * (1.-uCurlDim) * (.88 + .12 * smoothstep(.27, .92, vDepth));
       #include <opaque_fragment>`,
    );
  };
}
