import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import * as THREE from "three";
const root = process.cwd();
function moduleFromSource(file, dependencies = {}) {
  const code = ts.transpileModule(readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", code)(id => {
    assert(id in dependencies, `Unexpected dependency ${id}`);
    return dependencies[id];
  }, loaded, loaded.exports);
  return loaded.exports;
}
const { CONFIG } = moduleFromSource("src/config/constants.ts");
const { phonePose, workstationReveal } = moduleFromSource("src/lib/phoneReveal.ts", { three: THREE, "@/config/constants": { CONFIG } });
const { crtMorph, getCRTReferenceFrame } = moduleFromSource("src/lib/crtScreen.ts", { three: THREE, "@/config/constants": { CONFIG } });
const { workstationToScreen, createWorkstationCameraPath, workstationCameraProgress, frameMobileMonitor, mobileMonitorWidth, mobileSpeakers, tabletFactor } = moduleFromSource("src/lib/workstationFrame.ts", { three: THREE, "@/config/constants": { CONFIG } });
const { applyCaseStudyCamera } = moduleFromSource("src/lib/caseStudyCamera.ts", { three: THREE, "@/config/constants": { CONFIG } });
function boundsModel(file) {
  const raw = readFileSync(path.join(root, file));
  const length = raw.readUInt32LE(12);
  const doc = JSON.parse(raw.subarray(20,20+length).toString());
  const binary = raw.subarray(28+length);
  function translations(index) {
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    const start = (a.byteOffset ?? 0) + (view.byteOffset ?? 0);
    return Array.from({length:a.count}, (_, i) => new THREE.Vector3(...[0,1,2].map(axis => binary.readFloatLE(start+i*(view.byteStride ?? 12)+axis*4))));
  }
  const nodes = doc.nodes.map(node => {
    const group = new THREE.Group();
    group.name = node.name;
    group.position.fromArray(node.translation ?? [0,0,0]);
    group.quaternion.fromArray(node.rotation ?? [0,0,0,1]);
    group.scale.fromArray(node.scale ?? [1,1,1]);
    if (node.mesh !== undefined) {
      const instances = node.extensions?.EXT_mesh_gpu_instancing?.attributes;
      const offsets = instances ? translations(instances.TRANSLATION) : [new THREE.Vector3()];
      for (const primitive of doc.meshes[node.mesh].primitives) {
        const geometry = new THREE.BufferGeometry().setFromPoints(translations(primitive.attributes.POSITION));
        for (const offset of offsets) {
          const box = new THREE.Mesh(geometry);
          box.position.copy(offset);
          group.add(box);
        }
      }
    }
    return group;
  });
  doc.nodes.forEach((node,index) => node.children?.forEach(child => nodes[index].add(nodes[child])));
  const scene = new THREE.Group();
  doc.scenes[doc.scene ?? 0].nodes.forEach(index => scene.add(nodes[index]));
  scene.updateMatrixWorld(true);
  return scene;
}

