import { testPark } from "./skate-test-park";
import { pushCadence } from "./skate-test-drive";
import assert from "node:assert/strict";
import { Euler, PerspectiveCamera, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { focusDesktopMonitor } from "@/lib/workstationFrame";
import { occludes } from "@/components/Skate/Sightline";
import { BOARD_LENGTH, contains, rampHeight } from "@/lib/skate/park";
import { SkateCamera, type SkateShot } from "@/lib/skate/camera";
import { SkateGame } from "@/lib/skate/game";
import { FlickDrag, FlickStroke, moves, readStroke } from "@/lib/skate/gesture";
import { SkateInput } from "@/lib/skate/input";
import { SkateScore } from "@/lib/skate/score";

const tests = [
  ["ollie", false, [[0, 0], [1, -70]]],
  ["ollie", false, [[0, 0], [-4, 60], [3, 10], [0, -50]]],
  ["ollie", true, [[0, 0], [1, 70]]],
  ["kickflip", false, [[0, 0], [-55, -65]]],
  ["kickflip", false, [[0, 0], [0, 60], [-60, 0]]],
  ["kickflip", true, [[0, 0], [-55, 65]]],
  ["heelflip", false, [[0, 0], [56, -63]]],
  ["heelflip", true, [[0, 0], [22, 24], [56, 63]]],
  ["frontShove", false, [[0, 0], [55, -10]]],
  ["shove", false, [[0, 0], [-45, 10]]],
  ["shove", false, [[0, 0], [0, 60], [-60, 60]]],
  ["frontShove", false, [[0, 0], [2, 60], [60, 63]]],
  ["360", false, [[0, 0], [-38, -7], [-51, -38], [-35, -63], [0, -74]]],
  ["front360", false, [[0, 0], [38, -7], [51, -38], [35, -63], [0, -74]]],
  ["360", true, [[0, 0], [-47, 42], [0, 84]]],
  ["front360", true, [[0, 0], [47, 42], [0, 84]]],
  ["360", false, [[0, 0], [46, 0], [46, -46], [0, -46], [0, 0]]],
  ["front360", false, [[0, 0], [-46, 0], [-46, -46], [0, -46], [0, 0]]],
  ["varialHeel", false, [[0, 0], [32, 54], [60, 2]]],
  ["varial", false, [[0, 0], [-34, 54], [-68, 0]]],
] as const;

for (const [move, nose, path] of tests) {
  for (const scale of [.6, 1, 3.2]) {
    const score = new SkateScore({ score: 0, line: "" }, () => {});
    const game = new SkateGame(testPark(false), event => score.accept(event));
    const stroke = new FlickDrag(game.input);
    for (const [x, y] of path) {
      stroke.add(240 + x * scale, 188 + y * scale);
      stroke.preview();
      assert.equal(game.input.trick, null, "Reversing the stroke must not pop the board");
    }
    const label = nose ? move === "ollie" ? "Nollie" : "Nollie " + moves[move] : moves[move];
    assert.equal(stroke.move, move, "Recognize " + JSON.stringify(path));
    assert.equal(readStroke(stroke.points), move);
    assert.equal(stroke.nose, nose);
    assert.equal(stroke.preview(), label);
    game.update(.11);
    assert(game.board.charge > 0);
    assert(nose ? game.board.pitch < 0 : game.board.pitch > 0);
    stroke.finish();
    assert.equal(game.input.trick, move);
    assert.equal(game.input.nose, nose);
    assert(!game.input.charging);
    for (let i = 0; i < 80; i++) game.update(1 / 60);
    assert.equal(score.status, "landing");
    assert.deepEqual(score.tricks, [label]);
  }
}
assert.equal(readStroke([]), null);
assert.equal(readStroke([{ x: 0, y: 1 }, { x: 5, y: 7 }]), null);
assert.equal(readStroke([{ x: 0, y: 1 }, { x: 5, y: 68 }]), "ollie");
assert.equal(readStroke([{ x: 0, y: 0 }, { x: -9, y: -9 }]), "kickflip");
const long = new FlickStroke();
for (let i = 0; i < 500; i++) long.add(i * 2, -i * 3);
assert.equal(long.move, "heelflip");
assert(long.points.length <= SKATE.gesture.maxSamples);

function drag(input: SkateInput, dx: number, dy: number) {
  const stroke = new FlickDrag(input);
  stroke.add(80, 90);
  stroke.add(80 + dx, 90 + dy, true);
  stroke.preview();
  return stroke;
}

for (const [first, next, name] of [
  ["kickflip", "kickflip", "Double Kickflip"], ["shove", "kickflip", "Varial Kickflip"],
  ["frontShove", "kickflip", "Hardflip"], ["shove", "heelflip", "Inward Heelflip"],
  ["frontShove", "heelflip", "Varial Heelflip"], ["360", "kickflip", "Tre Flip"],
  ["front360", "heelflip", "Laser Flip"],
] as const) {
  for (const delay of [0, .12]) {
    const score = new SkateScore({ score: 0, line: "" }, () => {});
    const game = new SkateGame(testPark(false), event => score.accept(event));
    for (const move of [first, next]) {
      const path = tests.find(([candidate, nose]) => candidate === move && !nose)![2];
      const stroke = new FlickDrag(game.input);
      for (const [x, y] of path) {
        stroke.add(x, y);
        stroke.preview();
      }
      stroke.finish();
      game.update(delay);
    }
    for (let i = 0; i < 80; i++) game.update(1 / 60);
    assert.deepEqual(score.tricks, [name]);
  }
}
{
  const score = new SkateScore({ score: 0, line: "" }, () => {});
  const game = new SkateGame(testPark(false), event => score.accept(event));
  drag(game.input, 0, 40).finish();
  game.update(.125);
  drag(game.input, -50, -40).finish();
  for (let i = 0; i < 80; i++) game.update(1 / 60);
  assert.deepEqual(score.tricks, ["Nollie", "Late Kickflip"]);
}
{
  const game = new SkateGame(testPark(false), () => {});
  const { input, board } = game;
  const stroke = drag(input, 0, 62);
  game.update(.13);
  assert(board.pitch < 0);
  const charge = board.charge;
  stroke.add(-6, 48);
  assert.equal(stroke.preview(), "Kickflip");
  game.update(.08);
  assert(board.pitch > 0 && board.charge > charge);
  assert.equal(board.mode, "ride");
  stroke.finish(true);
  stroke.finish();
  drag(input, 3, 2).finish();
  game.update(.07);
  assert.equal(board.charge, 0);
  assert.equal(board.mode, "ride");
  assert(!input.charging);
  const stale = drag(input, -25, -40);
  input.clear();
  stale.finish();
  assert.equal(input.trick, null);
}
{
  const input = new SkateInput();
  drag(input, -25, 30).finish();
  drag(input, 40, 0).finish();
  drag(input, 25, -30).finish();
  for (const [trick, nose] of [["kickflip", true], ["frontShove", false], ["heelflip", false]] as const) {
    assert.equal(input.trick, trick);
    assert.equal(input.nose, nose);
    input.finishTick();
  }
  assert.equal(input.trick, null);
}
{
  const input = new SkateInput();
  const keyboard = new EventTarget();
  const globals = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
  const unbind = input.bind();
  try {
    const stroke = drag(input, 32, -40);
    keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyV" }));
    assert.equal(stroke.preview(), "Heelflip");
    keyboard.dispatchEvent(Object.assign(new Event("keyup"), { code: "KeyV" }));
    assert.equal(stroke.preview(), "Heelflip");
    assert(!input.nose && input.charging && !input.trick);
    keyboard.dispatchEvent(new Event("blur"));
    stroke.finish();
    assert(!input.charging && !input.trick);
    assert.equal(input.trace.phase, "idle");
  } finally {
    unbind();
    Object.assign(globalThis, globals);
  }
}

const camera = new PerspectiveCamera();
function project(view: SkateShot, aspect: number, x: number, y: number, z: number) {
  camera.position.copy(view.position);
  camera.lookAt(view.target);
  camera.fov = view.fov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return new Vector3(x, y, z).project(camera);
}

for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1, .77, .46]) {
  const { CAMERA_END, PLANE_Z, PLANE_ASPECT, TV_FOCUS } = CONFIG.workstation;
  const view = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  const position = new Vector3().copy(CAMERA_END);
  position.z += PLANE_Z;
  const center = new Vector3(0, 0, PLANE_Z);
  let fill = 0;
  for (let frame = 0; frame <= 45; frame++) {
    view.position.copy(position);
    view.lookAt(center);
    focusDesktopMonitor(view, .352, frame / 45);
    view.updateMatrixWorld();
    const corner = new Vector3(.176, .176 / PLANE_ASPECT, PLANE_Z).project(view);
    assert(corner.x > fill && corner.x <= TV_FOCUS.SCREEN_WIDTH + 1e-6);
    assert(corner.y <= TV_FOCUS.SCREEN_HEIGHT + 1e-6);
    fill = corner.x;
  }
  assert(Math.abs(fill - Math.min(TV_FOCUS.SCREEN_WIDTH, TV_FOCUS.SCREEN_HEIGHT * PLANE_ASPECT / aspect)) < 1e-6);
}

