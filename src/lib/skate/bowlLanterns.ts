import { Mesh, MeshStandardMaterial, Vector3, type Color, type Object3D, type Uniform } from "three";
import { BOWL_LIGHTING as light } from "@/config/bowlLighting";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { H, X, Z } from "./klodzkoPlan";

export const bowlLanterns = light.stations.map(({ x, z, mount, target, power, range, spread }) => {
  const yaw = Math.atan2(z - target[2], target[0] - x);
  const lens = new Vector3(x + Math.cos(yaw) * light.reach, light.height, z - Math.sin(yaw) * light.reach);
  const aim = new Vector3(...target).sub(lens).normalize();
  return { x, z, mount, yaw, lens, aim, power, range, spread };
});

export const bowlOrigin = new Vector3(X(0), H(bowl.deck), Z(0));

const varyings = "varying vec3 vBowlPoint; varying vec3 vBowlNormal;\n";
const vertex = `
  #include <begin_vertex>
  vBowlPoint = (position - vec3(${bowlOrigin.toArray()})) / ${H(1)};
  vBowlNormal = normal;
`;
const beam = `
  uniform vec3 bowlRadiance;
  float bowlBeam(vec3 offset, vec3 axis, vec3 surface, float power, float radius2, float cutoff) {
    float d2 = dot(offset, offset);
    if (d2 >= radius2) return 0.;
    vec3 ray = offset * inversesqrt(max(d2, .001));
    float cone = smoothstep(cutoff, 1., dot(axis, ray));
    float facing = max(0., dot(surface, -ray));
    float ratio = d2 / radius2;
    float edge = 1. - ratio * ratio;
    return power * mix(${light.spill}, 1., cone) * facing * edge * edge / (d2 + ${light.softness.toFixed(2)});
  }
`;
const irradiance = bowlLanterns.map(({ lens, aim, power, range, spread }) =>
  `bowlBeam(vBowlPoint - vec3(${lens.toArray()}), vec3(${aim.toArray()}), bowlNormal,
    ${power.toFixed(2)}, ${(range * range).toFixed(2)}, ${Math.cos(spread)})`
).join(" + ");

const fragment = `
  #include <lights_fragment_end>
  vec3 bowlNormal = normalize(vBowlNormal);
  float bowlLight = ${irradiance};
  reflectedLight.directDiffuse += diffuseColor.rgb * bowlRadiance * (bowlLight * RECIPROCAL_PI);
`;

export function lightBowl(park: Object3D, radiance: Uniform<Color>) {
  const restore = new Map<MeshStandardMaterial, () => void>();
  park.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.geometry.boundingBox || mesh.geometry.boundingBox.min.x > X(bowl.join)) return;
    const { material } = mesh;
    if (!(material instanceof MeshStandardMaterial) || !material.vertexColors || restore.has(material)) return;
    const original = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey;
    const key = material.customProgramCacheKey() + varyings + vertex + beam + fragment;
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      shader.uniforms.bowlRadiance = radiance;
      shader.vertexShader = varyings + shader.vertexShader.replace("#include <begin_vertex>", vertex);
      shader.fragmentShader = varyings + beam + shader.fragmentShader.replace("#include <lights_fragment_end>", fragment);
    };
    material.needsUpdate = true;
    restore.set(material, () => {
      material.onBeforeCompile = original;
      material.customProgramCacheKey = previousKey;
      material.needsUpdate = true;
    });
  });
  return () => restore.forEach(release => release());
}