const crt = boundsModel("public/glbs/crt-monitor.glb");
const keyboard = boundsModel("public/glbs/keyboard.glb");
const desk = boundsModel("public/glbs/workstation-desk.glb");
const turntable = boundsModel("public/glbs/turntable.glb");
const { RecordPlayer } = moduleFromSource("src/lib/recordPlayer.ts", { three: THREE, "@/config/constants": { CONFIG } });
function checkRecordPlayer(model) {
  const vinyl = CONFIG.workstation.VINYL;
  const player = new RecordPlayer();
  const arm = model.getObjectByName("Tonearm_Pivot");
  const vertices = name => {
    const mesh = model.getObjectByName(name).getObjectByProperty("isMesh", true);
    const positions = mesh.geometry.attributes.position;
    return Array.from({ length: positions.count }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld));
  };
  const bounds = name => new THREE.Box3().setFromPoints(vertices(name));
  const near = (a, b) => assert(Math.abs(a - b) < 1e-6, `Expected ${b}, measured ${a}`);
  model.updateMatrixWorld(true);
  const mat = bounds("Platter_FeltMat");
  const spindle = bounds("Platter_CenterSpindle").getCenter(new THREE.Vector3());
  near(mat.max.y, .0628);
  near(mat.max.x - spindle.x, .149);
  near(mat.max.z - spindle.z, .149);
  near(spindle.x, vinyl.CENTER.x);
  near(spindle.z, vinyl.CENTER.z);
  near(vinyl.CENTER.y, .064);
  assert(vinyl.GROOVE_RADIUS >= .096 && vinyl.GROOVE_RADIUS <= .144);
  const rest = ["Tonearm_RestPost", "Tonearm_RestCradle", "Tonearm_RestClip"].flatMap(vertices);
  const restBox = new THREE.Box3().setFromPoints(rest);

  function checkPose(lift) {
    arm.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    model.updateMatrixWorld(true);
    const tip = vertices("Tonearm_StylusTip").reduce((a, b) => a.y < b.y ? a : b);
    const radius = Math.hypot(tip.x - spindle.x, tip.z - spindle.z);
    near(tip.y, .064 + lift);
    if (!lift) near(radius, vinyl.GROOVE_RADIUS);
    const housing = bounds("Tonearm_StylusHousing");
    const cartridge = bounds("Tonearm_Cartridge_AT3600L");
    assert(housing.min.y > tip.y + .002 && housing.min.y < cartridge.min.y);
    assert(cartridge.min.y < housing.max.y && housing.max.y < cartridge.max.y);
    assert(bounds("Tonearm_StylusCantilever").min.y > tip.y);
    const lateral = p => p.x * Math.cos(player.yaw) - p.z * Math.sin(player.yaw);
    const gap = Math.min(...rest.map(lateral)) - Math.max(...vertices("Tonearm_SilverTube").map(lateral));
    assert(gap > 0, "Arm tube clears rest");
    for (const part of arm.children) {
      const box = new THREE.Box3().setFromObject(part, true);
      if (part.name !== "Tonearm_StylusTip") assert(box.min.y > .064, part.name);
      if (part.name !== "Tonearm_SilverTube") assert(!box.intersectsBox(restBox), part.name);
    }
    return { radius, tipY: tip.y, housingBottom: housing.min.y, housingTop: housing.max.y, tubeRestGap: gap };
  }

  const attrs = new Map();
  const desk = new Map();
  player.attach({ setAttribute: (name, value) => attrs.set(name, value) });
  player.attachDesk({ setAttribute: (name, value) => desk.set(name, value) });
  assert.equal(attrs.get("aria-pressed"), "true");
  assert.deepEqual(desk, attrs);
  const down = checkPose(0);
  const contactPitch = player.pitch;
  player.advance(15 / vinyl.RPM, false);
  near(player.rotation, -Math.PI / 2);
  player.toggle();
  assert.equal(attrs.get("aria-pressed"), "false");
  assert.deepEqual(desk, attrs);
  player.advance(vinyl.CUE_SECONDS / 2, false);
  const halfway = player.pitch;
  player.advance(vinyl.CUE_SECONDS, false);
  assert(player.pitch < halfway && halfway < contactPitch);
  checkPose(vinyl.LIFT_HEIGHT);
  const paused = player.rotation;
  player.advance(10, false);
  assert.equal(player.rotation, paused);
  player.toggle();
  player.advance(vinyl.CUE_SECONDS / 2, false);
  near(player.pitch, halfway);
  player.advance(vinyl.CUE_SECONDS / 2, false);
  assert.deepEqual(checkPose(0), down);
  const still = player.rotation;
  player.advance(1, true);
  player.advance(3, true);
  assert.equal(player.rotation, still);
  assert.equal(attrs.get("aria-pressed"), "false");
  assert.deepEqual(desk, attrs);
  assert.deepEqual(checkPose(0), down);
  player.toggle();
  player.advance(15 / vinyl.RPM, true);
  near(player.rotation, (still - Math.PI / 2) % (2 * Math.PI));
  player.attach(null);
  player.attachDesk(null);

  function interrupted(fps) {
    const motor = new RecordPlayer();
    for (const duration of [0.2, 0.1, 0.7, 0.8]) {
      motor.toggle();
      for (let i = 0; i < fps * duration; i++) motor.advance(1 / fps, false);
    }
    near(motor.pitch, contactPitch);
    return motor.rotation;
  }
  near(interrupted(30), interrupted(120));
  console.log("PASS: stylus contact, groove placement, deck clearance, cue lift and silent rotation.");
}
checkRecordPlayer(turntable.clone());