for (const portrait of [false, true]) {
  const score = new SkateScore({ score: 0, line: "" }, () => {});
  const game = new SkateGame(testPark(portrait), event => score.accept(event));
  const { board, input } = game;
  const rig = new SkateCamera(game.park);
  rig.update(board, 1 / 60);
  input.set("up", true);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < 540 && score.count < 2; i++) {
    input.set("left", i >= 146 && i < 224);
    score.update(1 / 60);
    game.update(1 / 60);
    rig.update(board, 1 / 60);
    const chase = project(rig.chase, 4 / 3, board.x, board.y + .007, board.z);
    assert(Math.abs(chase.x) < .6 && Math.abs(chase.y) < .82, "Board visible on CRT at " + i);
    min = Math.min(min, chase.y);
    max = Math.max(max, chase.y);
  }
  assert(min < -.2 && max < .55);
  assert(score.points >= 2000, "Both CRT rewards form one line");
}

{
  const { board, park } = new SkateGame(testPark(false), () => {});
  const rig = new SkateCamera(park);
  rig.update(board, .1);
  const initial = rig.chase.position.clone();
  board.yaw += Math.PI;
  board.roll += Math.PI;
  rig.update(board, .1);
  assert(rig.chase.position.equals(initial), "Deck spin cannot rotate the chase camera");
  board.heading = Math.PI;
  rig.update(board, 1 / 60);
  assert(rig.chase.position.distanceTo(initial) < .08, "A new heading eases into view");
}
{
  const { board, park } = new SkateGame(testPark(false), () => {});
  const eye = new Vector3().copy(CONFIG.workstation.CAMERA_END);
  const bridge = park.ramps.find(part => part.kind === "bridge" && part.left > 0)!;
  const crt = park.walls.find(part => part.name === "CRTMonitor")!;
  assert(!occludes(crt, board, eye));
  Object.assign(board, { x: .06, z: park.tunnel.line });
  assert(occludes(crt, board, eye));
  Object.assign(board, { x: -.6, z: -.3 });
  assert(!occludes(crt, board, eye));
  Object.assign(board, { x: 1.1, z: -.334 });
  assert(occludes(bridge, board, eye));
  board.y = board.ground = rampHeight(bridge, board.x, board.z);
  assert(!occludes(bridge, board, eye), "A bridge never cuts out beneath its rider");
}

