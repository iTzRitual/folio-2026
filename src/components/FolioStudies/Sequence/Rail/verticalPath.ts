import { MathUtils, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { featuredRail, railModes } from "@/config/studyRail";
import { curlUniforms, SHEET_CURL_GLSL } from "@/lib/detailsCurl";

const V = CONFIG.mobile.STUDIO.VERTICAL_RAIL;
const { aspect } = railModes[featuredRail.mode];

export function verticalPath(reduced: boolean, ratio: number, deep: boolean) {
  const path = new Float32Array(V.KNOTS * 4);
  const design = deep ? V.DEEP : V.SOFT;
  const loss = Math.min(design.loss, design.slope * ratio);
  const lift = Math.min(1, ratio);
  for (let k = 0; k < V.KNOTS; k++) {
    const t = 2 * k / (V.KNOTS - 1) - 1;
    const edge = reduced ? 0 : MathUtils.smoothstep(Math.abs(t), 0, 1);
    const turn = Math.sign(t) * edge;
    path.set([
      turn * loss * V.SWING,
      1 - edge * loss,
      edge * design.tilt * lift,
      turn * design.bow * lift,
    ], 4 * k);
  }
  return path;
}

export function sampleVertical(path: Float32Array, at: number, x: number) {
  const index = MathUtils.clamp(at, 0, 1) * (V.KNOTS - 1);
  const a = Math.min(Math.floor(index), V.KNOTS - 2);
  const component = (channel: number) => MathUtils.lerp(path[a * 4 + channel], path[a * 4 + channel + 4], index - a);
  const scale = component(1);
  const tilt = component(2);
  const bow = component(3);
  const low = bow > 0 ? Math.max(-.5, -tilt / (8 * bow)) : -.5;
  return {
    x: component(0) + x * scale,
    lift: tilt * x + bow * (x * x * 4 - .5),
    baseline: tilt * low + bow * (low * low * 4 - .5),
    scale,
  };
}

const sheet = SHEET_CURL_GLSL + `
uniform vec4 uVerticalPath[${V.KNOTS}];
varying float vSheet;
varying float vDepth;

#ifdef VERTICAL_CAPTION
uniform float uCaptionDrop;
#endif

vec4 verticalStrip(vec2 p) {
  float scale = length(modelMatrix[0].xyz);
  float width = scale * ${aspect};
  #ifdef VERTICAL_CAPTION
  vec4 world = modelMatrix * vec4(0., uCaptionDrop, 0., 1.);
  #else
  vec4 world = modelMatrix * vec4(p, 0., 1.);
  #endif
  float x = world.x / width;
  float t = clamp((uCurlFoldY - world.y) / max(.001, uCurlFoldY - uCurlBottomY), 0., 1.);
  float row = t * ${V.KNOTS - 1}.;
  int i = min(int(row), ${V.KNOTS - 2});
  vec4 curve = mix(uVerticalPath[i], uVerticalPath[i + 1], row - float(i));
  world.x = width * (curve.x + x * curve.y);
  #ifdef VERTICAL_CAPTION
  x = curve.w > 0. ? max(-.5, -curve.z / (8. * curve.w)) : -.5;
  #endif
  world.y += width * (curve.z * x + curve.w * (4. * x * x - .5));
  #ifdef VERTICAL_CAPTION
  world.xy += scale * vec2(p.x, p.y - uCaptionDrop);
  #endif
  world.yz += sheetCurlOffset(world.xyz, vSheet);
  vDepth = curve.y;
  return projectionMatrix * viewMatrix * world;
}
`;

export const verticalVertex = sheet + `
uniform vec4 uPlate;
varying vec2 vUV;
varying vec2 vScreen;
varying float vSide;

void main() {
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
  gl_Position = verticalStrip(p);
  vUV = uv;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vSide = (1. - vDepth) / ${V.DEEP.loss};
}
`;

export function verticalInk(path: Float32Array, em: number) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, curlUniforms, { uVerticalPath: { value: path }, uCaptionDrop: { value: em * V.TITLE } });
    shader.vertexShader = "#define VERTICAL_CAPTION\n" + sheet + shader.vertexShader.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
       gl_Position = verticalStrip(transformed.xy);`,
    );
    shader.fragmentShader = "varying float vSheet; uniform float uCurlDim;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `diffuseColor.a *= vSheet * (1.-uCurlDim);
       #include <opaque_fragment>`,
    );
  };
}