const frame = getCRTReferenceFrame(crt);
const C = CONFIG.workstation;
const halfway = (C.BROWSER_REVEAL_START + C.CRT_MORPH_END) / 2;
assert.equal(crtMorph(0, false), 0);
assert(Math.abs(crtMorph(halfway, false) - 0.5) < 1e-6);
assert.equal(crtMorph(1, false), 1);
for (const reveal of [0, C.BROWSER_REVEAL_START, halfway, 1]) {
  assert.equal(crtMorph(reveal, false, true), crtMorph(1, false), "The studio snapshot uses the live CRT bezel and curvature");
  assert.equal(crtMorph(reveal, true), 1);
}
const skateboard = boundsModel(`public${C.SKATEBOARD_MODEL_URL}`);
assert(skateboard.getObjectByName("Skateboard_Deck"), "Wall skateboard loads the finished deck");
const deckBounds = new THREE.Box3().setFromObject(skateboard.getObjectByName("Skateboard_Deck"));
const deckSize = deckBounds.getSize(new THREE.Vector3());
assert(Math.abs(deckSize.x - C.SKATEBOARD_SIZE.width) < 0.0015, "Deck preserves its eight-inch width including the rounded edge");
assert(Math.abs(deckSize.y - C.SKATEBOARD_SIZE.length) < 0.0015, "Deck preserves its wall placement envelope");
assert(deckSize.z > 0.04 && deckSize.z < 0.06, "Deck includes raised nose and tail");
assert(deckBounds.max.z < 0.006, "Graphic faces the room with kicks curving toward the wall");
assert(C.SKATEBOARD_POSITION.z + deckBounds.min.z > C.WINDOW_POSITION.z - 0.01, "Deck clears the rear wall");
const wheels = [];
skateboard.traverse(object => { if (object.name.startsWith("Wheel_")) wheels.push(object); });
assert(wheels.length === 4, "Skateboard has four wheels");
for (const wheel of wheels) {
  const box = new THREE.Box3().setFromObject(wheel, true);
  assert(box.min.z > deckBounds.max.z + 0.01, "Wheel clears the printed deck surface");
  assert(Math.abs(box.getSize(new THREE.Vector3()).z - 0.054) < 0.002, "Wheels retain their 54 mm diameter");
}
assert(skateboard.getObjectByName("Truck_Tail") && skateboard.getObjectByName("Truck_Nose"), "Both truck assemblies are present");
const musicCabinet = boundsModel(`public${C.CABINET_MODEL_URL}`);
const cabinetWood = musicCabinet.getObjectByName("Reference walnut veneer");
assert(cabinetWood, "Cabinet contains the walnut shell");
const cabinetBounds = new THREE.Box3().setFromObject(cabinetWood);
const cabinetSize = cabinetBounds.getSize(new THREE.Vector3());
for (const axis of ["x", "y", "z"]) {
  assert(Math.abs(cabinetSize[axis] - C.CABINET_SIZE[axis]) < 1e-6, `Cabinet preserves ${axis} size`);
}
assert(Math.abs(cabinetBounds.max.y) < 1e-6, "Cabinet top preserves turntable support height");
const shelfPart = name => {
  const part = musicCabinet.getObjectByName(name);
  assert(part, `Cabinet includes ${name}`);
  const bounds = new THREE.Box3().setFromObject(part, true);
  assert(bounds.min.x > .012 && bounds.max.x < .417, `${name} fits between the divider and right wall`);
  assert(bounds.min.y >= -.379001 && bounds.max.y < -.024, `${name} clears the shelves`);
  assert(bounds.min.z > -.253 && bounds.max.z <= .249, `${name} fits within the shelf depth`);
  return bounds;
};
const bindings = shelfPart("Photographic collection spines");
const jackets = shelfPart("Sleeve folded paper edges");
const sleeveArt = shelfPart("The Prodigy - Invaders Must Die");
const pressedLP = shelfPart("Pressed twelve inch vinyl");
assert(Math.abs(jackets.min.y + .379) < 1e-6, "The collection rests on the shelf");
assert(bindings.max.z - bindings.min.z > .02, "The spines have individual seating depths");
assert(pressedLP.max.z - sleeveArt.max.z > .05, "An exposed arc of vinyl emerges from the open sleeve");
assert(pressedLP.max.y < sleeveArt.max.y && pressedLP.min.y > jackets.min.y, "The record sits inside the jacket");
const point = p => new THREE.Vector3(p.x, p.y, p.z);
const workstation = { monitorPosition: C.MONITOR_POSITION, monitorYaw: C.MONITOR_YAW, deskPosition: C.DESK_POSITION };
const settings = { workstation, sceneFraming: { cameraEnd: C.CAMERA_END, cameraTarget: C.CAMERA_TARGET, cameraCurve: C.CAMERA_CURVE, arcStart: C.CAMERA_ARC_START, maxZoomOut: C.CAMERA_MAX_ZOOM_OUT } };
const toScreen = workstationToScreen(frame, workstation);
const monitorTransform = new THREE.Matrix4().makeTranslation(C.MONITOR_POSITION.x, C.MONITOR_POSITION.y + C.DESK_POSITION.y, C.MONITOR_POSITION.z)
  .multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(C.MONITOR_YAW)));