for (const path of ["rail", "manual", "powerslide", "roof"]) {
  const score = new SkateScore({ score: 0, line: "" }, () => {});
  const game = new SkateGame(testPark(false), event => score.accept(event));
  const { board, input } = game;
  const lens = new SkateCamera(game.park);
  const rotation = new Euler();
  const tip = new Vector3();
  input.set("up", true);
  let samples = 0;
  for (let frame = 0; frame < 480; frame++) {
    if (path === "rail") {
      if (frame === 71) input.flick("kickflip");
      if (frame === 110) input.flick("heelflip");
    } else if (path === "roof") {
      input.set("left", frame >= 146 && frame < 224);
    } else {
      if (frame === 28) input.flick("kickflip");
      input.set("left", path === "powerslide" && frame >= 28 && frame < 55);
      input.set("manual", path === "manual" && frame >= 33 && frame < 115);
    }
    score.update(1 / 60);
    game.update(1 / 60);
    const { chase } = lens.update(board, 1 / 60);
    if (!score.points) continue;
    rotation.set(board.roll, board.yaw, board.pitch, "YZX");
    for (const end of [-1, 1]) {
      tip.set(end * BOARD_LENGTH / 2, 0, 0).applyEuler(rotation).add(board);
      const p = project(chase, 4 / 3, tip.x, tip.y + .007, tip.z);
      assert(p.y > -.65, path + " stays above the combo on frame " + frame);
    }
    samples++;
  }
  assert(samples > 75, path + " must score on the tested route");
}

