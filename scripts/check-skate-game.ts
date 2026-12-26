import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { BOARD_LENGTH } from "@/lib/skate/park";

const keyboard = new EventTarget();
Object.assign(globalThis, { window: keyboard, document: new EventTarget() });

function key(code: string, down: boolean, ctrlKey = false) {
  const event = new Event(down ? "keydown" : "keyup", { cancelable: true });
  keyboard.dispatchEvent(Object.assign(event, { code, ctrlKey }));
  return event.defaultPrevented;
}

function tap(code: string) {
  assert(key(code, true));
  assert(key(code, false));
}

function testRun(portrait = false) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(portrait, event => events.push(event));
  function run(seconds: number, fps = 120) {
    for (let i = 0; i < Math.round(seconds * fps); i++) game.update(1 / fps);
  }
  const tricks = () => events.flatMap(e => e.type === "trick" ? [e.name] : []);
  return { game, events, board: game.board, input: game.input, run, tricks };
}

const moves: [string, SkateFlick, string][] = [
  ["Space", "ollie", "Ollie"],
  ["KeyJ", "kickflip", "Kickflip"],
  ["KeyK", "shove", "Pop Shove-it"],
  ["KeyU", "heelflip", "Heelflip"],
  ["KeyI", "varial", "Varial Kickflip"],
  ["KeyO", "360", "360 Shove-it"],
];

for (const [code, flick, name] of moves) {
  const { board, input, events, run, tricks } = testRun();
  const dispose = input.bind();
  tap(code);
  run(.8);
  assert.deepEqual(tricks(), [name]);
  assert.deepEqual(events.map(e => e.type), ["pop", "trick", "land"]);
  assert.equal(board.mode, "ride");
  dispose();
  input.set("jump", true);
  run(.5);
  assert.equal(board.charge, 1);
  assert(Math.abs(board.pitch) > .1);
  input.flick(flick);
  run(.32);
  assert(board.y > .1 && !input.held("jump"));
  run(.5);
  assert.deepEqual(tricks(), [name, name]);
  assert.equal(events.at(-1)?.type, "land");
}

{
  const { input, tricks, run } = testRun();
  const dispose = input.bind();
  tap("KeyK");
  tap("KeyJ");
  run(.9, 10);
  assert.deepEqual(tricks(), ["Pop Shove-it", "Kickflip"]);
  dispose();
}

for (const [code, sign] of [["KeyA", -1], ["KeyD", 1]] as const) {
  const { board, input, game, run } = testRun();
  const dispose = input.bind();
  const start = board.x;
  tap(code);
  game.update(.1);
  const push = (board.x - start) * sign;
  assert(push > .006 && push < .02, "A tap between two 10 fps frames still pushes the board");
  run(.55);
  assert.equal(board.speed, 0);
  const stop = board.x;
  tap(code);
  tap(code);
  game.update(.1);
  assert((board.x - stop) * sign > push, "Repeated quick taps accumulate momentum");
  dispose();
}

{
  const { board, game, input, tricks, run } = testRun();
  const dispose = input.bind();
  key("ArrowRight", true);
  tap("KeyM");
  game.update(.1);
  assert.equal(board.mode, "manual");
  run(.3);
  tap("KeyL");
  game.update(.1);
  assert.equal(board.mode, "grind");
  assert.deepEqual(tricks(), ["Manual", "50-50 Grind"]);
  dispose();
}

{
  const { input, events, run } = testRun();
  const dispose = input.bind();
  assert(!key("KeyR", true, true));
  key("ArrowLeft", true);
  key("KeyA", true);
  key("ArrowLeft", false);
  assert.equal(input.x, -1);
  key("Space", true);
  run(.2);
  keyboard.dispatchEvent(new Event("blur"));
  run(.8);
  assert.equal(input.x, 0);
  assert.equal(events.length, 0);
  dispose();
  assert(!key("KeyJ", true));
}

for (const portrait of [false, true]) {
  const { board, input, events, run, tricks, game } = testRun(portrait);
  const dispose = input.bind();
  key("KeyD", true);
  key("KeyL", true);
  run(.65);
  assert.equal(board.mode, "grind");
  tap("KeyJ");
  run(.2);
  tap("KeyK");
  key("KeyM", true);
  run(.55);
  assert.equal(board.mode, "manual");
  assert.deepEqual(tricks(), ["50-50 Grind", "Kickflip", "Pop Shove-it", "Manual"]);
  assert(!events.some(e => e.type === "land"));
  assert(events.some(e => e.type === "hold" && e.points > 0));
  key("KeyM", false);
  run(.05);
  assert.equal(events.at(-1)?.type, "land");
  tap("KeyR");
  run(.1);
  assert.equal(events.at(-1)?.type, "reset");
  assert.equal(board.x, game.park.spawn.x);
  assert.equal(board.z, game.park.spawn.z);
  dispose();
}