const localScreen = new THREE.Vector3(frame.screenCenter.x, frame.screenCenter.y, frame.screenFront + C.CRT_SCREEN_CLEARANCE);
assert(localScreen.clone().applyMatrix4(monitorTransform).applyMatrix4(toScreen).length() < 1e-10, "Actual display maps exactly to the screen origin");
const normal = new THREE.Vector3(0, 0, 1).transformDirection(monitorTransform).transformDirection(toScreen);
assert(normal.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-10, "Display and interaction normals agree");
crt.applyMatrix4(monitorTransform);
crt.updateMatrixWorld(true);
desk.position.set(C.DESK_POSITION.x, frame.supportY + C.DESK_POSITION.y, C.DESK_POSITION.z);
desk.scale.copy(point(C.DESK_SCALE));
keyboard.position.set(C.KEYBOARD_POSITION.x, frame.supportY + C.KEYBOARD_POSITION.y, C.KEYBOARD_POSITION.z);
keyboard.rotation.y = THREE.MathUtils.degToRad(C.KEYBOARD_ROTATION.y);
turntable.position.set(C.CABINET_POSITION.x + C.TURNTABLE_POSITION.x, frame.supportY + C.CABINET_POSITION.y + C.TURNTABLE_POSITION.y, C.CABINET_POSITION.z + C.TURNTABLE_POSITION.z);
turntable.rotation.y = THREE.MathUtils.degToRad(C.TURNTABLE_ROTATION.y);
const bounds = model => new THREE.Box3().setFromObject(model);
const db = bounds(desk), kb = bounds(keyboard), tb = bounds(turntable);
const wallFront = C.WINDOW_POSITION.z - .07 + C.WALL_SIZE.z / 2;
function monitorBounds(model) {
  const box = new THREE.Box3().setFromObject(model, true);
  assert(box.min.z > wallFront, "Rear of the CRT clears the wall");
  return box;
}
const mb = monitorBounds(crt);
assert(Math.abs(kb.min.y - db.max.y) < 1e-6, "Keyboard rests on desk");
assert(Math.abs(bounds(crt.getObjectByName("CRT_Stand")).min.y - db.max.y) < 1e-6, "Rotated monitor rests on desk");
assert(Math.abs(tb.min.y - frame.supportY - C.CABINET_POSITION.y) < 1e-6, "Turntable rests on cabinet");
assert(Math.abs(db.max.x - C.RIGHT_WALL_X) < 1e-6, "Continuous desktop reaches the right wall");
assert(!tb.intersectsBox(mb) && !tb.intersectsBox(kb), "Turntable clears monitor and keyboard");
assert(!mb.intersectsBox(kb), "Keyboard clears monitor");
for (const axis of ["x", "z"]) {
  assert(kb.min[axis] > db.min[axis] && kb.max[axis] < db.max[axis], "Keyboard stays on desktop");
  assert(tb.min[axis] > C.CABINET_POSITION[axis] - C.CABINET_SIZE[axis] / 2 && tb.max[axis] < C.CABINET_POSITION[axis] + C.CABINET_SIZE[axis] / 2, "Open turntable fits cabinet footprint");
}
assert(tb.min.z > C.WINDOW_POSITION.z + 0.1, "Open lid clears wall and sill");
assert(tb.max.x < db.min.x, "Cabinet music area clears main desk");
assert(Math.abs(C.CABINET_POSITION.y - C.CABINET_SIZE.y + 0.72) < 1e-6, "Raised cabinet remains grounded");
const speakerAsset = boundsModel(`public${C.SPEAKER_MODEL_URL}`);
const speakerBounds = [C.LEFT_SPEAKER_POSITION, C.RIGHT_SPEAKER_POSITION].map((p, i) => {
  const speaker = speakerAsset.getObjectByName(i ? "Edifier_Active" : "Edifier_Passive");
  assert(speaker, "Both Edifier variants are exported");
  const native = bounds(speaker);
  assert(Math.abs(native.min.y) < 1e-6, "Speaker feet rest on their placement origin");
  const size = native.getSize(new THREE.Vector3());
  for (const axis of ["x", "y", "z"]) assert(Math.abs(size[axis] - C.SPEAKER_SIZE[axis]) < .002, "Edifier preserves the blockout envelope");
  speaker.position.set(p.x, frame.supportY + p.y, p.z);
  speaker.rotation.y = THREE.MathUtils.degToRad(C.SPEAKER_YAW) * (i ? -1 : 1);
  const box = bounds(speaker);
  assert(!box.intersectsBox(mb) && !box.intersectsBox(kb), "Rear speakers clear the monitor and keyboard");
  for (const axis of ["x", "z"]) assert(box.min[axis] > db.min[axis] && box.max[axis] < db.max[axis], "Speakers fit on desktop");
  return box;
});
assert(!speakerBounds[0].intersectsBox(speakerBounds[1]), "Speakers remain separate");
const pad = boundsModel(`public${C.MOUSE_PAD_MODEL_URL}`);
pad.position.set(C.MOUSE_PAD_CENTER.x, db.max.y, C.MOUSE_PAD_CENTER.z);
const padBounds = bounds(pad);
assert(Math.abs(padBounds.min.y - db.max.y) < 1e-6, "QcK backing rests on the desk");
const mouse = boundsModel(`public${C.MOUSE_MODEL_URL}`);
mouse.position.set(C.MOUSE_POSITION.x, db.max.y + C.MOUSE_POSITION.y + C.MOUSE_PAD_THICKNESS, C.MOUSE_POSITION.z);
mouse.rotation.y = THREE.MathUtils.degToRad(C.PROXY_YAW.mouse);
const mouseBounds = bounds(mouse);
assert(Math.abs(mouseBounds.min.y - padBounds.max.y) < 0.00005, "G Pro skates rest on the QcK surface");
for (const axis of ["x", "z"]) {
  assert(padBounds.min[axis] > db.min[axis] && padBounds.max[axis] < db.max[axis], "Entire pad fits on the desk");
  assert(mouseBounds.min[axis] > padBounds.min[axis] && mouseBounds.max[axis] < padBounds.max[axis], "Entire mouse fits on the pad");
}
assert(!padBounds.intersectsBox(kb) && !padBounds.intersectsBox(bounds(crt.getObjectByName("CRT_Stand"))), "Pad clears the keyboard and monitor stand");
const mobileDesk = CONFIG.mobile.DESK;
const mobilePad = padBounds.clone().translate(new THREE.Vector3(
  mobileDesk.PAD_CENTER.x - C.MOUSE_PAD_CENTER.x, 0, mobileDesk.PAD_CENTER.z - C.MOUSE_PAD_CENTER.z,
));
const mobileMouse = mouseBounds.clone().translate(new THREE.Vector3(mobileDesk.MOUSE_OFFSET.x, 0, mobileDesk.MOUSE_OFFSET.z));
const mobileKeyboard = kb.clone().translate(new THREE.Vector3(mobileDesk.KEYBOARD_OFFSET_X, 0, 0));
const mobileCRT = crt.clone();
mobileCRT.rotation.y = 0;
mobileCRT.position.copy(point(C.MONITOR_POSITION));
mobileCRT.updateMatrixWorld(true);
const mobileStand = bounds(mobileCRT.getObjectByName("CRT_Stand"));
const mobileScreen = monitorBounds(mobileCRT);
skateboard.position.copy(point(mobileDesk.BOARD));
skateboard.position.y += db.max.y;
skateboard.rotation.z = THREE.MathUtils.degToRad(C.PROXY_YAW.skateboard);
const mobileBoard = new THREE.Box3().setFromObject(skateboard, true);
assert(mobileBoard.min.z > wallFront && mobileBoard.min.y > mobileScreen.max.y, "Full-size portrait board clears the wall and CRT");
assert(mobileBoard.min.x > C.WINDOW_POSITION.x + C.WINDOW_SIZE.x / 2, "Portrait board clears the window");
assert(mobileBoard.max.x < mobileDesk.PORTRAIT_FRAME.x - C.ARTWORK_PORTRAIT_SIZE.x / 2, "Board clears the portrait frame");
assert(mobileBoard.max.x < mobileDesk.RONALDO_FRAME.x - C.ARTWORK_RONALDO_SIZE.x / 2, "Board clears the lower frame");
for (const photo of mobileDesk.POLAROIDS) {
  const half = mobileDesk.PRINT_WIDTH * 96 / 140 * (Math.cos(photo.tilt) + Math.abs(Math.sin(photo.tilt)));
  assert(Math.min(photo.y, photo.tabletY) + db.max.y - half > mobileBoard.max.y, "Portrait photo strip clears the board");
}
assert(mobilePad.min.x - mobileKeyboard.max.x > .01, "Portrait keyboard clears the full-size pad");
assert(!mobilePad.intersectsBox(mobileStand), "Portrait pad clears the monitor stand");
for (const axis of ["x", "z"]) {
  assert(mobilePad.min[axis] > db.min[axis] && mobilePad.max[axis] < db.max[axis], "Full-size portrait pad fits the desk");
  assert(mobileMouse.min[axis] - mobilePad.min[axis] > .01 && mobilePad.max[axis] - mobileMouse.max[axis] > .01,
    "Portrait mouse has room to move on the pad");
}
const housing = bounds(mobileCRT.getObjectByName("CRT_Housing"));
for (const aspect of [390 / 844, 320 / 568, 2 / 3, 3 / 4, .9]) {
  const positions = mobileSpeakers(C.MONITOR_POSITION.x, tabletFactor(aspect));
  for (const [i, position] of positions.entries()) {
    const speaker = speakerAsset.getObjectByName(i ? "Edifier_Active" : "Edifier_Passive");
    speaker.position.copy(point(position));
    speaker.position.y += db.max.y;
    const box = bounds(speaker);
    assert(!box.intersectsBox(housing) && !box.intersectsBox(mobileStand), "Portrait speakers clear the monitor");
    assert(!box.intersectsBox(mobilePad) && !box.intersectsBox(mobileKeyboard), "Portrait speakers clear the controls");
  }
}
const can = boundsModel(`public${C.ENERGY_CAN_MODEL_URL}`);
can.position.copy(point(C.ENERGY_CAN_POSITION));
can.position.y += db.max.y;
can.rotation.y = C.ENERGY_CAN_YAW;
assert(!padBounds.intersectsBox(new THREE.Box3().setFromObject(can, true)), "Pad clears the energy can");
assert(Math.hypot(C.ENERGY_CAN_POSITION.x - C.MOUSE_POSITION.x, C.ENERGY_CAN_POSITION.z - C.MOUSE_POSITION.z) > 0.2, "Can leaves mouse working space");
const cubbyWidth = (C.CABINET_SIZE.x - C.CABINET_PANEL * 3) / 2;
const cubbyHeight = (C.CABINET_SIZE.y - C.CABINET_PLINTH - C.CABINET_PANEL * 3) / 2;
assert(Math.abs(cubbyWidth - cubbyHeight) < 1e-8 && cubbyWidth > C.RECORD_SIZE, "Four square cubbies fit LP sleeves");
const lean = THREE.MathUtils.degToRad(C.FEATURED_RECORD_LEAN);
const yaw = THREE.MathUtils.degToRad(C.FEATURED_RECORD_YAW);
const recordPoint = (x, y, z) => new THREE.Vector3(x, y, z)
  .applyAxisAngle(new THREE.Vector3(1, 0, 0), -lean)
  .add(new THREE.Vector3(0, C.RECORD_THICKNESS / 2 * Math.sin(lean), 0))
  .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  .add(point(C.FEATURED_RECORD_POSITION));