for (const boost of [false, true]) {
  const game = new SkateGame(testPark(false), () => {});
  const { board, input, park } = game;
  const rig = new SkateCamera(park);
  input.set("up", true);
  const push = pushCadence(input, 1 / 60);
  input.set("jump", true);
  let vertical = false;
  const last = new Vector3();
  for (let frame = 0; frame < 300; frame++) {
    if (boost && input.held("jump")) push();
    if (board.y > .067 && input.held("jump")) input.set("jump", false);
    game.update(1 / 60);
    rig.update(board, 1 / 60);
    const shot = rig.chase;
    const p = project(shot, 4 / 3, board.x, board.y, board.z);
    assert(Math.abs(p.x) < .7 && Math.abs(p.y) < .85, "The board stays visible through the return");
    if (frame) assert(shot.position.distanceTo(last) < .14, "No camera jump when the leading truck changes");
    last.copy(shot.position);
    if (board.mode === "air" && Math.abs(board.vy) < .06) {
      const rail = project(shot, 4 / 3, park.bounds.right, .107, board.z);
      assert(Math.abs(rail.x) < .95 && Math.abs(rail.y) < .95, "The same shot frames both the lip and apex");
      vertical = true;
    }
  }
  assert(vertical);
}


for (const portrait of [false, true]) {
  const { board, park } = new SkateGame(testPark(portrait), () => {});
  const rig = new SkateCamera(park);
  for (const heading of [0, Math.PI]) {
    const { left, right, line, height } = park.tunnel;
    rig.reset();
    for (let i = 0; i <= 80; i++) {
      const t = heading ? 1 - i / 80 : i / 80;
      Object.assign(board, { x: left + (right - left) * t, z: line, heading, crouch: Math.sin(Math.PI * t) });
      const { chase } = rig.update(board, 1 / 60);
      assert(chase.position.y > .01 && chase.position.y < height);
      assert(Math.abs(chase.position.z - line) < .008);
      assert((board.x - chase.position.x) * Math.cos(heading) > .05);
      const p = project(chase, 4 / 3, board.x, board.y + .006, board.z);
      assert(Math.abs(p.x) < .25 && Math.abs(p.y) < .4);
    }
  }
}

for (const front of [true, false]) {
  const game = new SkateGame(testPark(false), () => {});
  const { board, park, input } = game;
  const rig = new SkateCamera(park);
  const x = front ? .08 : park.bounds.left + .05;
  const z = front ? park.bounds.front - .05 : -.041;
  Object.assign(board, { x, z, heading: front ? -Math.PI / 2 : Math.PI });
  input.set("up", true);
  let falling = false;
  const previous = new Vector3();
  for (let i = 0; i < 145; i++) {
    game.update(1 / 120);
    const { chase } = rig.update(board, 1 / 120);
    if (board.mode === "fall") {
      falling = true;
      if (board.fallTime <= SKATE.fall.end) {
        const p = project(chase, 4 / 3, board.x, board.y, board.z);
        assert(Math.abs(p.x) < .6 && Math.abs(p.y) < .86, "Dissolve stays in frame");
      }
      if (chase.position.y < 0) {
        assert(front ? chase.position.z > park.bounds.front : chase.position.x < park.bounds.left);
      }
      if (board.fallTime > .6) assert(chase.position.distanceTo(previous) < .00001);
    }
    previous.copy(chase.position);
  }
  assert(falling);
}

