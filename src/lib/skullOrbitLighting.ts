import { Matrix4, Uniform, Vector4, type Material } from "three";
import { SWEEP_GLSL, sweepUniforms } from "@/lib/themeSweep";
import { CONFIG } from "@/config/constants";
import { PROJECT_ORBIT_ASPECT } from "@/lib/projectOrbit";
import { projectOrbitCollisionShape } from "@/lib/projectOrbitCollision";

const C = CONFIG.projectOrbit;
export function createSkullOrbitLightingUniforms() {
  return {
    skullBackground: new Uniform(0),
    skullOrbitFromLocal: new Uniform(new Matrix4()),
    skullOrbitFromView: new Uniform(new Matrix4()),
    skullOrbitLight: new Uniform(new Vector4()),
    skullOrbitReveal: new Uniform(0),
    skullOrbitPhase: new Uniform(0),
    skullOrbitCurvature: new Uniform(1),
    skullOrbitHud: new Uniform(0),
    skullOrbitShape: new Uniform(projectOrbitCollisionShape()),
  };
}

export function applySkullOrbitLighting(material: Material, uniforms: ReturnType<typeof createSkullOrbitLightingUniforms>) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms, sweepUniforms);
    shader.vertexShader = `
      varying vec4 vSkullClip;
      uniform float skullBackground;
      uniform mat4 skullOrbitFromLocal;
      varying vec3 vSkullOrbitPosition;
    ` + shader.vertexShader.replace("#include <project_vertex>", `
      vSkullOrbitPosition = (skullOrbitFromLocal * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>
      vSkullClip = gl_Position;
      gl_Position.z = mix(gl_Position.z, gl_Position.w, skullBackground * ${CONFIG.heroAssembly.BACKGROUND_DEPTH});
    `);
    shader.fragmentShader = `
      ${SWEEP_GLSL}
      varying vec4 vSkullClip;
      uniform float skullBackground;
      uniform mat4 skullOrbitFromView;
      uniform vec4 skullOrbitLight;
      uniform vec4 skullOrbitShape;
      uniform float skullOrbitReveal;
      uniform float skullOrbitPhase;
      uniform float skullOrbitCurvature;
      uniform float skullOrbitHud;
      varying vec3 vSkullOrbitPosition;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      if (skullOrbitLight.x > 0.0) {
        float orbitPitch = skullOrbitShape.x;
        float orbitHalfHeight = skullOrbitShape.z;
        float orbitHalfArc = orbitHalfHeight * ${PROJECT_ORBIT_ASPECT};
        vec3 orbitNormal = normalize(mat3(skullOrbitFromView) * normal);
        vec3 orbitEmission = vec3(0.0);
        float orbitOcclusion = 0.0;
        float phaseSin = sin(skullOrbitPhase);
        float phaseCos = cos(skullOrbitPhase);
        vec2 ribbonPosition = vec2(phaseCos * vSkullOrbitPosition.x + phaseSin * vSkullOrbitPosition.z, -phaseSin * vSkullOrbitPosition.x + phaseCos * vSkullOrbitPosition.z);
        vec2 curvedPosition = vec2(ribbonPosition.x * skullOrbitCurvature, 1.0 + (ribbonPosition.y - 1.0) * skullOrbitCurvature);
        float worldAngle = skullOrbitCurvature < 0.0001 ? ribbonPosition.x : atan(curvedPosition.x, curvedPosition.y) / skullOrbitCurvature;
        float orbitAngle = worldAngle - skullOrbitPhase;
        float orbitCard = floor(orbitAngle / orbitPitch + 0.5);
        for (int neighbor = -1; neighbor <= 1; neighbor++) {
          float cardCenter = (orbitCard + float(neighbor)) * orbitPitch;
          float angle = clamp(orbitAngle, cardCenter - orbitHalfArc, cardCenter + orbitHalfArc);
          float travel = mod(${(Math.sign(C.SPEED) || -1).toFixed(1)} * (angle + skullOrbitPhase - ${C.ENTRANCE_ORIGIN}) + ${Math.PI * 4}, ${Math.PI * 2});
          float neighborWeight = 1.0 - smoothstep(orbitPitch * 0.75, orbitPitch * 1.5, abs(orbitAngle - cardCenter));
          float emerged = step(travel, skullOrbitReveal * ${Math.PI * 2}) * neighborWeight;
          float theta = angle + skullOrbitPhase;
          float edgeVisibility = 1.0 - (1.0 - skullOrbitCurvature) * smoothstep(${CONFIG.heroAssembly.EDGE_FADE_START * Math.PI}, ${Math.PI}, abs(theta));
          emerged *= edgeVisibility;
          float halfAngleSin = sin(theta * skullOrbitCurvature * 0.5);
          vec2 ribbonPoint = skullOrbitCurvature < 0.0001 ? vec2(theta, 1.0) : vec2(sin(theta * skullOrbitCurvature) / skullOrbitCurvature, 1.0 - 2.0 * halfAngleSin * halfAngleSin / skullOrbitCurvature);
          vec3 cardPoint = vec3(phaseCos * ribbonPoint.x - phaseSin * ribbonPoint.y, clamp(vSkullOrbitPosition.y, -orbitHalfHeight, orbitHalfHeight), phaseSin * ribbonPoint.x + phaseCos * ribbonPoint.y);
          vec3 toCard = cardPoint - vSkullOrbitPosition;
          float facing = max(dot(orbitNormal, normalize(toCard + vec3(0.00001))), 0.0);
          float proximity = exp(-length(toCard) / ${C.OCCLUSION_REACH});
          orbitOcclusion = max(orbitOcclusion, emerged * proximity * facing);
          for (int edge = 0; edge < 2; edge++) {
            vec3 edgePoint = vec3(cardPoint.x, mix(-orbitHalfHeight, orbitHalfHeight, float(edge)), cardPoint.z);
            vec3 toEdge = edgePoint - vSkullOrbitPosition;
            float distanceToEdge = length(toEdge);
            float incidence = max(dot(orbitNormal, normalize(toEdge + vec3(0.00001))), 0.0);
            vec3 tint = mix(vec3(${C.LIGHT_COLOR_BOTTOM.join(", ")}), vec3(${C.LIGHT_COLOR_TOP.join(", ")}), float(edge));
            tint = mix(tint, mix(vec3(${C.HUD.SECONDARY_LINEAR.join(", ")}), vec3(${C.HUD.PRIMARY_LINEAR.join(", ")}), float(edge)), skullOrbitHud);
            orbitEmission += tint * emerged * incidence * exp(-distanceToEdge / ${C.LIGHT_REACH});
          }
        }
        outgoingLight *= 1.0 - orbitOcclusion * skullOrbitLight.z * skullOrbitLight.x;
        outgoingLight += orbitEmission / 6.0 * skullOrbitLight.y * skullOrbitLight.x;
      }
      if (skullBackground > 0.0) {
        vec3 backdrop = themeSweptColor(vSkullClip.xy / vSkullClip.w * 0.5 + 0.5);
        vec3 detail = min(outgoingLight, vec3(1.0));
        float contrast = mix(${CONFIG.heroAssembly.BACKGROUND_CONTRAST}, ${CONFIG.heroAssembly.LIGHT_BACKGROUND_CONTRAST}, backdrop.g);
        vec3 muted = mix(backdrop, detail, contrast);
        outgoingLight = mix(outgoingLight, muted, skullBackground);
      }
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => `${cacheKey.call(material)}:skull-orbit-light-v7`;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = cacheKey;
    material.needsUpdate = true;
  };
}
