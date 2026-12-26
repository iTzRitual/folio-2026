import { MeshStandardMaterial } from "three";
import { CONFIG } from "@/config/constants";

const { skin, knit, screen } = CONFIG.workstation.GRIP_FINISH;
const phone = CONFIG.mobile.PHONE;

const screenLight = `
  vec2 panel = vec2(${phone.DISPLAY_WIDTH / 2}, ${phone.DISPLAY_HEIGHT / 2});
  vec3 emitter = vec3(clamp(transformed.xy, -panel, panel), 0.);
  vec3 ray = emitter - transformed;
  float distanceToScreen = max(length(ray), .001);
  float facing = dot(normalize(objectNormal), ray / distanceToScreen);
  float front = smoothstep(-8., 4., transformed.z);
  vScreenLight = (1. - smoothstep(0., ${screen.reach.toFixed(1)}, distanceToScreen))
    * front * smoothstep(-.55, .8, facing);
`;

const scattering = `
  #if NUM_POINT_LIGHTS > 0
    IncidentLight source;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], -vViewPosition, source);
      float incidence = dot(normal, source.direction);
      float wrap = max(0., 1. - abs(incidence) * 1.7);
      outgoingLight += diffuseColor.rgb * source.color * vec3(1., .48, .32)
        * wrap * (1. - cloth) * ${skin.scatter};
    }
  #endif
`;

export function gripMaterial(subject: "paper" | "phone") {
  const handheld = subject === "phone";
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: skin.roughness });
  const varyings = `varying vec3 vRest;
    ${handheld ? "varying float vScreenLight;" : ""}`;
  material.customProgramCacheKey = () => `grip:${subject}`;
  material.onBeforeCompile = shader => {
    shader.vertexShader = varyings + "\n" + shader.vertexShader.replace("#include <morphtarget_vertex>", `
      #include <morphtarget_vertex>
      vRest = position;
      ${handheld ? screenLight : ""}
    `);
    shader.fragmentShader = `
      #define HAND_GRIP
      ${varyings}
      float grain(vec3 p) {
        vec3 q = fract(floor(p) * vec3(.169, .131, .117));
        q += dot(q.yzx, q + 21.3);
        return fract(q.x * (q.y + q.z)) - .5;
      }
    ` + shader.fragmentShader
      .replace("#include <color_fragment>", `
        float cloth = 1. - step(.25, vColor.a);
        float detail = 1. - smoothstep(.3, 1.28, length(fwidth(vRest)));
        diffuseColor.rgb *= vColor.rgb * (1. + grain(vRest * 1.8) * detail * mix(${skin.grain}, ${knit.grain}, cloth));
      `)
      .replace("#include <roughnessmap_fragment>", `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, ${knit.roughness}, cloth);
      `)
      .replace("#include <opaque_fragment>", `
        ${scattering}
        ${handheld ? `outgoingLight += diffuseColor.rgb * vec3(${screen.tint.join(", ")}) * vScreenLight;` : ""}
        #ifdef STUDIO_ROOM
          outgoingLight *= mix(vec3(${skin.response.join(", ")}), vec3(${knit.response}), cloth);
        #endif
        #include <opaque_fragment>
      `);
  };
  return material;
}