for (const fps of [30, 60, 120]) {
  for (const [turn, straight, charge, release] of [[12, 90, 153, 167], [16, 97, 162, 171]]) {
    const game = new SkateGame(testPark(false), () => {});
    const { board, park, input } = game;
    const rig = new SkateCamera(park);
    input.set("up", true);
    let visible = 0;
    for (let i = 0; i < 300; i++) {
      input.set("right", i >= turn && i < straight);
      input.set("jump", i >= charge && i < release);
      game.update(SKATE.ride.tick);
      if (i % (120 / fps)) continue;
      const { chase } = rig.update(board, 1 / fps);
      if (board.mode !== "fall" || board.fallTime > SKATE.fall.end) continue;
      const eye = chase.position;
      const intersection = eye.y <= 0 ? eye.z : eye.z + (board.z - eye.z) * eye.y / (eye.y - board.y);
      assert(intersection >= park.bounds.front, "The desk never obscures a fall after a jump");
      const p = project(chase, 4 / 3, board.x, board.y, board.z);
      assert(Math.abs(p.x) < .75 && Math.abs(p.y) < .95);
      visible++;
    }
    assert(visible >= fps * .4);
  }
}

for (const portrait of [false, true]) {
  for (const gap of [false, true]) {
    const score = new SkateScore({ score: 0, line: "" }, () => {});
    const game = new SkateGame(testPark(portrait), event => score.accept(event));
    const { board, park, input } = game;
    const rig = new SkateCamera(park);
    const x = park.roof.right - .025, z = -.515;
    const y = park.groundHeight(x, z);
    Object.assign(board, { x, y, ground: y, z, heading: Math.PI });
    input.set("up", true);
    input.set("crouch", true);
    const push = pushCadence(input);
    input.set("jump", true);
    let landed = false;
    for (let i = 0; i < (gap ? 380 : 170); i++) {
      if (input.held("jump")) push();
      if (board.x < (gap ? -.134 : -.045)) input.set("jump", false);
      game.update(SKATE.ride.tick);
      const { chase } = rig.update(board, SKATE.ride.tick);
      const eye = chase.position;
      assert(!contains(park.cabinet, eye.x, eye.z) || eye.y >= park.cabinet.height);
      if (board.mode === "ride" && contains(park.cabinet, board.x, board.z)) {
        assert.equal(board.y, park.cabinet.height);
        landed = true;
      }
      if (board.mode === "fall" && board.fallTime <= board.fallEnd) {
        assert(board.y >= -SKATE.fall.depth);
        const point = project(chase, 4 / 3, board.x, board.y, board.z);
        assert(Math.abs(point.x) < .75 && Math.abs(point.y) < .95);
      }
    }
    assert.equal(landed, gap);
    assert.equal(score.tricks.includes("Vinyl Gap"), gap, "Only an actual cabinet landing completes the transfer");
  }
}

{
  const game = new SkateGame(testPark(false), () => {});
  const { board, park, input } = game;
  const rig = new SkateCamera(park);
  const z = -.465;
  const y = park.groundHeight(board.x, z);
  Object.assign(board, { y, ground: y, z, heading: Math.PI });
  input.set("up", true);
  let turned = false;
  for (let i = 0; i < 400; i++) {
    game.update(SKATE.ride.tick);
    const { position: eye } = rig.update(board, SKATE.ride.tick).chase;
    assert(!contains(park.cabinet, eye.x, eye.z));
    assert(!contains(park.cabinet, board.x, board.z));
    if (board.vx > .2 && board.x < -.45) turned = true;
  }
  assert(turned, "The quarter at the cabinet returns a downhill ride to the CRT");
}

{
  const game = new SkateGame(testPark(false), () => {});
  const { board, park, input } = game;
  const rig = new SkateCamera(park);
  Object.assign(board, { x: 1.015, heading: Math.PI / 2 });
  input.set("up", true);
  const push = pushCadence(input, 1 / 60);
  input.set("grind", true);
  let rode = false;
  for (let i = 0; i < 175; i++) {
    push();
    game.update(1 / 60);
    const { position } = rig.update(board, 1 / 60).chase;
    assert(position.z >= park.bounds.back && position.x <= park.bounds.right);
    if (board.wallRide) rode = true;
  }
  assert(rode);
}

console.log("PASS: pointer paths, scored mouse tricks, CRT focus, roof combo, tunnel and falling camera.");
