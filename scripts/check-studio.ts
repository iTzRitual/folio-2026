import assert from "node:assert/strict";
import {
  DataTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping,
  ShaderLib, ShaderMaterial, Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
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
console.log("Studio finishes, reflection, material isolation and cleanup passed");
