import { Mesh, ShaderMaterial, Uniform, type Group, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { panorama } from "../WindowLandscape/view";

const { left, arc, span, top } = panorama;
const { WINDOW_SIZE, BLIND: blind, SURFACES: { reflection } } = CONFIG.workstation;
const varyings = `
  varying vec3 vWindowOffset;
  varying vec3 vReflectedRay;
  varying float vUp;
`;

const reflectionVertex = `
  vec3 localEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  vWindowOffset = (toWindow * vec4(position, 1.)).xyz;
  vReflectedRay = (mat3(toWindow) * (position - localEye)) * vec3(1., -1., 1.);
  vUp = normal.y;
`;

const reflectionFragment = `
  if (vUp > .85 && vReflectedRay.z < -.0001 && vReflectedRay.y > 0.) {
    vec2 hit = vWindowOffset.xy - vReflectedRay.xy * (vWindowOffset.z / vReflectedRay.z);
    vec2 boundary = abs(hit) - vec2(${WINDOW_SIZE.x * .5}, ${WINDOW_SIZE.y * .5});
    float width = ${reflection.penumbra} * roughnessFactor;
    float opening = 1. - smoothstep(-width, width, max(boundary.x, boundary.y));
    float blindY = hit.y + ${blind.inset} * vReflectedRay.y / vReflectedRay.z - ${blind.top - blind.drop};
    opening *= mix(1., ${blind.transmission}, smoothstep(-width, width, blindY));
    float angle = atan(vReflectedRay.x, -vReflectedRay.z);
    float slope = vReflectedRay.y / length(vReflectedRay.xz);
    vec2 skyUv = (vec2(angle, slope) - vec2(${left}, ${top - span})) / vec2(${arc}, ${span});
    float gloss = 1. - roughnessFactor;
    float grazing = 1. - saturate(dot(normal, normalize(vViewPosition)));
    vec3 sky = textureLod(landscapeMap, skyUv, ${reflection.blur} + roughnessFactor).rgb;
    outgoingLight += sky * opening * gloss * (.3 + grazing * grazing) * ${reflection.gain};
  }
`;

export function windowReflection(room: Group, mesh: Mesh) {
  const opening = room.getObjectByName("Window");
  const landscape = opening?.getObjectByName("WindowLandscape");
  if (!opening || !(landscape instanceof Mesh) || !(landscape.material instanceof ShaderMaterial)) return;
  const valley = landscape.material.uniforms.valley;
  const toWindow = opening.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  return (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.toWindow = new Uniform(toWindow);
    shader.uniforms.landscapeMap = valley;
    shader.vertexShader = `${varyings}
      uniform mat4 toWindow;
      ${shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${reflectionVertex}`)}`;
    shader.fragmentShader = `${varyings}
      uniform sampler2D landscapeMap;
      ${shader.fragmentShader.replace("#include <opaque_fragment>", `${reflectionFragment}\n#include <opaque_fragment>`)}`;
  };
}