const bottom = [-1, 1].map(side => recordPoint(side * C.RECORD_SIZE / 2, 0, -C.RECORD_THICKNESS / 2));
for (const p of bottom) {
  assert(Math.abs(p.y) < 1e-8, "Entire record bottom edge rests on tabletop");
  assert(p.x >= db.min.x && p.x <= db.max.x && p.z >= db.min.z && p.z <= db.max.z, "Record bottom edge stays on desktop");
}
assert(Math.abs(bottom[0].x - bottom[1].x) < 1e-8, "Record bottom follows cabinet depth direction");
const cabinetRight = C.CABINET_POSITION.x + C.CABINET_SIZE.x / 2;
const contactY = C.CABINET_POSITION.y / Math.cos(lean);
for (const side of [-1, 1]) {
  const contact = recordPoint(side * C.RECORD_SIZE / 2, contactY, -C.RECORD_THICKNESS / 2);
  assert(Math.abs(contact.x - cabinetRight) < 1e-8 && Math.abs(contact.y - C.CABINET_POSITION.y) < 1e-8, "Record back contacts right side upper rim");
  assert(contact.z > C.CABINET_POSITION.z - C.CABINET_SIZE.z / 2 && contact.z < C.CABINET_POSITION.z + C.CABINET_SIZE.z / 2, "Record rests along side panel depth");
}
for (let y = 0; y < 10; y++) {
  const p = recordPoint(0, y / 10 * contactY, -C.RECORD_THICKNESS / 2);
  assert(p.x > cabinetRight, "Record stays outside cabinet below support rim");
}
const reports = [];
const boardRightX = C.SKATEBOARD_POSITION.x + C.SKATEBOARD_SIZE.length / 2;
const artworks = [
  [C.ARTWORK_PORTRAIT_POSITION, C.ARTWORK_PORTRAIT_SIZE, C.ARTWORK_ROTATION.portrait],
  [C.ARTWORK_RONALDO_POSITION, C.ARTWORK_RONALDO_SIZE, C.ARTWORK_ROTATION.ronaldo],
];
for (const [position, size, rotation] of artworks) {
  const radians = THREE.MathUtils.degToRad(rotation);
  const halfWidth = (Math.abs(size.x * Math.cos(radians)) + Math.abs(size.y * Math.sin(radians))) / 2;
  assert(position.x - halfWidth > boardRightX, "Framed artworks clear the skateboard");
  assert(position.x + halfWidth < C.RIGHT_WALL_X, "Framed artworks stay clear of the room corner");
}
assert(artworks.every(([, size, rotation]) => rotation === 0 && size.y > size.x), "Framed artworks hang upright in portrait orientation");
assert.equal(workstationCameraProgress(1, C.CAMERA_MAX_ZOOM_OUT), C.CAMERA_MAX_ZOOM_OUT, "Maximum zoom out caps the displayed camera path");
assert.equal(workstationCameraProgress(0.5, C.CAMERA_MAX_ZOOM_OUT), C.CAMERA_MAX_ZOOM_OUT / 2, "Zoom-out control preserves the full scroll range");
assert.equal(workstationReveal(.001, true), 0, "Rounding at the end of the bio does not trigger a reduced-motion reveal");
assert.equal(workstationReveal(.2, true), 1, "Reduced motion exposes the monitor and its controls together");
assert.equal(workstationReveal(.2, false), .2, "The hand follows normal scroll progress");
for (const [width, height] of [[320, 568], [390, 844], [430, 932], [768, 1024], [850, 880], [844, 390], [568, 320]]) {
  const camera = new THREE.PerspectiveCamera(CONFIG.scene.CAMERA_FOV, width / height, 0.1, 1000);
  const phone = CONFIG.mobile.PHONE;
  const pose = progress => phonePose(progress, camera.aspect, camera.fov);
  const start = pose(0);
  const wide = width > height;
  const w = wide ? phone.DISPLAY_HEIGHT : phone.DISPLAY_WIDTH;
  const h = wide ? phone.DISPLAY_WIDTH : phone.DISPLAY_HEIGHT;
  assert(start.height * camera.aspect <= w + 1e-6 && start.height <= h,
    "The phone display initially covers the entire viewport");
  const projectPhone = ({ x, y, distance, pitch, yaw, roll }) => {
    const rotation = new THREE.Euler(pitch, yaw, roll, "ZXY");
    return [-37.6, 37.6].flatMap(dx => [-77.6, 77.6].map(dy =>
      new THREE.Vector3(dx, dy, 0).applyEuler(rotation).add(new THREE.Vector3(x, y, -distance)).project(camera)
    ));
  };
  const raised = pose(phone.LOWER_START);
  assert(projectPhone(raised).every(v => Math.abs(v.x) < 1 && Math.abs(v.y) < 1), "Phone frame fits before lowering");
  assert(projectPhone(pose(phone.HIDE_AT)).every(v => v.y < -1), "The phone leaves the frame before being hidden");
  assert.deepEqual(pose(phone.LOWER_START), raised, "Scrolling back restores the original phone pose");
  if (wide) {
    let previous = raised;
    for (let i = 1; i <= 100; i++) {
      const t = THREE.MathUtils.lerp(phone.LOWER_START, phone.HIDE_AT, i / 100);
      const current = pose(t);
      assert(current.x >= previous.x - .02 && current.y <= previous.y + .02, "The right wrist lowers in a continuous arc");
      assert(Math.abs(current.roll - previous.roll) < .02, "The handset stays upright while lowering");
      previous = current;
    }
    continue;
  }
  assert(phone.HIDE_AT <= CONFIG.mobile.DESK.INTERACTION_START, "The desk is clear before it responds to touch");
  const target = new THREE.Vector3();
  const screenWidth = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * CONFIG.scene.CAMERA_REST_Z * (1 + C.BROWSER_CHROME_HEIGHT_MULT) * C.PLANE_ASPECT;
  const { SLEEP_AT, WAKE_AT } = CONFIG.mobile.DESK;
  const SCREEN_WIDTH = mobileMonitorWidth(camera.aspect, false);
  const FOCUS_WIDTH = mobileMonitorWidth(camera.aspect, true);
  assert(SLEEP_AT < WAKE_AT && WAKE_AT <= phone.HIDE_AT, "The monitor starts while the hand finishes lowering");
  assert(SCREEN_WIDTH > .35 && FOCUS_WIDTH > SCREEN_WIDTH * 1.5 && FOCUS_WIDTH < 1, "The desk leaves room for a distinct close-up");
  const display = x => new THREE.Vector3(x * screenWidth, 0, C.PLANE_Z).project(camera);
  const sample = (zoom, time) => {
    frameMobileMonitor(camera, target, screenWidth, zoom, time);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  };
  sample(0, 0);
  assert(Math.abs(display(.5).x - SCREEN_WIDTH) < 1e-8, "The monitor starts centered at desk scale");
  const startView = camera.position.clone();
  sample(0, 2);
  assert(camera.position.distanceTo(startView) > 0, "The idle camera moves");
  assert(Math.abs(display(0).x) < .02 && Math.abs(display(.5).x) < .56, "Sway keeps the login in the middle");
  sample(1, 0);
  const resting = camera.position.clone();
  sample(1, 9);
  assert(resting.equals(camera.position), "The focused camera stays still");
  const left = display(-.5), right = display(.5);
  assert(Math.abs(left.x + FOCUS_WIDTH) < 1e-8 && Math.abs(right.x - FOCUS_WIDTH) < 1e-8, "The desktop fills the intended width symmetrically");
  assert(Math.abs(left.y - right.y) < 1e-8 && left.y > 0, "The CRT stays level with space for controls below it");
  for (const x of [-.179, .181]) {
    const control = new THREE.Vector3(x, -.229, .04).multiplyScalar(screenWidth / frame.screenWidth);
    control.z += C.PLANE_Z;
    control.project(camera);
    assert(Math.abs(control.x) < 1 && Math.abs(control.y) < 1, "Input and power controls remain reachable");
  }
}
for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844]]) {
  const camera = new THREE.PerspectiveCamera(CONFIG.scene.CAMERA_FOV, width / height, 0.1, 1000);
  const viewportHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * CONFIG.scene.CAMERA_REST_Z;
  const planeWidth = Math.max(viewportHeight * camera.aspect, viewportHeight * (1 + C.BROWSER_CHROME_HEIGHT_MULT) * C.PLANE_ASPECT);
  const scale = planeWidth / frame.screenWidth;
  const route = createWorkstationCameraPath(frame, settings, planeWidth, camera.aspect);
  const position = new THREE.Vector3(), target = new THREE.Vector3();
  const samples = [];
  for (let i = 0; i <= 100; i++) {
    route.sample(i / 100, position, target);
    samples.push([...position.toArray(), ...target.toArray()]);
    const native = position.clone().sub(new THREE.Vector3(0, 0, C.PLANE_Z)).divideScalar(scale).applyMatrix4(toScreen.clone().invert());
    assert(!mb.containsPoint(native) && !db.containsPoint(native) && !tb.containsPoint(native), "Camera clears physical assets");
  }
  for (let i = 100; i >= 0; i--) {
    route.sample(i / 100, position, target);
    assert.deepEqual([...position.toArray(), ...target.toArray()], samples[i], "Reverse scroll retraces exact poses");
  }
  assert(position.distanceTo(new THREE.Vector3(0, 0, CONFIG.scene.CAMERA_REST_Z)) < 1e-10, "Initial portfolio camera preserved");
  route.sample(1, camera.position, target);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const project = p => p.clone().applyMatrix4(toScreen).multiplyScalar(scale).add(new THREE.Vector3(0, 0, C.PLANE_Z)).project(camera);
  const corners = [-1, 1].map(side => project(new THREE.Vector3(C.DESK_POSITION.x + side * (db.max.x - db.min.x) / 2, db.max.y, db.max.z)));
  assert(Math.abs(corners[0].y - corners[1].y) < 1e-8, "Desk front edge is horizontal");
  const artworkCenters = artworks.map(([position]) => project(new THREE.Vector3(position.x, frame.supportY + position.y, position.z)));
  if (width > 1000) assert(artworkCenters.every(center => Math.abs(center.x) < 1 && Math.abs(center.y) < 1), "Both framed artworks remain visible");
  const screenCenter = project(localScreen.clone().applyMatrix4(monitorTransform));
  assert(Math.abs(screenCenter.x) < 0.8 && Math.abs(screenCenter.y) < 0.8, "CRT remains in frame");
  reports.push({ viewport: [width, height], screenCenter: screenCenter.toArray() });
  const studyAnchor = new THREE.Vector3(1.4, -0.6, 0.1);
  for (const progress of [0, 0.25, 0.5, 1]) {
    route.sample(1, camera.position, target);
    camera.up.set(0.2, 0.9, 0.3);
    camera.lookAt(target);
    applyCaseStudyCamera(camera, studyAnchor, 2, progress);
    assert(camera.getWorldDirection(new THREE.Vector3()).distanceTo(new THREE.Vector3(0, 0, -1)) < 1e-10, "Study handoff discards the workstation orientation at every flight stage");
    assert(camera.up.equals(new THREE.Vector3(0, 1, 0)), "Study handoff restores a complete upright pose");
    assert.equal(camera.aspect, width / height, "Study handoff preserves the active projection");
    if (progress === 1) {
      const projected = studyAnchor.clone().project(camera);
      assert(Math.abs(projected.x) < 1e-10 && Math.abs(projected.y) < 1e-10, "A study reached from the workstation is centered without a skewed projection");
    }
  }
}
console.log("PASS: monitor/display frame alignment, support, open-lid clearances, frontal framing, camera collision samples, exact reverse paths and complete study camera handoff at three viewport sizes.");
assert.equal(reports.length, 3);
