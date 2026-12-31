import {
  MeshStandardMaterial, RingGeometry, Texture, Vector3, Vector4, type Object3D,
} from "three";
import { CONFIG } from "@/config/constants";
import { recordSurface, stockNumber, waxUniforms } from "@/lib/vinylStock";
import type { RecordPrint } from "@/lib/recordPlayer";

const record = CONFIG.workstation.VINYL;
const radius = record.RADIUS;
const center = record.CENTER;

const vertex = `
  varying vec2 vRecord;
  varying vec3 vRadius;
`;

const surface = `
  float r = length(vRecord);
  vec4 profile = texture2D(grooves, vec2(r, 0.5));
  float width = max(fwidth(r) * 0.5, 0.0001);
  float paper = 1.0 - smoothstep(labelRadius - width, labelRadius + width, r);
  if (stock > 7.5) paper = 0.;
  vec2 scan = vec2(0.5) + .5 * vRecord / labelRadius;
  vec3 printColor = texture2D(map, scan).rgb;
  float grain = profile.r;
  vec3 lacquer = vec3(0.008, 0.009, 0.013) * (0.44 + grain + profile.a * 0.58);
  vec4 body = resin(vRecord,r,profile.a,(grain-.5)*.045,0.,vec3(.055,.058,.068));
  if (stock > .5) lacquer = sRGBTransferEOTF(vec4(body.rgb,1.)).rgb;
  diffuseColor.a = mix(body.a,1.,paper);
  diffuseColor.rgb = mix(lacquer, printColor * (0.78 + 0.24 * grain), paper);
`;

const gloss = `
  vec3 across = normalize(vRadius);
  vec3 tangentGroove = cross(normal, across);
  normal = normalize(normal + across * ((profile.b - 0.5) * 0.24));
  roughnessFactor = mix(profile.g, 0.76, paper);
`;

const glint = `
  float modulation = 0.30 + 0.63 * profile.a + 2.85 * (profile.g - 0.35) * profile.a;
  outgoingLight *= mix(modulation, 1.0, paper);
  #if NUM_POINT_LIGHTS > 0
    IncidentLight windowLight;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], -vViewPosition, windowLight);
      vec3 halfVector = normalize(windowLight.direction + normalize(vViewPosition));
      float angle = dot(tangentGroove, halfVector);
      float streak = exp(-angle * angle * 370.0);
      float bloom = exp(-angle * angle * 23.0);
      vec3 radiance = windowLight.color / (vec3(1.0) + windowLight.color);
      float intensity = (0.68 * streak + 0.15 * bloom) * (1.4 - 2.0 * profile.g) * (0.18 + 1.5 * grain);
      outgoingLight += radiance * intensity * profile.a * (1.0 - paper);
    }
  #endif
  vec2 arm = armLine.zw - armLine.xy;
  vec2 offset = vRecord - armLine.xy;
  float along = clamp(dot(offset, arm) / dot(arm, arm), 0.0, 1.0);
  float d = length(offset - arm * along);
  float occlusion = 0.36 * (1.0 - smoothstep(0.012, 0.070, d));
  occlusion += 0.48 * (1.0 - smoothstep(0.028, 0.10, length(offset - 0.055 * arm)));
  outgoingLight *= 1.0 - occlusion;
`;

export function createVinyl(label: Texture, grooves: Texture, print?: RecordPrint) {
  const geometry = new RingGeometry(record.HOLE_RADIUS, radius, record.SEGMENTS, 2);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const row = record.SEGMENTS + 1;
  for (let i = 0; i < row; i++) {
    const edge = 2 * row + i;
    const dx = position.getX(edge) / radius;
    const dy = position.getY(edge) / radius;
    const shoulder = radius - record.BEVEL;
    position.setXYZ(row + i, dx * shoulder, dy * shoulder, 0);
    position.setZ(edge, -record.THICKNESS);
    normal.setXYZ(edge, dx * .8, dy * .8, .6);
  }
  const armLine = new Vector4();
  const tip = new Vector3();
  label.anisotropy = 4;
  const fluid = print?.fluid;
  const ink = fluid?.texture ?? (print?.surface ? new Texture(print.surface) : null);
  if (ink && !fluid) {
    ink.anisotropy = 4;
    ink.needsUpdate = true;
  }
  const coating = waxUniforms(ink ?? label);
  coating.stock.value = stockNumber(print?.stock ?? "black");
  coating.variance.value = print?.number ?? 0;
  if (fluid) coating.liquidPose.value.set(print?.reverse ? -1 : 1, fluid.lag);
  const material = new MeshStandardMaterial({ map: label, name: "Pressed vinyl", transparent: coating.stock.value > 0 });
  material.customProgramCacheKey = () => "printed-record";
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,coating);
    shader.uniforms.grooves = { value: grooves };
    shader.uniforms.armLine = { value: armLine };
    shader.uniforms.labelRadius = { value: record.LABEL_RADIUS / radius };
    shader.vertexShader = vertex + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vRecord = position.xy / ${radius};
      vRadius = mat3(modelViewMatrix) * vec3(position.xy, 0.0);
    `);
    shader.fragmentShader = `${vertex}
      uniform sampler2D grooves;
      uniform vec4 armLine;
      uniform float labelRadius;
      ${recordSurface}
      ${shader.fragmentShader
        .replace("#include <map_fragment>", surface)
        .replace("#include <normal_fragment_maps>", gloss)
        .replace("#include <opaque_fragment>", glint + "\n#include <opaque_fragment>")}
    `;
  };

  function pose(disc: Object3D, arm: Object3D, rotation: number, felt?: Object3D) {
    disc.rotation.z = rotation;
    if (felt) felt.rotation.y = rotation;
    if (fluid) coating.liquidPose.value.y = fluid.lag;
    const offset = record.TIP_OFFSET;
    tip.set(offset.x, offset.y, offset.z).applyQuaternion(arm.quaternion).add(arm.position);
    const x = tip.x - center.x, y = center.z - tip.z;
    const u = arm.position.x - center.x, v = center.z - arm.position.z;
    const c = Math.cos(rotation) / radius, s = Math.sin(rotation) / radius;
    armLine.set(c * x + s * y, c * y - s * x, c * u + s * v, c * v - s * u);
  }

  return { geometry, material, pose, ink };
}
