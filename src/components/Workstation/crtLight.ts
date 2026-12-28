import {
  Color, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Uniform, WebGLRenderTarget,
  type Camera, type Group, type IUniform, type Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { monitorShader } from "@/lib/monitorScreen";

const light = CONFIG.workstation.CRT_LIGHT;
const source = `
  uniform sampler2D desktop;
  uniform vec2 desktopScale;
  uniform vec2 texel;
  uniform float response;
  uniform vec3 emission;
  ${monitorShader}
  void main() {
    vec3 sum = vec3(0.);
    for (int y = 0; y < 8; y++) {
      for (int x = 0; x < 8; x++) {
        vec2 uv = (floor(gl_FragCoord.xy) + (vec2(x, y) + .5) / 8.) / vec2(4., 3.);
        sum += monitorColor(monitorSample(uv));
      }
    }
    vec3 radiance = mix(max(sum / 64., vec3(0.)), vec3(.8), monitorPowerFlash);
    gl_FragColor = vec4(max(radiance, emission) * monitorPowerLevel * monitorPowerSize.x * monitorPowerSize.y, response);
  }
`;

export function createCRTLight(uniforms: Record<string, IUniform>) {
  const target = new WebGLRenderTarget(4, 3, { depthBuffer: false });
  const response = new Uniform(1);
  const emission = new Uniform(new Color(0));
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, response, emission },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: source, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const plane = new Mesh(new PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  let initialized = false;
  return {
    texture: target.texture,
    emission: emission.value,
    render(gl: WebGLRenderer, camera: Camera, dt: number) {
      response.value = initialized && uniforms.monitorPowerLevel.value > 0 ? 1 - Math.exp(-light.response * dt) : 1;
      gl.setRenderTarget(target);
      gl.autoClear = false;
      gl.render(plane, camera);
      initialized = true;
    },
    dispose() {
      plane.geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}

const screenLight = `
  vec3 panel = (viewToCRT * vec4(-vViewPosition, 1.)).xyz;
  vec2 bounds = vec2(${light.halfWidth}, ${light.halfWidth / CONFIG.workstation.PLANE_ASPECT});
  vec2 delta = max(abs(panel.xy) - bounds, vec2(0.));
  float d2 = dot(delta, delta) + panel.z * panel.z;
  float clearance = smoothstep(crtDeskY - ${light.deskFalloff}, crtDeskY, panel.y);
  #ifdef HAND_GRIP
    float falloff = ${CONFIG.workstation.GRIP_FINISH.crtResponse};
  #else
    float falloff = 1. - smoothstep(.18, .6, d2);
  #endif
  if (panel.z > -.018 && falloff > 0. && clearance > 0.) {
    vec2 uv = clamp(.5 + .31 * panel.xy / bounds, .15, .85);
    vec3 phosphor = mix(texture2D(crtLightMap, uv).rgb, texture2D(crtLightMap, vec2(.5)).rgb, .6);
    vec3 tint = mix(vec3(dot(phosphor, vec3(.213, .715, .072))), phosphor, .45) * vec3(${light.tint.join(", ")});
    vec3 panelNormal = normalize(mat3(viewToCRT) * normal);
    vec3 across = vec3(clamp(panel.xy, -bounds * .68, bounds * .68), .018) - panel;
    float incidence = dot(panelNormal, normalize(across));
    float distanceFade = falloff / (1. + d2 / ${light.reach ** 2});
    float front = smoothstep(-.018, .065, panel.z);
    vec3 screen = tint * crtGain * clearance;
    #ifdef HAND_GRIP
      float facing = smoothstep(-.6, .95, incidence);
    #else
      float facing = max(0., incidence);
    #endif
    outgoingLight += screen * diffuseColor.rgb * facing * distanceFade * front;
    #ifndef HAND_GRIP
      outgoingLight += screen * exp(-sqrt(d2) * 55.) * ${light.bezel};
      float horizontal = smoothstep(.7, .99, panelNormal.y);
      if (horizontal > 0. && panel.z > .02) {
        vec3 eye = viewToCRT[3].xyz;
        vec3 ray = panel - eye;
        vec2 reflected = panel.xy + vec2(ray.x, -ray.y) * panel.z / max(.05, -ray.z);
        vec2 gap = max(abs(reflected) - bounds, 0.);
        float lobe = exp(-dot(gap, gap) * 44.) * distanceFade * front * horizontal;
        outgoingLight += screen * (1. - roughnessFactor) * lobe * ${light.reflection};
      }
    #endif
  }
`;

export function crtBounce(deskY: number) {
  const viewToCRT = new Uniform(new Matrix4());
  const crtDeskY = new Uniform(deskY);
  const crtLightMap = new Uniform<Texture | null>(null);
  const crtGain = new Uniform(0);
  return {
    update(camera: Camera, room: Group, scale: number, texture: Texture, mode: "night" | "day") {
      room.updateWorldMatrix(true, false);
      viewToCRT.value.copy(room.matrixWorld).invert().multiply(camera.matrixWorld).multiplyScalar(1 / scale);
      crtLightMap.value = texture;
      crtGain.value = light.gain[mode];
    },
    apply(shader: WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms, { viewToCRT, crtLightMap, crtGain, crtDeskY });
      shader.fragmentShader = `
        uniform mat4 viewToCRT;
        uniform sampler2D crtLightMap;
        uniform float crtGain;
        uniform float crtDeskY;
        ${shader.fragmentShader.replace("#include <opaque_fragment>", `${screenLight}\n#include <opaque_fragment>`)}`;
    },
  };
}
