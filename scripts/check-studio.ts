import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  Camera, DataTexture, Scene, Group, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PointLight, RepeatWrapping, Vector3, Vector4,
  BoxGeometry, PerspectiveCamera, ShaderLib, ShaderMaterial, Texture, WebGLRenderTarget,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { gripMaterial } from "@/components/Hands/material";
import { openingHandoff, openingPercentHold, openingProgress } from "@/components/FolioStudies/Entrance/progress";
import { typeset } from "@/components/FolioStudies/Entrance/signature";
import { numeral, wheelPose } from "@/components/FolioStudies/Entrance/wheelPose";
import { billboard, foilPose, followReflection, plate } from "@/components/FolioStudies/Foil/motion";
import { FOIL } from "@/config/studyFoil";
import { advanceSplit, counterPose, meterPose, powerPose, scanPosition, spacePose } from "@/components/FolioStudies/Power/motion";
import { ENTRANCE } from "@/config/studyEntrance";
import { first as givenName, spaceTitle } from "@/components/FolioStudies/Space/layout";
import { createArrival } from "@/components/FolioStudies/Space/arrival";
import { OFFSET } from "@/config/studyOffset";
import { SPACE } from "@/config/studySpace";
import { POWER } from "@/config/studyPower";
import { DOT } from "@/config/studyDot";
import { GLYPH_EM, positions } from "@/config/studyLetterforms";
import { dotPose } from "@/components/FolioStudies/Dot/motion";
import { composition as filmComposition, frameTime } from "@/components/FolioStudies/FilmType/motion";
import { FILM_TYPE } from "@/config/studyFilmType";
import { SIGNATURE } from "@/config/studySignature";
import { createPaperSurface } from "@/components/RecordContact/paper";
import { crtBounce } from "@/components/Workstation/crtLight";
import { applyDeskFinish } from "@/components/Workstation/deskFinishes";
import { subjectRoots, warmWorkstation } from "@/components/Workstation/prepareWorkstation";
import { createSunshaft, sunlightProjection, sunshaftUniforms } from "@/components/Workstation/sunshaft";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { finishStudio } from "@/components/Workstation/studioSurfaces";
import { mistBackground, mistRadiance, mistVisibility } from "@/lib/studioMist";
import { WorkstationRedraw } from "@/components/Workstation/WorkstationRedraw";
import { createMonitorState } from "@/lib/monitorState";

function assetFinish(file: string, name: string) {
  const glb = readFileSync(`public${file}`);
  const { materials } = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  const source = materials.find((m: { name: string }) => m.name === name);
  assert.ok(source, `${file} contains ${name}`);
  const material = new MeshPhysicalMaterial({ name, roughness: source.pbrMetallicRoughness.roughnessFactor });
  if (source.pbrMetallicRoughness.baseColorFactor) material.color.fromArray(source.pbrMetallicRoughness.baseColorFactor);
  material.emissiveIntensity = source.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
  material.clearcoat = source.extensions?.KHR_materials_clearcoat?.clearcoatFactor ?? 0;
  material.sheen = source.extensions?.KHR_materials_sheen ? 1 : 0;
  applyDeskFinish(material);
  return material;
}

const mouse = assetFinish(CONFIG.workstation.MOUSE_MODEL_URL, "Chalk white satin ABS");
const logo = assetFinish(CONFIG.workstation.MOUSE_MODEL_URL, "LIGHTSYNC blue");
const surface = assetFinish(CONFIG.workstation.MOUSE_PAD_MODEL_URL, "Hard polyethylene");
const ink = assetFinish(CONFIG.workstation.MOUSE_PAD_MODEL_URL, "SteelSeries white print");
assert.ok(.5 < mouse.roughness && mouse.roughness < surface.roughness && surface.roughness <= ink.roughness);
assert.ok(surface.color.r < ink.color.r && ink.color.r < mouse.color.r && mouse.color.r < .8);
assert.ok(logo.emissiveIntensity > 0 && logo.emissiveIntensity < 1);

