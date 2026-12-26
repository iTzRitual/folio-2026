import { Mesh, MeshStandardMaterial, Vector3, type Group, type Object3D, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { studioGrain } from "@/lib/studioGrain";
import { windowReflection } from "./windowReflection";

const settings = CONFIG.workstation.SURFACES;
const coordinates = {
  plaster: "abs(normal.x) > .8 ? position.zy : position.xy",
  laminate: "position.xz + position.y * vec2(.5, .76)",
  graphite: "position.xy + position.z * vec2(.65, -.73)",
  walnut: "uv",
  terracotta: "uv",
};
type Finish = keyof typeof coordinates;

function finish(mesh: Mesh, material: MeshStandardMaterial): Finish | undefined {
  if (material.normalMap || material.bumpMap) return;
  if (mesh.parent?.name === "RearWallOpening") return "plaster";
  switch (material.name) {
    case "Desk | satin carbon laminate": return "laminate";
    case "Graphite | molded enclosure": return "graphite";
    case "Reference walnut veneer": return "walnut";
    case "Terracotta": return "terracotta";
  }
}

const film = `
  gl_FragColor.rgb = mix(gl_FragColor.rgb,
    ACESFilmicToneMapping(gl_FragColor.rgb * ${settings.exposure}), ${settings.filmic});
`;

function acrylicCover(shader: WebGLProgramParametersWithUniforms, mesh: Mesh) {
  const { geometry } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const half = geometry.boundingBox!.getSize(new Vector3()).multiplyScalar(.5);
  const center = geometry.boundingBox!.getCenter(new Vector3());
  shader.uniforms.shellHalf = { value: half };
  shader.uniforms.shellCenter = { value: center };
  shader.vertexShader = "varying vec3 vShell;\n" + shader.vertexShader.replace("#include <begin_vertex>",
    "#include <begin_vertex>\nvShell = position;");
  shader.fragmentShader = `
    varying vec3 vShell;
    uniform vec3 shellCenter;
    uniform vec3 shellHalf;
    ${shader.fragmentShader.replace("#include <tonemapping_fragment>", `
      vec3 d = abs(shellHalf - abs(vShell - shellCenter));
      float seam = min(max(d.x, d.y), min(max(d.y, d.z), max(d.x, d.z)));
      float border = 1. - smoothstep(.0, ${settings.acrylic.seam} + fwidth(seam), seam);
      float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
      float glint = smoothstep(.3, 1.8, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
      gl_FragColor.a += edge * ${settings.acrylic.edge} + glint * ${settings.acrylic.glint} + border * ${settings.acrylic.thickness};
      gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb) + vec3(.04, .055, .061) * border;
    `)}`;
}

function backlight(leaf: boolean) {
  return `
    #if NUM_POINT_LIGHTS > 0
      float grazing = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
      IncidentLight edgeLight;
      for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
        getPointLightInfo(pointLights[i], -vViewPosition, edgeLight);
        float incidence = dot(normal, edgeLight.direction);
        vec3 radiance = edgeLight.color / (vec3(1.) + edgeLight.color);
        outgoingLight += radiance * grazing * smoothstep(-.35, .9, incidence) * ${settings.rim};
        ${leaf ? `outgoingLight += radiance * diffuseColor.rgb * vec3(1.35, 1.17, .65)
          * smoothstep(-.12, .95, -incidence) * ${settings.transmission};` : ""}
      }
    #endif
  `;
}

type Lighting = (shader: WebGLProgramParametersWithUniforms) => void;

function shade(room: Group, mesh: Mesh, material: MeshStandardMaterial, map: Texture, light?: Lighting) {
  const type = finish(mesh, material);
  const reflection = type === "laminate" || type === "walnut" ? windowReflection(room, mesh) : null;
  const acrylic = mesh.name === "DustCover_AcrylicShell";
  const leaf = material.name === "Foliage";
  const rim = leaf || type === "graphite" || material.name === "AT | satin black chassis";
  const original = material.onBeforeCompile;
  const normalMap = material.normalMap;
  const previousKey = material.customProgramCacheKey;
  const key = [material.customProgramCacheKey(), "studio", type, rim, leaf, acrylic, !!reflection, !!light].join(":");
  if (type) material.normalMap = map;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = function (shader, renderer) {
    original.call(this, shader, renderer);
    shader.fragmentShader = `#define STUDIO_ROOM
      #ifndef TONE_MAPPING
      #include <tonemapping_pars_fragment>
      #endif
      ${shader.fragmentShader}`;
    if (acrylic) acrylicCover(shader, mesh);
    else shader.fragmentShader = shader.fragmentShader.replace("#include <tonemapping_fragment>", film);
    reflection?.(shader);
    light?.(shader);
    if (rim) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
      `${backlight(leaf)}\n#include <opaque_fragment>`);
    if (!type) return;
    const { repeat, bump, contrast, roughness } = settings[type];
    shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `
      #include <uv_vertex>
      vNormalMapUv = (${coordinates[type]}) * vec2(${repeat.join(", ")});
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `
      vec4 grain = texture2D(normalMap, vNormalMapUv) - .5;
      normal = normalize(tbn * vec3(grain.rg * ${bump * 2}, 1.));
      roughnessFactor = clamp(roughnessFactor + grain.a * ${roughness}, .06, 1.);
      diffuseColor.rgb *= 1. + grain.b * ${contrast};
    `);
  };
  material.needsUpdate = true;
  return () => {
    material.normalMap = normalMap;
    material.onBeforeCompile = original;
    material.customProgramCacheKey = previousKey;
    material.needsUpdate = true;
  };
}

export function finishStudio(room: Group, light?: Lighting) {
  const map = studioGrain();
  const materials = new Map<MeshStandardMaterial, () => void>();
  function add(root: Object3D) {
    const added: MeshStandardMaterial[] = [];
    root.updateWorldMatrix(true, true);
    root.traverse(object => {
      if (!(object instanceof Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!(material instanceof MeshStandardMaterial) || !material.toneMapped || materials.has(material)) continue;
        if (material.transparent && material.name !== "AT | clear gray acrylic") continue;
        materials.set(material, shade(room, object, material, map, light));
        added.push(material);
      }
    });
    return () => {
      for (const material of added) {
        materials.get(material)?.();
        materials.delete(material);
      }
    };
  }
  add(room);
  return {
    room,
    add,
    dispose() {
      for (const restore of materials.values()) restore();
      materials.clear();
      map.dispose();
    },
  };
}
