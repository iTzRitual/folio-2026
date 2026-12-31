import { Mesh, MeshStandardMaterial, type Object3D, type Texture } from "three";
import { CONFIG } from "@/config/constants";

const artwork = `
  vec2 mat = vMapUv;
  vec2 uvLeft = (vec2(129.5, 128.0) + mat * 119.5) / vec2(400., 259.);
  vec2 uvRight = (vec2(263.5, 129.0) + mat * 121.5) / vec2(400., 259.);
  vec3 leftPrint = texture2D(map, vec2(uvLeft.x, 1. - uvLeft.y)).rgb;
  vec3 rightPrint = texture2D(map, vec2(uvRight.x, 1. - uvRight.y)).rgb;
  float splice = max(smoothstep(.012, .073, mat.x), smoothstep(.60, .65, mat.y));
  vec3 ink = mix(leftPrint, rightPrint, splice);
  diffuseColor.rgb = mix(ink, diffuseColor.rgb, smoothstep(.958, .998, length(mat)));
`;

export function mountSlipmat(felt: Mesh, brand: Object3D | undefined, print: Texture) {
  const original = felt.material;
  if (!(original instanceof MeshStandardMaterial)) return;
  const mat = original.clone();
  mat.map = print;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>",
      "vMapUv = position.xz / " + CONFIG.workstation.VINYL.RADIUS + ";");
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>",artwork);
  };
  mat.customProgramCacheKey = () => "technics-slipmat";
  const visible = brand?.visible;
  if (brand) brand.visible = false;
  felt.material = mat;
  return () => {
    if (brand) brand.visible = !!visible;
    felt.material = original;
    felt.rotation.y = 0;
    mat.dispose();
  };
}