{
  const { input, events, board, tricks, run } = testRun();
  input.stick(1, 0);
  input.set("grind", true);
  input.flick("shove");
  run(.7);
  assert.equal(board.mode, "grind");
  assert.deepEqual(tricks(), ["Pop Shove-it", "Boardslide"]);
  input.set("grind", false);
  run(.25);
  assert.equal(events.at(-1)?.type, "land");
}

{
  const { input, events, board, tricks, run } = testRun();
  input.flick("kickflip");
  run(.41);
  input.flick("varial");
  run(.23);
  assert.equal(board.mode, "bail");
  assert.deepEqual(tricks(), ["Kickflip"]);
  assert.equal(events.at(-1)?.type, "bail");
  run(SKATE.ride.bailTime);
  assert.equal(board.mode, "ride");
  assert.equal(board.y, board.ground);
}

for (const direction of [-1, 1]) {
  const { board, input, run, game, tricks } = testRun();
  input.stick(direction, 0);
  run(.63);
  const rail = game.park.rails.find(r => board.x >= r.x1 && board.x <= r.x2)!;
  assert(rail && Math.abs(board.z - rail.z1) > BOARD_LENGTH / 4);
  assert.equal(board.y, 0);
  input.set("grind", true);
  run(.13);
  assert.equal(board.mode, "grind");
  assert.deepEqual(tricks(), ["50-50 Grind"]);
}

for (const direction of [-1, 1]) {
  const { board, input, run, game, tricks } = testRun();
  const keyboard = game.park.gaps.find(gap => gap.name === "Keyboard Gap")!;
  board.x = keyboard.left + (direction > 0 ? .009 : .04);
  board.z = (keyboard.front + keyboard.back) / 2;
  board.y = board.ground = game.park.groundHeight(board.x, board.z);
  board.vx = direction * SKATE.ride.cruise;
  board.charge = 1;
  input.stick(direction, 0);
  input.flick("ollie");
  run(.8);
  assert.deepEqual(tricks(), ["Ollie", direction > 0 ? "Keyboard Gap" : "Stair Set"]);
}

{
  const { board, input, run, tricks } = testRun();
  input.stick(1, 0);
  run(1.75);
  assert(board.mode === "air" && board.vx < 0);
  input.flick("varial");
  run(.7);
  assert.deepEqual(tricks(), ["Varial Kickflip", "Quarter Air"]);
}

{
  const { input, board, game, run } = testRun();
  input.stick(-1, 0);
  run(1.1);
  input.stick(0, -1);
  run(.45);
  input.stick(1, 0);
  run(2);
  const [monitor] = game.park.walls;
  assert(board.z < monitor.front && board.x <= monitor.left);
}

function line(fps: number) {
  const { board, input, events, run } = testRun();
  input.stick(1, 0);
  input.set("grind", true);
  run(.7, fps);
  input.flick("heelflip");
  run(.8, fps);
  return { board, events };
}

assert.deepEqual(line(30), line(120));
assert.deepEqual(line(60), line(120));

for (const aspect of [390 / 844, 3 / 4, 16 / 9, 21 / 9]) {
  const { game, board, input } = testRun(aspect < 1);
  const lens = new SkateCamera();
  const camera = new PerspectiveCamera(lens.fov, aspect, .001, 10);
  const point = new Vector3();
  let launched = false;
  for (let frame = 0; frame < 600; frame++) {
    if (frame % 210 === 0) input.stick(frame === 210 ? -1 : 1, 0);
    if (frame === 240 || frame === 460) input.flick("varial");
    const previousX = board.x;
    game.update(1 / 60);
    assert(Math.abs(previousX - board.x) < .012);
    assert(board.y >= board.ground - 1e-8);
    if (board.mode === "air" && board.y > .14) launched = true;
    const { position, target } = lens.update(board, 1 / 60, aspect);
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const end of [-1, 1]) {
      point.set(board.x + end * BOARD_LENGTH / 2, board.y, board.z).project(camera);
      assert(Math.abs(point.x) < .84 && Math.abs(point.y) < .8 && Math.abs(point.z) < 1);
    }
  }
  assert(launched, "Quarter pipe launches a moving board back into the park");
}

console.log("PASS: fingerboard keyboard and flick tricks, chained grinds, manual, bail recovery, CRT collisions and responsive camera.");
