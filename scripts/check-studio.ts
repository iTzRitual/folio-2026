import assert from "node:assert/strict";
import {
  Camera, DataTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, Vector3,
  ShaderLib, ShaderMaterial, Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { crtBounce } from "@/components/Workstation/crtLight";
import { sunlightProjection } from "@/components/Workstation/sunshaft";
import { CONFIG } from "@/config/constants";
import { finishStudio } from "@/components/Workstation/studioSurfaces";

const room = new Group();
const windowFrame = new Group();
windowFrame.name = "Window";
const valley = { value: new Texture() };
const sky = new Mesh(undefined, new ShaderMaterial({ uniforms: { valley } }));
sky.name = "WindowLandscape";
windowFrame.add(sky);
const desk = new MeshStandardMaterial({ name: "Desk | satin carbon laminate" });
const timber = new MeshStandardMaterial({ name: "Reference walnut veneer" });
const mapped = new MeshStandardMaterial({ name: "Terracotta", normalMap: new Texture() });
const glass = new MeshStandardMaterial({ transparent: true });
const cv = new MeshBasicMaterial();
const hooks = [desk, timber, mapped, glass, cv].map(m => [m, m.onBeforeCompile, m.customProgramCacheKey] as const);
room.add(windowFrame, new Mesh(undefined, [desk, timber, desk, mapped, glass, cv]));
const original = mapped.normalMap;
const restore = finishStudio(room);
const tile = desk.normalMap;
assert.ok(tile instanceof DataTexture);
assert.equal(tile, timber.normalMap);
assert.equal(tile.wrapS, RepeatWrapping);
assert.equal(tile.wrapT, RepeatWrapping);
assert.ok(tile.generateMipmaps);
assert.equal(mapped.normalMap, original);
assert.equal(glass.onBeforeCompile, hooks[3][1]);
assert.equal(cv.onBeforeCompile, hooks[4][1]);
assert.notEqual(desk.customProgramCacheKey(), timber.customProgramCacheKey());
const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
desk.onBeforeCompile(shader, {} as WebGLRenderer);
assert.equal(shader.uniforms.landscapeMap, valley);
assert.match(shader.fragmentShader, /ACESFilmicToneMapping/);
assert.match(shader.fragmentShader, /textureLod\(landscapeMap/);
assert.match(shader.fragmentShader, /texture2D\(normalMap/);
assert.match(shader.vertexShader, /vNormalMapUv = \(position.xz/);
let disposals = 0;
tile.addEventListener("dispose", () => { disposals++; });
restore();
assert.equal(disposals, 1);
assert.equal(desk.normalMap, null);
assert.equal(timber.normalMap, null);
for (const [material, compile, key] of hooks) {
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.customProgramCacheKey, key);
}
const unmount = finishStudio(room);
const repeat = (desk as MeshStandardMaterial).normalMap;
assert.ok(repeat instanceof DataTexture);
assert.deepEqual(repeat.image.data, tile.image.data);
unmount();
const bounce = crtBounce();
const desktop = new Texture();
const camera = new Camera();
camera.position.set(1, 2, 4);
camera.updateMatrixWorld();
room.position.set(1, 2, 0);
room.scale.setScalar(2);
const program = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
bounce.apply(program);
bounce.update(camera, room, 4, desktop, "night");
assert.equal(program.uniforms.crtLightMap.value, desktop);
assert.equal(program.uniforms.crtGain.value, CONFIG.workstation.CRT_LIGHT.gain.night);
assert.equal(program.uniforms.viewToCRT.value.elements[14], .5);
bounce.update(camera, room, 4, desktop, "day");
assert.equal(program.uniforms.crtGain.value, CONFIG.workstation.CRT_LIGHT.gain.day);
const projection = sunlightProjection();
const { travel, halfSize, centerY, range } = CONFIG.workstation.SUNSET;
for (const depth of [0, range * .5, range]) {
  const x = travel[0] * depth;
  const y = centerY + travel[1] * depth;
  const center = new Vector3(x, y, depth).applyMatrix4(projection);
  const corner = new Vector3(x + halfSize[0], y - halfSize[1], depth).applyMatrix4(projection);
  assert.ok(Math.hypot(center.x, center.y, center.z - (2 * depth / range - 1)) < 1e-6);
  assert.ok(Math.hypot(corner.x - 1, corner.y + 1) < 1e-6);
}
console.log("Studio sunlight, screen illumination, materials and cleanup passed");