for (const file of [CONFIG.workstation.HEADPHONES_MODEL_URL, CONFIG.mobile.DESK.HEADPHONES_URL]) {
  const band = assetFinish(file, "Soft black headband wrap");
  const pad = assetFinish(file, "Anthracite velour");
  assert.ok(0 < band.sheen && band.sheen < pad.sheen && pad.sheen < 1);
  assert.ok(band.sheenRoughness < pad.sheenRoughness);
  assert.ok(assetFinish(file, "Graphite anodized aluminium").roughness > .5);
}
const print = assetFinish(CONFIG.workstation.ENERGY_CAN_MODEL_URL, "Mango Loco | printed aluminium");
assert.ok(print.clearcoat > 0 && print.clearcoat < .7 && print.clearcoatRoughness > .21);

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
const surfaces = finishStudio(room);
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
const released: string[] = [];
desk.addEventListener("dispose", () => released.push("desk"));
glass.addEventListener("dispose", () => released.push("glass"));
let disposals = 0;
tile.addEventListener("dispose", () => { disposals++; });
surfaces.dispose();
assert.deepEqual(released, ["desk"]);
assert.equal(disposals, 1);
assert.equal(desk.normalMap, null);
assert.equal(timber.normalMap, null);
for (const [material, compile, key] of hooks) {
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.customProgramCacheKey, key);
}
const second = finishStudio(room);
const repeat = (desk as MeshStandardMaterial).normalMap;
assert.ok(repeat instanceof DataTexture);
assert.deepEqual(repeat.image.data, tile.image.data);
second.dispose();
assert.deepEqual(released, ["desk", "desk"]);
const bounce = crtBounce(-.28);
const desktop = new Texture();
const camera = new Camera();
camera.position.set(1, 2, 4);
camera.updateMatrixWorld();
room.position.set(1, 2, 0);
room.scale.setScalar(2);
const program = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
bounce.apply(program);
assert.equal(program.uniforms.crtDeskY.value, -.28);
bounce.update(camera, room, 4, desktop, "night");
assert.equal(program.uniforms.crtLightMap.value, desktop);
assert.equal(program.uniforms.crtGain.value, CONFIG.workstation.CRT_LIGHT.gain.night);
assert.equal(program.uniforms.viewToCRT.value.elements[14], .5);
bounce.update(camera, room, 4, desktop, "day");
assert.equal(program.uniforms.crtGain.value, CONFIG.workstation.CRT_LIGHT.gain.day);
const projection = sunlightProjection();
const { travel, halfSize, centerY, range } = CONFIG.workstation.SUNSET;
const renderer = {
  getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  setRenderTarget() {}, clearDepth() {}, render() {},
} as unknown as WebGLRenderer;
windowFrame.position.set(-1, .6, -.35);
const sideWall = new Group();
sideWall.name = "RightSideWall";
sideWall.position.x = CONFIG.workstation.RIGHT_WALL_X + CONFIG.workstation.WALL_SIZE.z / 2;
room.add(sideWall);
const sunlight = sunshaftUniforms();
const beam = createSunshaft(renderer, room, false, sunlight);
assert.ok(beam);
beam.apply(program);
assert(program.fragmentShader.includes(mistRadiance));
assert(program.fragmentShader.includes(mistVisibility));
assert(mistBackground.fragmentShader.includes(mistRadiance));
assert.match(program.fragmentShader, /mistColor\(direction\)[\s\S]*#include <colorspace_fragment>/);
const paperHand = gripMaterial("paper");
const phoneHand = gripMaterial("phone");
const hands = new Group();
const paperModel = new Mesh(undefined, paperHand);
hands.add(paperModel);
const studio = finishStudio(hands, shader => {
  bounce.apply(shader);
  beam.apply(shader);
});
const originalPhoneKey = phoneHand.customProgramCacheKey();
const phoneModel = new Mesh(undefined, phoneHand);
hands.add(phoneModel);
const light = new PointLight();
const disabled = new Group();
disabled.visible = false;
disabled.add(new PointLight());
const lighting = new Group().add(light, disabled, new Mesh());
hands.visible = false;
assert.deepEqual(subjectRoots(lighting, paperModel), [paperModel, light]);
assert.deepEqual(subjectRoots(lighting, hands), [paperModel, phoneModel, light]);
assert.equal(hands.visible, false);
assert.equal(phoneModel.parent, hands);
assert.equal(light.parent, lighting);
{
  const room = new Group();
  const mesh = new Mesh();
  for (let i = 0; i <= CONFIG.workstation.WARMUP_BATCH_SIZE; i++) room.add(mesh.clone());
  const pending = new Map<number, () => void>();
  let id = 0;
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    setTimeout(callback: () => void) { pending.set(++id, callback); return id; },
    clearTimeout(key: number) { pending.delete(key); },
  } });
  const commands: string[] = [];
  let target: WebGLRenderTarget | null = null;
  const cached = {};
  const programs: { program?: object }[] = [{ program: cached }];
  let parallel = false;
  let ready = false;
  const gl = {
    info: { programs },
    getContext: () => ({
      isContextLost: () => false,
      getExtension: () => parallel ? { COMPLETION_STATUS_KHR: 0x91b1 } : null,
      getProgramParameter(program: object, key: number) {
        assert(program && program !== cached);
        assert.equal(key, 0x91b1);
        commands.push("poll");
        return ready;
      },
    }),
    getRenderTarget: () => target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget(next: WebGLRenderTarget | null) { target = next; },
    compile() {
      commands.push("compile");
      programs.push({ program: {} });
    },
    render(scene: Scene) {
      assert(target);
      assert(scene.children.every(child => !child.frustumCulled));
      commands.push("draw");
    },
  } as unknown as WebGLRenderer;
  const tick = () => {
    const [key, call] = [...pending][0];
    pending.delete(key);
    call();
    assert.equal(target, null);
    assert(room.children.every(child => child.frustumCulled));
  };
  const prepare = () => warmWorkstation({
    surface: room, camera: new Camera(), gl, world: new Scene(),
    progress: value => commands.push(String(value)),
    complete: () => commands.push("complete"),
  });
  try {
    const cancel = prepare();
    tick();
    assert.deepEqual(commands, ["compile", "compile"]);
    cancel();
    assert.equal(pending.size, 0);
    commands.length = 0;
    prepare();
    while (pending.size) tick();
    assert.deepEqual(commands, ["compile", "compile", "draw", "0.5", "draw", "1", "complete"]);
    parallel = true;
    commands.length = 0;
    const stop = prepare();
    tick();
    tick();
    assert.deepEqual(commands, ["compile", "compile", "poll"]);
    stop();
    assert.equal(pending.size, 0);
    commands.length = 0;
    prepare();
    tick();
    programs.at(-1)!.program = undefined;
    tick();
    assert.deepEqual(commands, ["compile", "compile", "poll"]);
    ready = true;
    while (pending.size) tick();
    assert.deepEqual(commands, ["compile", "compile", "poll", "poll", "draw", "0.5", "draw", "1", "complete"]);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
}

const releasePhone = studio.add(phoneModel);
const releaseDuplicate = studio.add(phoneModel);
releaseDuplicate();
assert.notEqual(paperHand.customProgramCacheKey(), phoneHand.customProgramCacheKey());
for (const material of [paperHand, phoneHand]) {
  const grip = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(grip, renderer);
  assert.equal(grip.uniforms.viewToWindow, program.uniforms.viewToWindow);
  assert.equal(grip.uniforms.crtLightMap, program.uniforms.crtLightMap);
  assert.match(grip.fragmentShader, /#define STUDIO_ROOM/);
  assert.match(grip.fragmentShader, /#define HAND_GRIP/);
  assert.match(grip.vertexShader, /#include <morphnormal_vertex>/);
  assert.match(grip.vertexShader, /^[ \t]*#define STANDARD\b/m);
  assert.match(grip.fragmentShader, /vColor\.a/);
  assert.equal(grip.fragmentShader.includes("vScreenLight"), material === phoneHand);
}
releasePhone();
assert.equal(phoneHand.customProgramCacheKey(), originalPhoneKey);
const detached = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
phoneHand.onBeforeCompile(detached, renderer);
assert.doesNotMatch(detached.fragmentShader, /#define STUDIO_ROOM|crtLightMap|duskDepth/);
assert.match(detached.vertexShader, /vScreenLight/);
const stock = new Texture();
const pageInk = new Texture();
const page = createPaperSurface(stock, pageInk);
const sheet = new Mesh(page.mesh.geometry, page.mesh.material);
const releaseSheet = studio.add(sheet);
const sheetShader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
sheet.material.onBeforeCompile(sheetShader, renderer);
assert.equal(sheetShader.uniforms.viewToWindow, program.uniforms.viewToWindow);
assert.equal(sheetShader.uniforms.crtLightMap, program.uniforms.crtLightMap);
assert.match(sheetShader.vertexShader, /cross\(dx, dy\)/);
assert.match(sheetShader.fragmentShader, /ACESFilmicToneMapping[\s\S]*sheetColor, reading/);
for (const lift of [0, .35, 1, .6, 0, 1]) {
  page.update(lift, 1 / 60, true, 16 / 9, lift);
  assert.equal(sheetShader.uniforms.reading.value, MathUtils.smootherstep(lift, CONFIG.workstation.PAPER.READ_LIGHT, 1));
}
releaseSheet();
page.dispose();
stock.dispose();
pageInk.dispose();
studio.dispose();
paperHand.dispose();
phoneHand.dispose();
const point = new Vector4(.5, .25, -.2, 1);
const world = point.clone().applyMatrix4(room.matrixWorld);
const inWindow = world.clone().applyMatrix4(windowFrame.matrixWorld.clone().invert());
for (const view of [camera, new Camera()]) {
  view.position.add(new Vector3(-.15, .16, 0));
  view.lookAt(.2, .5, 0);
  view.updateMatrixWorld();
  beam.update(view, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y);
  bounce.update(view, room, 4, desktop, "night");
  const fragment = world.clone().applyMatrix4(view.matrixWorldInverse);
  const projected = fragment.clone().applyMatrix4(program.uniforms.viewToWindow.value);
  const panel = fragment.clone().applyMatrix4(program.uniforms.viewToCRT.value).multiplyScalar(4);
  assert.ok(projected.sub(inWindow).length() < 1e-6);
  assert.ok(panel.sub(point).length() < 1e-6);
}
assert.equal(sunlight.wallExtension.value, 0);
assert.equal(sunlight.mistFrame.value.z, 0);
const wallX = sideWall.position.x;
sideWall.position.x += CONFIG.workstation.WALL_SIZE.z / 2;
beam.update(camera, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y);
assert(Math.abs(sunlight.mistFrame.value.z - .5) < 1e-6);
sideWall.position.x += .38;
beam.update(camera, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y);
assert.deepEqual(sunlight.mistFrame.value.toArray(), [windowFrame.position.x, windowFrame.position.z, 1, 0]);
beam.update(camera, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y, true);
assert.equal(sunlight.mistFrame.value.w, CONFIG.workstation.STUDIO_VOID.mist.opacity);
assert(sunlight.wallExtension.value >= sideWall.position.x - windowFrame.position.x
  - CONFIG.workstation.WALL_SIZE.z / 2 - CONFIG.workstation.STUDIO_VOID.sideStart - 1e-8);
sideWall.position.x = wallX;
beam.update(camera, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y);
assert.equal(sunlight.wallExtension.value, 0);
assert.equal(sunlight.mistFrame.value.z, 0);
assert.equal(sunlight.mistFrame.value.w, 0);
const originalDepth = program.uniforms.duskDepth.value;
beam.dispose();
assert.equal(program.uniforms.duskDepth.value, null);
const portraitBeam = createSunshaft(renderer, room, true, sunlight);
assert.ok(portraitBeam);
assert.ok(program.uniforms.duskDepth.value && program.uniforms.duskDepth.value !== originalDepth);
assert.equal(program.uniforms.duskTexel.value, 1 / CONFIG.workstation.SUNSET.mobileResolution);
camera.position.set(1, 2, 3);
camera.updateMatrixWorld();
portraitBeam.update(camera, DEBUG_DEFAULTS.lighting, CONFIG.workstation.WINDOW_POSITION.y);
const afterResize = world.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(program.uniforms.viewToWindow.value);
assert.ok(afterResize.sub(inWindow).length() < 1e-6);
portraitBeam.dispose();
for (const depth of [0, range * .5, range]) {
  const x = travel[0] * depth;
  const y = centerY + travel[1] * depth;
  const center = new Vector3(x, y, depth).applyMatrix4(projection);
  const corner = new Vector3(x + halfSize[0], y - halfSize[1], depth).applyMatrix4(projection);
  assert.ok(Math.hypot(center.x, center.y, center.z - (2 * depth / range - 1)) < 1e-6);
  assert.ok(Math.hypot(corner.x - 1, corner.y + 1) < 1e-6);
}
console.log("Studio sunlight, screen illumination, materials and cleanup passed");

function checkDeskRedraw() {
  const view = new PerspectiveCamera(50, 16 / 9, .1, 100);
  view.position.z = 3;
  const root = new Group();
  const windowFrame = new Group();
  windowFrame.name = "Window";
  windowFrame.position.set(-1.1, .6, 0);
  const lake = new Group();
  lake.name = "WindowLandscape";
  windowFrame.add(lake);
  const spindle = new Group();
  spindle.position.set(-1.5, -.6, 0);
  const vinyl = new Mesh();
  vinyl.name = "VinylRecord";
  spindle.add(vinyl);
  const outside = new Mesh(new BoxGeometry(.1, .1, .1), new MeshBasicMaterial());
  outside.position.x = 1;
  const inside = outside.clone();
  inside.position.copy(windowFrame.position);
  root.add(windowFrame, spindle, inside, outside);
  const dock = new Texture();
  const toolbar = new Texture();
  const monitor = createMonitorState();
  const buffer = new WebGLRenderTarget(1280, 720, { samples: 4 });
  buffer.scissor.set(4, 8, 320, 220);
  const redraw = new WorkstationRedraw();
  const strip = 212 / 1080;
  const checkDesktop = (ratio: number | null, texture = dock) => {
    redraw.prepare(root, texture, toolbar, monitor, strip);
    assert.equal(redraw.desktopUpdateRatio, ratio);
    redraw.invalidate();
    assert.equal(redraw.desktopUpdateRatio, null);
  };
  checkDesktop(1);
  dock.needsUpdate = true;
  checkDesktop(strip);
  toolbar.needsUpdate = dock.needsUpdate = true;
  checkDesktop(1);
  monitor.brightness += .1;
  dock.needsUpdate = true;
  checkDesktop(1);
  root.visible = false;
  dock.needsUpdate = true;
  checkDesktop(null);
  root.visible = true;
  checkDesktop(1, new Texture());
  let partial = false;
  let reuse = false;
  function draw() {
    partial = buffer.scissorTest;
    assert.ok(inside.visible && vinyl.visible);
    assert.equal(outside.visible, !partial);
    if (!partial) return;
    const { x, y, z, w } = buffer.scissor;
    assert.ok(x >= 0 && y >= 0 && x + z < buffer.width && y + w <= buffer.height);
    for (const point of [spindle.position, windowFrame.position]) {
      const p = point.clone().project(view);
      const u = (1 + p.x) * buffer.width / 2, v = (1 + p.y) * buffer.height / 2;
      assert.ok(x < u && u < x + z && y < v && v < y + w);
    }
  }
  const frame = (prepare = true, render = draw, delta = 1 / 60) => {
    view.updateMatrixWorld();
    vinyl.rotation.z += .06;
    const before = buffer.scissor.clone();
    if (prepare) redraw.prepare(root, dock, toolbar, monitor);
    reuse = redraw.canReuseScreen(view);
    try {
      redraw.render({ inputBuffer: buffer, render }, view, delta);
    } finally {
      assert.ok(outside.visible && !buffer.scissorTest && before.equals(buffer.scissor));
    }
  };
  let inspections = 0;
  const traverse = root.traverseVisible.bind(root);
  root.traverseVisible = visit => {
    inspections++;
    traverse(visit);
  };
  const settle = () => {
    for (let i = 0; i < 60; i++) frame();
    assert.ok(partial && reuse, "Vinyl playback keeps the stationary desk and CRT light");
  };
  for (const move of [
    () => { view.position.x += .000001; },
    () => { view.rotation.y += .005; },
    () => { view.zoom += .03; view.updateProjectionMatrix(); },
    () => { dock.needsUpdate = true; },
    () => { toolbar.needsUpdate = true; },
    () => { monitor.brightness += .1; },
  ]) {
    settle();
    move();
    const before = inspections;
    frame();
    assert.ok(!partial && !reuse, "Camera and desktop changes refresh the CRT, its light and the room together");
    assert.equal(inspections, before, "A known full frame skips the redundant inspection of the room");
  }
  const previous = inspections;
  frame();
  assert.ok(inspections > previous, "The first stationary frame checks the room again");
  for (const move of [
    () => { buffer.setSize(1440, 810); },
    () => { outside.position.y += .1; },
    () => { outside.material.opacity = .5; },
    () => { root.add(new Group().add(new Mesh())); },
  ]) {
    settle();
    move();
    frame();
    assert.equal(partial, false, "The first changed frame must be complete");
  }
  settle();
  assert.ok(redraw.canRaiseQuality(performance.now()), "Full frames already meet the quality threshold");
  assert.throws(() => frame(true, () => { draw(); throw Error("Render failed"); }), /Render failed/);
  frame();
  assert.ok(!partial && !reuse, "An interrupted render must rebuild the room and CRT");
  settle();
  frame(false);
  assert.ok(!partial && !reuse, "Each frame requires a fresh idle signal");
  for (let i = 0; i < 30; i++) frame(true, draw, 1 / 30);
  for (let i = 0; i < 240; i++) frame();
  assert.ok(partial && !redraw.canRaiseQuality(performance.now()), "Cheap idle frames cannot mask a slow full scene");
  assert.ok(redraw.canRaiseQuality(performance.now() + CONFIG.performanceMonitor.DECLINE_COOLDOWN_MS));
  buffer.samples = 0;
  for (let i = 0; i < 60; i++) frame();
  assert.equal(partial, false, "SMAA keeps its full input");
  buffer.dispose();
}

checkDeskRedraw();
console.log("PASS: stationary desk redraw, immediate camera invalidation, CRT updates and render state restoration.");

for (const fps of [15, 30, 60, 120]) {
  const clock = openingProgress();
  const frame = 1000 / fps;
  assert.equal(clock.step(frame, false), 0);
  clock.advanceAssets(.68);
  const first = clock.step(frame, false);
  assert.ok(first > 0 && first < .68);
  clock.advanceAssets(.2);
  clock.advanceAssets(Infinity);
  clock.advanceWorkstation(.99999);
  let last = first;
  for (let i = 0; i < fps * 5; i++) {
    const progress = clock.step(frame, true);
    assert.ok(progress >= last && progress < 1);
    last = progress;
  }
  clock.advanceWorkstation(1);
  clock.advanceWorkstation(0);
  for (let i = 0; i < fps; i++) clock.step(frame, true);
  assert.equal(clock.step(frame, true), 1);
  const cached = openingProgress();
  cached.advanceAssets(1);
  cached.advanceWorkstation(1);
  for (let i = 0; i < fps * 3; i++) assert.ok(cached.step(frame, false) < 1);
  for (let i = 0; i < fps; i++) cached.step(frame, true);
  assert.equal(cached.step(frame, true), 1);
}
console.log("PASS: entrance progress waits for both scene and workstation and remains monotonic across rates.");

for (const [width, height] of [[1152, 864], [1360, 850], [1920, 1080], [2560, 1080]]) {
  const layout = typeset(width, height);
  const { first, last, ink } = SIGNATURE.travel;
  const rest = wheelPose(layout, 1, 1);
  assert.equal(wheelPose(layout, 1, first[1]).first, rest.first);
  assert.equal(wheelPose(layout, 1, last[1]).last, rest.last);
  assert.ok(Math.max(first[1], last[1]) <= ink[0]);
  assert.equal(wheelPose(layout, 1, ink[0]).spread, 0);
  const dial = rest.height;
  for (let value = 0; value <= 100; value++) {
    for (let row = -2; row <= 2; row++) {
      const expected = value + row;
      const glyphs = [0, 1, 2].map(column => numeral(value, dial, column, row));
      if (expected < 0 || expected > 100) assert.ok(glyphs.every(g => g === null));
      else {
        assert.equal(glyphs.map(g => g?.char).join(""), String(expected).padStart(3, "0"));
        assert.ok(glyphs.every(g => g && (row === 0 ? g.opacity === 1 : g.opacity < .4)));
      }
    }
  }
}
console.log("PASS: the wheel displays consecutive values and transfers both words before fading.");

for (const [width, height] of [[1024, 840], [1024, 1024], [1360, 850], [1280, 720], [1680, 900], [1920, 1080], [3200, 1080]]) {
  const layout = typeset(width, height);
  const { exchange, columnWidth } = SIGNATURE.wheel;
  const values = (transform: string) => transform.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g)!.map(Number);
  const start = wheelPose(layout, 1, 0);
  const [origin, center] = values(start.dial);
  const [startX, startY] = values(start.zero.transform);
  assert.ok(Math.abs(startX - origin - columnWidth * start.height) < .001);
  assert.equal(startY, center);
  let prev = start.zero;
  for (let frame = 1; frame <= 128; frame++) {
    const t = frame / 200;
    const { zero, last } = wheelPose(layout, 1, t);
    const [left, baseline, scale] = values(last);
    const [x, y, sx, sy] = values(zero.transform);
    const size = scale * SIGNATURE.em;
    const pulse = sx * SIGNATURE.em * exchange.counter[0] / 2;
    const half = sy * SIGNATURE.em * exchange.counter[1] / 2;
    const vertical = y - half - baseline;
    assert.ok(y + half < height);
    assert.ok(Math.max(vertical, left + .0845 * size - x - pulse, x - pulse - left - .818 * size) > .04 * size);
    assert.ok(Math.max(vertical, left + 1.5145 * size - x - pulse) > .04 * size);
    assert.ok(zero.ink >= prev.ink && zero.opacityO <= prev.opacityO);
    if (t >= exchange.enter[1]) {
      assert.ok(Math.abs(x - left - 1.1665 * size) < .001);
      assert.ok(Math.abs(y - baseline + .24625 * size) < .001);
    }
    prev = zero;
  }
  assert.deepEqual([prev.ink, prev.opacity, prev.opacityO], [1, 0, 0]);
}
console.log("PASS: the last zero clears the M and k, then lands on the lowercase o.");

for (const [width, height] of [[1024, 730], [1152, 864], [1360, 850], [1920, 820], [2560, 1080], [3440, 1080]]) {
  const layout = typeset(width, height);
  const { first, last } = SIGNATURE.travel;
  const start = billboard(layout);
  assert.deepEqual(foilPose(layout, 0), start);
  assert.deepEqual(foilPose(layout, first[1]).first, layout.first);
  assert.deepEqual(foilPose(layout, last[1]).last, layout.last);
  const [, top, , upperHeight] = plate(start.first, FOIL.first);
  const [, below, , lowerHeight] = plate(start.last, FOIL.last);
  const firstBottom = start.first.y + start.first.size * (FOIL.first.height - FOIL.first.top);
  const lastTop = start.last.y - start.last.size * FOIL.last.top;
  assert.ok(top >= 0 && below + lowerHeight <= height);
  assert.ok(firstBottom <= top + upperHeight && top + upperHeight < lastTop && below <= lastTop);
  let prev = start;
  for (let frame = 0; frame <= 180; frame++) {
    const pose = foilPose(layout, frame / 180);
    const { first: a, last: b } = pose;
    assert.ok(a.size <= prev.first.size + 1e-8 && b.size <= prev.last.size + 1e-8);
    assert.ok(a.y + a.size * (FOIL.first.height - FOIL.first.top) < b.y - b.size * FOIL.last.top);
    for (const key of ["first", "last"] as const) {
      const { x, size } = pose[key];
      const left = x + size * FOIL[key].bearing;
      assert.ok(left > 0 && left + size * FOIL[key].width < width);
    }
    prev = pose;
  }
}
console.log("PASS: foil names stay separated and match both WebGL anchors before the handoff.");

for (const fps of [30, 60, 90, 144]) {
  const frame = 1000 / fps;
  let value = 0;
  for (let i = 0; i < fps * 3; i++) {
    const time = i === fps ? 220 : frame;
    const target = i < fps ? .22 : 1;
    const next = followReflection(value, target, time);
    assert.ok(next >= value && next <= 1);
    assert.ok(next - value <= Math.min(time, FOIL.stepMs) / FOIL.fullSweepMs + 1e-8);
    value = next;
  }
  assert.ok(value > .9999);
  assert.equal(followReflection(value, .2, frame), value);
}
console.log("PASS: reflection travel remains bounded through a stall and cannot reverse.");

for (const [width, height] of [[390, 844], [980, 768], [1360, 850], [1920, 820], [3440, 1080]]) {
  const layout = typeset(width, height);
  const start = meterPose(layout, 0);
  assert.ok(start.size * start.scale >= POWER.meter.minSize - 1e-8);
  assert.equal(start.right, (width - layout.width) / 2);
  assert.equal(start.roll, 0);
  assert.equal(start.spread, 0);
  assert.equal(start.opacity, 1);
  assert.ok(POWER.meter.roll[0] > 0);
  const hint = meterPose(layout, POWER.meter.handoff);
  assert.equal(hint.size, layout.width * OFFSET.hintSize);
  assert.equal(hint.scale, 1);
  assert.equal(hint.roll, 1);
  assert.equal(hint.spread, 1);
  assert.equal(hint.opacity, 1);
  assert.equal(meterPose(layout, SIGNATURE.travel.end).opacity, 0);
  let prev = start;
  for (let frame = 1; frame <= 120; frame++) {
    const pose = meterPose(layout, frame / 120);
    assert.ok(pose.spread >= pose.roll && pose.roll >= prev.roll);
    assert.ok(pose.scale <= prev.scale && pose.opacity <= prev.opacity);
    prev = pose;
  }
}
console.log("PASS: CRT percentage opens into the hero hint at the same right edge before transferring to WebGL.");

for (const height of [720, 900, 1080]) {
  const home = createArrival();
  const limit = height * 9;
  const near = height * .11;
  const rest = SPACE.arrival.idleMs + 1;
  const settle = (target: number, t: number, block = false) => home.settle(target, target, limit, height, t * rest, block);
  assert.equal(settle(near, 0), false);
  assert.equal(settle(near, 1), false);
  assert.equal(settle(height, 2), false);
  assert.equal(settle(near, 3), false);
  assert.equal(settle(near, 4), true);
  assert.equal(settle(near, 5), false);
  assert.equal(settle(limit - near, 6), false);
  assert.equal(settle(-near, 7), true);
  assert.equal(settle(near, 8), false);
  assert.equal(settle(near, 9, true), false);
  assert.equal(settle(near, 10), false);
  assert.equal(settle(near / 2, 11), false);
  assert.equal(settle(height / 3, 12), false);
  assert.equal(settle(height / 3, 13), false);
  assert.equal(home.wheel(height, -2 * height, limit, 0), -height);
  assert.equal(home.wheel(0, -near, limit, 10), 0);
  assert.equal(home.wheel(0, -height, limit, rest + 10), -height);
  assert.equal(home.wheel(limit - near, height, limit, rest + 20), height);
}
console.log("PASS: Returning to the glass hero catches wheel overshoot and settles near both sides of the page seam.");

for (const [width, height] of [[320, 640], [390, 844], [1360, 850], [1920, 1080], [3440, 1080]]) {
  const layout = typeset(width, height);
  const initial = counterPose(layout, 0, 0);
  const end = counterPose(layout, 1, 0);
  assert.ok(Math.abs(initial.anchor + end.anchor - width) < 1e-8);
  assert.equal(counterPose(layout, .5, 0).anchor, width / 2);
  assert.ok(initial.anchor > 0 && end.anchor < width);
  assert.ok(initial.size >= POWER.counter.minSize && initial.size <= POWER.counter.maxSize);
  assert.equal(end.sweep, 0);
  const [start, finish] = POWER.counter.sweep;
  assert.equal(counterPose(layout, 1, start).sweep, 0);
  const halfway = counterPose(layout, 1, (start + finish) / 2);
  assert.ok(Math.abs(halfway.sweep - .5) < 1e-8 && halfway.exit === 0);
  const clean = counterPose(layout, 1, finish);
  assert.ok(clean.sweep === 1 && clean.exit < 1);
  assert.equal(counterPose(layout, 1, POWER.counter.exit[0]).exit, 0);
  assert.equal(counterPose(layout, 1, SPACE.signal.copy[0]).exit, 1);
  for (const ms of [1000 / 144, 1000 / 60, 1000 / 24, 850]) {
    const meter = openingProgress(true);
    meter.advanceAssets(1);
    meter.advanceWorkstation(1);
    let displayed = 0;
    for (let frame = 0; frame < 360 && displayed < 1; frame++) {
      const progress = meter.step(ms, true);
      const step = Math.min(ms, ENTRANCE.frameLimitMs) / ENTRANCE.crossingMs;
      assert.ok(progress >= displayed && progress - displayed <= step + 1e-8);
      const anchor = counterPose(layout, progress, 0).anchor;
      assert.ok(Math.abs(anchor - initial.anchor - progress * layout.width) < 1e-8);
      displayed = progress;
    }
    assert.equal(displayed, 1);
  }
}
console.log("PASS: CRT digits travel between the title margins, clear their scanlines at 100% and leave before the caption.");

for (const [width, height] of [[980, 768], [1201, 1200], [1360, 850], [1920, 820], [3440, 1080]]) {
  const layout = typeset(width, height);
  const margin = (width - layout.width) / 2;
  const { karla, signal } = SPACE;
  const title = spaceTitle(margin, width - margin);
  const firstEdge = karla.firstEnd + (givenName.length - 1) * karla.tracking + karla.outline;
  const lastEdge = karla.lastBearing - karla.outline;
  assert.deepEqual(spacePose(layout, 0, 0), powerPose(layout, 0, 0));
  assert.ok(signal.open[1] < SIGNATURE.travel.ink[0]);
  assert.ok(signal.paper[1] < signal.vertical[0]);
  for (const lead of [0, .3, .7, 1]) {
    let gap = 0;
    for (let frame = 0; frame <= 120; frame++) {
      const { first, last } = spacePose(layout, frame / 120, lead);
      assert.equal(first.size, last.size);
      assert.equal(first.y, last.y);
      const next = last.x + last.size * lastEdge - (first.x + first.size * firstEdge);
      assert.ok(next > 0 && next >= gap - 1e-8);
      gap = next;
    }
    const pose = spacePose(layout, signal.open[1], lead);
    assert.ok(Math.abs(gap - SPACE.gap * title.em) < 1e-8);
    assert.ok(Math.abs(pose.first.x - title.x) < 1e-8);
    assert.ok(Math.abs(pose.last.x - title.surname) < 1e-8);
    assert.ok(Math.abs(pose.first.size - title.em) < 1e-8);
    assert.ok(Math.abs(pose.first.y - title.em * karla.cap / 2 - height * SPACE.center) < 1e-8);
  }
}
console.log("PASS: CRT words share one baseline as they part and land on the glass hero at every loading speed.");

for (const [width, height] of [[980, 768], [1201, 1200], [1360, 850], [1920, 820], [3440, 1080]]) {
  const layout = typeset(width, height);
  assert.deepEqual(powerPose(layout, SIGNATURE.travel.first[1]).first, layout.first);
  assert.deepEqual(powerPose(layout, SIGNATURE.travel.last[1]).last, layout.last);
  const ignition = powerPose(layout, 0, 0);
  const split = powerPose(layout, 0, 1);
  assert.equal(ignition.first.y, ignition.last.y);
  assert.equal(advanceSplit(0, POWER.travel.lead[0], 300), 0);
  assert.ok(split.first.y < ignition.first.y && split.last.y > ignition.last.y);
  assert.ok(scanPosition(1) < scanPosition(1, POWER.sweep[1]));
  assert.ok(scanPosition(1, POWER.sweep[1]) <= 100);
  let scan = scanPosition(0);
  for (let frame = -180; frame <= 180; ++frame) {
    const loading = Math.min(1, 1 + frame / 180);
    const reveal = Math.max(0, frame / 180);
    const { first: a, last: b } = powerPose(layout, reveal, loading);
    const gapX = b.x + b.size * FOIL.last.bearing - a.x - a.size * (FOIL.first.bearing + FOIL.first.width);
    const gapY = b.y - b.size * FOIL.last.top - a.y - a.size * (FOIL.first.height - FOIL.first.top);
    assert.ok(Math.max(gapX, gapY) > 0);
    assert.ok(scanPosition(loading, reveal) >= scan);
    scan = scanPosition(loading, reveal);
  }
  for (const ms of [1000 / 120, 1000 / 60, 1000 / 30, 200]) {
    let split = 0;
    for (let frame = 0; frame < 32; frame++) {
      const next = advanceSplit(split, 1, ms);
      assert.ok(next >= split && next - split <= POWER.travel.maxStep + 1e-8);
      assert.equal(advanceSplit(next, .12, ms), next);
      const a = powerPose(layout, 0, split);
      const b = powerPose(layout, 0, next);
      assert.ok(Math.abs(a.first.y - b.first.y) < height * .006);
      assert.ok(Math.abs(a.last.y - b.last.y) < height * .006);
      assert.deepEqual(powerPose(layout, SIGNATURE.travel.first[1], next).first, layout.first);
      assert.deepEqual(powerPose(layout, SIGNATURE.travel.last[1], next).last, layout.last);
      split = next;
    }
    assert.equal(split, 1);
  }
}
console.log("PASS: the CRT scan overlaps a bounded title split even as asset progress jumps.");

for (const [width, height] of [[1024, 768], [1360, 850], [1920, 820], [2560, 1080]]) {
  const layout = typeset(width, height);
  const rest = dotPose(layout, 1, 0, 1);
  const landing = dotPose(layout, 1, 900, DOT.handoff.last);
  assert.deepEqual(rest, landing);
  assert.equal(landing.x, positions[1].at(-1)! + DOT.dot.x);
  assert.equal(landing.foot, DOT.dot.foot);
  assert.equal(landing.squeeze, 1);
  assert.equal(landing.weight, 1);
  assert.equal(dotPose(layout, 1, 0, DOT.handoff.first).first, rest.first);
  const stroke = SIGNATURE.ink * GLYPH_EM / SIGNATURE.em / 2;
  for (const support of DOT.supports) {
    const visit = support.hit + (support.leave - support.hit) * DOT.lead;
    const phase = dotPose(layout, 1, 0, visit);
    const scale = 1 - support.depth / support.top;
    const ink = stroke * (scale + phase.weight * phase.squeeze);
    assert.ok(Math.abs(phase.foot - support.top * scale - ink) < .001);
    assert.ok(Math.abs(phase.x - positions[1][support.index] - support.center) < 70);
  }
}
console.log("PASS: the travelling dot meets each compressed letter and lands on the final stem.");

const reelDuration = FILM_TYPE.shots.reduce((ms, shot) => ms + shot.duration, 0);
const exposure = 1000 / FILM_TYPE.fps;
assert.equal(frameTime(exposure * .99), 0);
assert.equal(frameTime(exposure * 1.01), exposure);
for (const [width, height] of [[1024, 1024], [1360, 850], [1920, 820], [3200, 1080]]) {
  const layout = typeset(width, height);
  const { travel } = SIGNATURE;
  const open = filmComposition(layout, 0, 0);
  assert.equal(open.weight, FILM_TYPE.weight);
  assert.deepEqual([open.film, open.paper, open.ink], [1, 1, 1]);
  assert.deepEqual(filmComposition(layout, reelDuration, 0), open);
  const end = filmComposition(layout, reelDuration, travel.end);
  assert.deepEqual([end.film, end.paper, end.ink], [0, 0, 0]);
  assert.equal(end.weight, SIGNATURE.ink * GLYPH_EM / SIGNATURE.em);
  for (const side of ["first", "last"] as const) {
    const word = layout[side];
    const size = word.size / GLYPH_EM;
    const target = [word.x, word.y, size, -size];
    const frame = filmComposition(layout, frameTime(2630), travel[side][1]);
    const values = frame[side].match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g)!.map(Number);
    assert.equal(values.length, target.length);
    values.forEach((value, i) => assert.ok(Math.abs(value - target[i]) < 1e-8));
    assert.equal(frame[side], end[side]);
  }
  for (let ms = 0; ms <= reelDuration + exposure; ms += exposure) {
    const sample = filmComposition(layout, frameTime(ms), FILM_TYPE.wind[1] / 2);
    assert.doesNotMatch(sample.image + sample.gate, /NaN|Infinity/);
  }
}
console.log("PASS: the film loops at its own rate and both words align before the ink fades.");

for (const ms of [1000 / 144, 1000 / 60, 50, 1000 / 12, 850]) {
  const canDismiss = openingPercentHold();
  assert.equal(canDismiss(false, ms), false);
  assert.equal(canDismiss(true, ms), false);
  const frames = Math.ceil(ENTRANCE.percentHoldMs / Math.min(ms, ENTRANCE.frameLimitMs));
  assert.ok(frames >= 2);
  for (let i = 1; i < frames; i++) assert.equal(canDismiss(true, ms), false);
  assert.equal(canDismiss(true, ms), true);
}
console.log("PASS: the final percentage stays on screen for two or more frames after it is drawn.");

const delayedIntro = openingHandoff(.49);
for (const phase of [.05, .09, .18, .24, .3, .32, .36, .44]) {
  assert.equal(delayedIntro(phase, 65), false);
  assert.equal(delayedIntro(phase, 2900), false);
}
assert.equal(delayedIntro(.49, 16), true);
const stalledIntro = openingHandoff(.7);
assert.equal(stalledIntro(.05, 32), false);
for (let frame = 0; frame < 60; frame++) assert.equal(stalledIntro(.05, 16), false);
for (let frame = 0; frame < 150; frame++) stalledIntro(.05, 16);
assert.equal(stalledIntro(.05, 16), true);
console.log("PASS: a slow or suspended frame keeps the entrance in sync and a stalled clock releases it.");
