import { testPark } from "./skate-test-park";
import { pushCadence } from "./skate-test-drive";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BalanceDrag, FlickDrag } from "@/lib/skate/gesture";
import type { SkateInput } from "@/lib/skate/input";
import { BOARD_LENGTH } from "@/lib/skate/park";

const { ride } = SKATE;
const { tick } = ride;
const brakingDistance = (speed: number) => speed ** 2 / (2 * ride.braking);

const keyboard = new EventTarget();
Object.assign(globalThis, { window: keyboard, document: new EventTarget() });

function key(code: string, down: boolean, ctrlKey = false) {
  const event = new Event(down ? "keydown" : "keyup", { cancelable: true });
  keyboard.dispatchEvent(Object.assign(event, { code, ctrlKey }));
  return event.defaultPrevented;
}

function tap(code: string) {
  assert.equal(key(code, true), !code.startsWith("Shift"));
  assert.equal(key(code, false), !code.startsWith("Shift"));
}

const motions = {
  ollie: [[0, -72]], kickflip: [[-55, -70]], heelflip: [[55, -70]], shove: [[-60, 0]],
  varial: [[0, 56], [-60, 56], [-60, -36]], "360": [[0, 56], [-60, 56], [0, -36]],
} as const;

function draw(input: SkateInput, move: keyof typeof motions, drag = new FlickDrag(input)) {
  drag.add(0, 0);
  for (const [x, y] of motions[move]) drag.add(x, y);
  assert.equal(drag.move, move);
  drag.finish();
}

function testRun(portrait = false) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(testPark(portrait), event => events.push(event));
  const { board, input } = game;
  function run(seconds: number, fps = 1 / tick) {
    for (let i = 0; i < Math.round(seconds * fps); i++) game.update(1 / fps);
  }
  const tricks = () => events.flatMap(e => e.type === "trick" ? [e.name] : []);
  function until(done: () => boolean, target: string, seconds = 9) {
    for (let i = 0; i < Math.ceil(seconds / tick); i++) {
      if (done()) return;
      game.update(tick);
    }
    const { x, y, z, speed, heading, mode } = board;
    assert.fail(`Unable to reach ${target}: ${JSON.stringify({ x, y, z, speed, heading, mode, tricks: tricks() })}`);
  }
  function face(target: number) {
    until(() => {
      const error = target - board.heading;
      input.stick(Math.max(-1, Math.min(1, -error * 2)), 0);
      return Math.abs(error) < .001;
    }, `heading ${target}`);
    input.stick(0, 0);
  }
  function rideTo(x: number, z: number) {
    face(Math.atan2(board.z - z, x - board.x));
    input.set("up", true);
    until(() => Math.hypot(board.x - x, board.z - z) < brakingDistance(board.speed) + .004,
      `braking point before ${x}, ${z}`);
    input.set("up", false);
    input.set("brake", true);
    until(() => board.speed < .001, `stop at ${x}, ${z}`);
    input.set("brake", false);
    assert(Math.hypot(board.x - x, board.z - z) < BOARD_LENGTH / 3);
  }
  function grindLowRail(boost = false) {
    const rail = game.park.rails[0];
    if (boost) for (let i = 0; i < 3; i++) {
      tap("KeyW");
      run(.17);
    }
    key("KeyW", true);
    const time = (ride.ollie + Math.sqrt(ride.ollie ** 2 - 2 * ride.gravity * rail.y)) / ride.gravity;
    until(() => board.x >= rail.x1 + BOARD_LENGTH / 2 - board.speed * time, "ollie before low rail");
    if (boost) assert(board.speed > ride.cruise);
    assert.equal(board.mode, "ride");
    draw(input, "ollie");
    until(() => board.mode === "grind", "landing on low rail", 1);
    assert.deepEqual(tricks(), ["Ollie", "50-50 Grind"]);
    return rail;
  }
  return { game, events, board, input, run, tricks, until, face, rideTo, grindLowRail };
}

{
  const { input, events, run } = testRun();
  const dispose = input.bind();
  for (const code of ["KeyE", "KeyQ", "KeyB", "KeyN", "KeyV", "KeyH", "KeyM", "KeyY"]) {
    assert(!key(code, true));
    assert(!key(code, false));
  }
  run(1);
  assert.deepEqual(events, []);
  dispose();
}

for (const portrait of [false, true]) {
  const { input, events, board, run } = testRun(portrait);
  const dispose = input.bind();
  const start = board.x;
  const yaw = board.yaw;
  const swap = portrait ? "ShiftRight" : "ShiftLeft";
  key(swap, true);
  run(.5);
  assert(Math.cos(board.heading) > .999);
  keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: swap, repeat: true }));
  key(swap, false);
  run(tick);
  assert(Math.cos(board.heading) < -.999);
  assert.equal(board.x, start);
  assert.equal(board.yaw, yaw);
  assert.equal(board.charge, 0);
  key("KeyW", true);
  run(.35);
  assert(board.x < start && board.vx < -.2);
  const speed = board.speed;
  tap(swap);
  run(tick);
  assert(Math.cos(board.heading) > .999);
  assert(board.vx < 0 && board.speed > speed - .02, "Switching ends preserves momentum");
  run(.55);
  assert(board.vx > .2 && !board.braking);
  assert.deepEqual(events, []);
  dispose();
}

{
  const { input, events, board, run, game } = testRun();
  const dispose = input.bind();
  key("KeyS", true);
  run(.5);
  const speed = board.speed;
  assert(board.vx < -.2);
  key("KeyS", false);
  tap("ShiftRight");
  key("KeyW", true);
  run(.05);
  assert(board.speed > speed && board.vx < -speed && !board.braking);
  assert(game.saveCheckpoint());
  key("KeyW", false);
  tap("ShiftRight");
  run(tick);
  tap("KeyR");
  run(tick);
  assert(Math.cos(board.heading) < -.999);
  assert.deepEqual(events.map(event => event.type), ["reset"]);
  dispose();
}

{
  const { input, board, tricks, run, until } = testRun();
  const dispose = input.bind();
  key("KeyW", true);
  run(.42);
  draw(input, "kickflip");
  run(.1);
  tap("ShiftLeft");
  until(() => board.mode === "ride", "landing before changing the leading truck");
  run(tick);
  assert(Math.cos(board.heading) < -.99);
  assert.deepEqual(tricks(), ["Kickflip"]);
  tap("ShiftLeft");
  run(tick);
  assert(Math.cos(board.heading) > .99);
  dispose();
}

const moves: [keyof typeof motions, string][] = [
  ["ollie", "Ollie"],
  ["kickflip", "Kickflip"],
  ["shove", "Pop Shove-it"],
  ["heelflip", "Heelflip"],
  ["varial", "Varial Kickflip"],
  ["360", "360 Shove-it"],
];

for (const [flick, name] of moves) {
  const { board, input, events, run, tricks, until } = testRun();
  const dispose = input.bind();
  draw(input, flick);
  run(.8);
  assert.deepEqual(tricks(), [name]);
  assert(events.some(e => e.type === "trick" && e.stationary));
  assert.deepEqual(events.map(e => e.type), ["pop", "trick", "land"]);
  assert.equal(board.mode, "ride");
  dispose();
  input.set("jump", true);
  until(() => board.charge === 1, "full ollie charge", 1);
  assert.equal(board.charge, 1);
  assert(Math.abs(board.pitch) > .1);
  input.flick(flick);
  until(() => board.mode === "air" && board.vy <= 0, "jump apex", 1);
  assert(board.y > .9 * ride.charged ** 2 / (2 * ride.gravity) && !input.held("jump"));
  until(() => board.mode === "ride", "landing", 1);
  assert.deepEqual(tricks(), [name, name]);
  assert.equal(events.at(-1)?.type, "land");
}

{
  const { input, tricks, run } = testRun();
  const dispose = input.bind();
  draw(input, "shove");
  draw(input, "kickflip");
  run(.9, 10);
  assert.deepEqual(tricks(), ["Varial Kickflip"]);
  dispose();
}

for (const [code, sign] of [["KeyW", 1], ["KeyS", -1]] as const) {
  const { board, input, run } = testRun();
  const dispose = input.bind();
  const start = board.x;
  tap(code);
  run(.2, 10);
  const push = (board.x - start) * sign;
  assert(push > .004 && push < BOARD_LENGTH / 2, "A quick push is captured at 10 fps");
  assert(board.speed > 0, "Coast after releasing the drive key");
  key("KeyW", true);
  key("KeyS", true);
  run(.2);
  assert.equal(board.speed, 0);
  key("KeyS", false);
  key("KeyW", false);
  const stop = board.x;
  tap(code);
  tap(code);
  run(.2, 10);
  assert((board.x - stop) * sign > push);
  dispose();
}

for (const [code, sign] of [["KeyA", 1], ["KeyD", -1]] as const) {
  const { board, input, game, run, until } = testRun();
  const dispose = input.bind();
  tap(code);
  run(.2);
  assert(board.heading * sign > .02 && board.heading * sign < .2);
  assert.equal(board.x, game.park.spawn.x);
  key(code, true);
  until(() => board.heading * sign >= Math.PI / 2 - ride.pivot / ride.steerRelease, "quarter turn", 2);
  key(code, false);
  run(.3);
  assert(Math.abs(board.heading * sign - Math.PI / 2) < .07);
  key("KeyW", true);
  run(.1);
  assert(board.vz * sign < 0 && Math.abs(board.vx) < .03, "W follows the rotated nose");
  key("KeyW", false);
  key("KeyS", true);
  run(.16);
  assert(board.vz * sign > 0 && Math.abs(board.vx) < .03, "S brakes and rolls backwards");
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
  const drag = new FlickDrag(input);
  drag.add(0, 0);
  run(.2);
  keyboard.dispatchEvent(new Event("blur"));
  draw(input, "ollie", drag);
  run(.8);
  assert.equal(input.x, 0);
  assert.equal(events.length, 0);
  dispose();
  assert(!key("KeyJ", true));
}

{
  const { board, input, events, run, tricks, until } = testRun();
  const dispose = input.bind();
  key("KeyW", true);
  until(() => board.vx >= ride.cruise * .99, "cruising speed", 1);
  input.set("jump", true);
  run(.15);
  input.cancelJump();
  run(.1);
  assert.equal(events.length, 0);
  assert.equal(board.charge, 0);
  const start = board.x;
  input.set("jump", true);
  run(.15);
  input.flick("kickflip");
  until(() => events.some(e => e.type === "land"), "moving kickflip landing", 1);
  assert(board.x > start + BOARD_LENGTH * 3 && board.vx > ride.cruise * .9);
  assert.deepEqual(tricks(), ["Kickflip"]);
  assert(events.some(e => e.type === "trick" && !e.stationary));
  assert(Math.abs(board.roll) < .02, "No extra turn on catch");
  dispose();
}

{
  const { board, input, run, tricks } = testRun();
  input.stick(0, -1);
  run(.25);
  input.flick("shove");
  run(.7);
  assert.deepEqual(tricks(), ["Pop Shove-it"]);
  assert(Math.abs(board.yaw - Math.PI) < .01);
  assert.equal(board.heading, 0);
  assert(board.vx > ride.cruise * .9, "Shove-it swaps the ends of the deck without reversing drive");
}

function peakTurnRate(boost: boolean) {
  const { input, board, until } = testRun();
  const push = pushCadence(input);
  input.set("up", true);
  until(() => {
    if (boost) push();
    return board.x >= .48;
  }, "clear stretch before the rail");
  input.set("up", true);
  input.set("right", true);
  let peak = 0, previous = board.heading;
  until(() => {
    peak = Math.max(peak, Math.abs(board.heading - previous) / tick);
    previous = board.heading;
    return board.heading <= -Math.PI / 7;
  }, "carving into a right turn", 1);
  return peak;
}

const normalTurn = peakTurnRate(false);
assert(normalTurn > 1 && normalTurn < Math.PI, "Cruising cannot snap through a half turn in under a second");
assert(peakTurnRate(true) < normalTurn * .9, "The turning radius opens up at high speed");

for (const portrait of [false, true]) {
  const { input, board, game, until, events } = testRun(portrait);
  const dispose = input.bind();
  key("KeyW", true);
  until(() => {
    assert.equal(board.mode, "ride", "Riding under the rail cannot pop or start a grind");
    assert.equal(board.y, board.ground);
    return board.x > game.park.rails[0].x2 + BOARD_LENGTH;
  }, "ride past the entire low rail");
  assert.deepEqual(events, []);
  dispose();
}

for (const grind of [false, true]) {
  const { input, board, game, until, tricks } = testRun();
  const rail = game.park.rails[0];
  input.set("up", true);
  until(() => board.x >= rail.x1 - BOARD_LENGTH * 2, "kickflip approach");
  input.flick("kickflip");
  until(() => board.vy < 0, "descending above rail height", 1);
  assert(board.y > rail.y && board.mode === "air");
  if (!grind) board.z += .04;
  until(() => board.mode !== "air", "landing on or alongside the rail", 1);
  assert.equal(board.mode, grind ? "grind" : "ride");
  assert.equal(board.y, grind ? rail.y : rail.base);
  assert.deepEqual(tricks(), grind ? ["Kickflip", "50-50 Grind"] : ["Kickflip"]);
}

for (const portrait of [false, true]) {
  const { input, events, run, until, tricks, board, game, grindLowRail } = testRun(portrait);
  const dispose = input.bind();
  grindLowRail();
  until(() => events.some(e => e.type === "hold" && e.points > 0), "grind hold", 1);
  draw(input, "kickflip");
  until(() => tricks().includes("Kickflip"), "kickflip out of the grind", 1);
  draw(input, "shove");
  const manual = new BalanceDrag(input, 0, 0);
  manual.add(0, 54);
  until(() => board.mode === "manual", "manual catch", 1);
  assert.deepEqual(tricks(), ["Ollie", "50-50 Grind", "Kickflip", "Late Shove-it", "Manual"]);
  assert(!events.some(e => e.type === "land"));
  manual.finish();
  until(() => board.mode === "ride", "manual release", 1);
  assert.equal(events.at(-1)?.type, "land");
  tap("KeyR");
  run(tick);
  assert.equal(events.at(-1)?.type, "reset");
  const approach = board.x;
  assert(approach > game.park.spawn.x && approach < game.park.rails[0].x1);
  assert.equal(board.z, game.park.spawn.z);
  assert(input.held("up") && !input.wants("grind"));
  run(tick);
  assert.equal(board.x, approach);
  key("KeyW", false);
  key("KeyW", true);
  run(tick);
  assert(board.x > approach && board.vx > 0);
  dispose();
}

for (const boost of [false, true]) {
  for (const delay of [-tick, 0, ride.coyoteTime / 2, ride.coyoteTime - tick, ride.coyoteTime + tick]) {
    for (const [flick, name] of moves) {
      const { input, board, events, tricks, until, run, grindLowRail } = testRun();
      const dispose = input.bind();
      const bar = grindLowRail(boost);
      if (delay < 0) until(() => board.x + board.vx * tick >= bar.x2, "last frame on the rail");
      else {
        until(() => board.mode !== "grind", "rail exit");
        run(delay);
      }
      draw(input, flick);
      until(() => tricks().length >= 3, name + " off low rail", 1);
      until(() => board.mode === "ride", "catch on the desk", 1);
      assert.deepEqual(tricks().slice(0, 3), ["Ollie", "50-50 Grind", name]);
      assert(!events.some(e => e.type === "bail"), `${name} after grind, delay ${delay}`);
      dispose();
    }
  }
}

{
  const { game, board, input, run, until, tricks, events } = testRun();
  const bar = game.park.rails.find(r => r.name === "Hubba")!;
  const x = bar.x1 - BOARD_LENGTH;
  const y = game.park.groundHeight(x, bar.z1);
  Object.assign(board, { x, z: bar.z1, y, ground: y, vx: ride.cruise, speed: ride.cruise, charge: 1 });
  input.set("up", true);
  input.set("grind", true);
  input.flick("ollie");
  until(() => board.mode === "grind", "ollie onto Hubba", 1);
  until(() => board.mode === "air", "ride off Hubba", 1);
  run(ride.coyoteTime + tick);
  input.flick("varial");
  until(() => tricks().includes("Varial Kickflip"), "varial off Hubba", 1);
  assert(!events.some(e => e.type === "bail"));
}

{
  const { board, input, run, until, grindLowRail } = testRun();
  const dispose = input.bind();
  grindLowRail();
  const drag = new FlickDrag(input);
  until(() => board.mode === "air", "leaving the rail while charging", 1);
  assert.equal(board.charge, 1);
  draw(input, "ollie", drag);
  run(tick);
  assert(board.vy > ride.charged - .03);
  dispose();
}

{
  const { input, game, board, events, run, until } = testRun();
  const dispose = input.bind();
  key("KeyA", true);
  until(() => board.heading > .5, "marker heading");
  key("KeyA", false);
  run(.45);
  assert(game.saveCheckpoint());
  const saved = game.checkpoint;
  assert(saved && saved.heading > .5);
  key("KeyW", true);
  key("KeyD", true);
  key("Space", true);
  const drag = new FlickDrag(input);
  run(.13);
  assert(board.charge > 0 && board.speed > 0);
  draw(input, "varial", drag);
  tap("KeyR");
  run(SKATE.ride.tick);
  assert.deepEqual(events, [{ type: "reset" }]);
  assert.equal(board.charge, 0);
  assert.equal(board.speed, 0);
  assert.equal(board.heading, saved.heading);
  assert.equal(board.yaw, saved.heading);
  assert.equal(input.x, 1);
  assert.equal(input.z, -1);
  assert(input.held("crouch"));
  drag.finish();
  run(.1);
  assert(board.crouch > .5 && board.boost === 0 && board.speed > 0 && board.heading < saved.heading);
  assert(!events.some(e => e.type === "pop"));
  input.flick("kickflip");
  run(.05);
  assert(!game.saveCheckpoint());
  assert.equal(game.checkpoint, saved);
  game.clearCheckpoint();
  game.reset();
  assert.equal(game.checkpoint, null);
  assert.equal(board.heading, game.park.spawn.yaw);
  dispose();
}

{
  const { input, board, until } = testRun();
  input.set("up", true);
  until(() => board.speed >= ride.cruise, "cruising speed", 1);
  assert(board.speed < .5, "Cruising stays below half a metre per second");
  input.set("up", false);
  const start = board.x;
  until(() => board.speed === 0, "coasting to rest", 4);
  const distance = Math.log1p(ride.resistance * ride.cruise ** 2 / ride.rolling) / (2 * ride.resistance);
  assert(Math.abs(board.x - start - distance) < .02);
}

{
  const { input, board, until } = testRun();
  const dispose = input.bind();
  key("KeyW", true);
  until(() => board.speed >= ride.cruise * .99, "cruising speed");
  key("KeyS", true);
  until(() => board.braking && board.speed === 0, "W+S brake", .5);
  key("KeyS", false);
  until(() => !board.braking && board.vx > ride.cruise / 2, "drive after braking", .5);
  dispose();
}

{
  const { input, board, run, until } = testRun();
  const dispose = input.bind();
  for (let i = 0; i < 4; i++) {
    tap("KeyW");
    run(.18);
  }
  assert(board.boost === 0 && board.speed > ride.cruise && board.speed < .6);
  key("KeyS", true);
  run(tick);
  assert(board.braking && board.vx > ride.cruise);
  until(() => board.vx < 0 && board.boost < .05, "reverse after pushing", 1);
  dispose();
}

{
  const { input, events, board, tricks, until } = testRun();
  input.flick("kickflip");
  until(() => tricks().includes("Kickflip"), "first flip");
  input.flick("varial");
  until(() => board.mode === "bail", "late second flip bail", 1);
  assert.deepEqual(tricks(), ["Kickflip"]);
  assert.equal(events.at(-1)?.type, "bail");
  until(() => board.mode === "ride", "bail recovery", ride.bailTime + tick * 2);
  assert(Math.abs(board.y - board.ground) < 1e-8);
}

for (const portrait of [false, true]) {
  const { input, board, game, until, rideTo, face, events, tricks } = testRun(portrait);
  const west = game.park.ramps.find(part => part.kind === "bridge" && part.right === game.park.roof.left)!;
  const stoppingPoint = west.left - ride.axleOffset * BOARD_LENGTH;
  rideTo(1.088, board.z);
  rideTo(1.195, -.3);
  face(Math.PI);
  input.set("up", true);
  const push = pushCadence(input);
  let onRoof = false, boosted = false;
  let previous = board.y;
  until(() => {
    push();
    assert(Math.abs(previous - board.y) < ride.clearance, "Stay on the bridge without teleporting between decks");
    previous = board.y;
    if (board.speed > ride.turbo + .01 && board.vx < 0) boosted = true;
    if (!onRoof && game.park.isRoof(board.x, board.z) && Math.abs(board.y - game.park.roof.height) < .0011) {
      onRoof = game.saveCheckpoint();
    }
    return Math.hypot(board.x - stoppingPoint, board.y) <= brakingDistance(board.speed);
  }, "braking point down the west side of the CRT");
  input.set("up", false);
  input.set("brake", true);
  until(() => board.speed < .001, "braking before the desk edge", 1);
  assert(board.x < west.left && board.x > game.park.bounds.left + BOARD_LENGTH / 2);
  assert(board.mode === "ride" && board.y === board.ground && board.y < .01);
  assert(onRoof && boosted);
  assert.deepEqual(tricks(), ["CRT Ascent", "Rooftop Transfer"]);
  assert.deepEqual(events.map(e => e.type), ["trick", "land", "trick", "land"]);
  assert(events.every(e => e.type !== "trick" || (e.route && e.points > 0)));
  input.set("brake", false);
  input.set("down", true);
  until(() => board.x > 1.15 && board.y < .01, "return across the CRT");
  assert.deepEqual(tricks(), ["CRT Ascent", "Rooftop Transfer", "CRT Ascent", "Rooftop Transfer"]);
  input.set("down", false);
  game.reset();
  assert(Math.abs(board.y - game.park.roof.height) < .0011);
  assert.equal(board.ground, board.y);
  assert.equal(board.speed, 0);
  input.set("up", true);
  until(() => board.x < -.56, "west exit from a rooftop checkpoint");
  assert.equal(tricks().length, 4, "A rooftop checkpoint cannot replay the climb or the transfer");
}

for (const portrait of [false, true]) {
  const { input, board, game, until, rideTo, events, tricks } = testRun(portrait);
  const { tunnel, spawn } = game.park;
  const dispose = input.bind();
  key("KeyW", true);
  until(() => board.x >= .715, "turn into the underpass");
  const turnLead = .14;
  for (const [heading, target] of [[Math.PI / 2, "under the bridge"], [Math.PI, "behind the CRT"]] as const) {
    key("KeyA", true);
    until(() => {
      assert(board.speed > ride.cruise * .9 && board.y < .01);
      return board.heading >= heading - turnLead;
    }, target);
    key("KeyA", false);
    if (heading < Math.PI) until(() => board.z <= -.465, "approach to the rear corridor");
  }
  function crossTo(x: number) {
    until(() => {
      assert(board.z < tunnel.front && board.y < .01);
      assert.equal(board.boost, 0, "Cruising over the boost strip does not activate it");
      assert.equal(board.mode, "ride", "The low tunnel only has room for a rolling board");
      if (board.x <= tunnel.right && board.x >= tunnel.left) {
        assert(Math.abs(board.z - tunnel.line) < .014 && board.speed > ride.cruise * .9);
      }
      return board.x < x;
    }, `crossing the tunnel at x=${x}`);
  }
  crossTo(tunnel.right - BOARD_LENGTH);
  draw(input, "ollie");
  crossTo(tunnel.right - BOARD_LENGTH * 2);
  draw(input, "kickflip");
  crossTo((tunnel.left + tunnel.right) / 2);
  const manual = new BalanceDrag(input, 0, 0);
  manual.add(0, 54);
  crossTo(tunnel.left + BOARD_LENGTH * 2);
  manual.finish();
  crossTo(tunnel.left - BOARD_LENGTH);
  assert.deepEqual(tricks(), ["Backstage"]);
  assert.deepEqual(events.map(e => e.type), ["trick", "land"]);
  assert(events[0].type === "trick" && events[0].route);
  key("KeyW", false);
  key("KeyS", true);
  until(() => board.x > tunnel.left + BOARD_LENGTH, "same edge of the rear corridor");
  assert.deepEqual(tricks(), ["Backstage"], "Recrossing the same edge earns nothing");
  until(() => board.x > tunnel.right + BOARD_LENGTH, "back of the CRT from left to right");
  assert.deepEqual(tricks(), ["Backstage", "Backstage"]);
  key("KeyS", false);
  key("KeyW", true);
  const passage = portrait ? -.493 : -.29;
  until(() => board.x <= passage + brakingDistance(board.speed), "west exit past the CRT");
  key("KeyS", true);
  until(() => board.speed < .001, "braking beside the left speaker", 1);
  key("KeyS", false);
  key("KeyW", false);
  if (!portrait) {
    rideTo(passage, -.242);
    rideTo(-.207, -.166);
  }
  if (portrait) rideTo(passage, -.164);
  rideTo(-.044, -.163);
  rideTo(spawn.x, spawn.z);
  assert.deepEqual(tricks(), ["Backstage", "Backstage", "Backstage"]);
  assert(!events.some(e => e.type === "reset" || e.type === "bail"), "Complete a lap without respawning");
  dispose();
}

for (const portrait of [false, true]) {
  for (const grind of [false, true]) {
    const { input, board, game, until, rideTo, face, tricks, events } = testRun(portrait);
    rideTo(1.015, board.z);
    face(Math.PI / 2);
    input.set("up", true);
    input.set("grind", grind);
    until(() => board.z === game.park.bounds.back, "top of the rear transition");
    assert.equal(board.wallRide, grind);
    assert(!events.some(e => e.type === "pop"));
    if (!grind) {
      assert.deepEqual(tricks(), []);
      continue;
    }
    until(() => board.wallRide && Math.abs(board.roll) > 1.4, "vertical deck on the wall", 1);
    assert(!game.saveCheckpoint());
    until(() => events.some(e => e.type === "land" && e.impact && e.impact > 0), "landing off the wall", 2);
    assert(!board.wallRide);
    assert.deepEqual(tricks(), ["Wallride"]);
  }
}

{
  const { input, board, until, tricks, events } = testRun();
  input.set("up", true);
  until(() => board.speed >= ride.cruise, "speed for powerslide");
  input.set("left", true);
  input.set("brake", true);
  until(() => tricks().includes("Powerslide"), "powerslide", .5);
  assert(board.sliding && board.braking && Math.abs(board.yaw - board.heading) > .9);
  assert(board.vx > Math.abs(board.vz), "Momentum carries the skid across the direction of the trucks");
  input.set("left", false);
  input.set("brake", false);
  until(() => board.mode === "ride", "release the powerslide", .5);
  assert.deepEqual(tricks(), ["Powerslide"]);
  assert.equal(events.at(-1)?.type, "land");
}

{
  const { input, board, game, until, tricks } = testRun();
  const bar = game.park.rails[0];
  board.z = bar.z1;
  input.set("up", true);
  const push = pushCadence(input);
  input.set("jump", true);
  until(() => {
    push();
    return board.x >= bar.x1 - BOARD_LENGTH;
  }, "charged approach to low rail");
  assert.equal(board.charge, 1);
  input.set("jump", false);
  until(() => board.x > bar.x2 && board.mode === "ride", "clearing the low rail");
  assert.deepEqual(tricks(), ["Ollie", bar.name + " Gap"]);
}

for (const portrait of [false, true]) {
  const { game, input, board, until, tricks, rideTo, face } = testRun(portrait);
  rideTo(1.015, board.z);
  face(Math.PI / 2);
  input.set("up", true);
  input.set("grind", true);
  until(() => board.wallRide && board.vy <= 0, "wallride apex");
  input.flick("ollie");
  until(() => board.mode === "grind", "transfer from wall to rear rail", 1);
  const bar = game.park.rails.find(r => r.name === "Back Rail")!;
  assert.equal(board.y, bar.y);
  assert(Math.abs(board.z - bar.z1) < ride.catchRadius);
  assert.deepEqual(tricks(), ["Wallride", "Ollie", "Boardslide", "Wall to Rail"]);
}

for (const portrait of [false, true]) {
  for (const pop of [false, true]) {
    const { input, board, game, until, tricks, rideTo, face } = testRun(portrait);
    const bar = game.park.rails.find(r => r.name === "Back Rail")!;
    rideTo(.91, board.z);
    const runUp = bar.z1 + .022;
    rideTo(.91, runUp);
    rideTo(bar.x1, runUp);
    face(0);
    input.set("up", true);
    const push = pushCadence(input);
    input.set("grind", true);
    until(() => {
      push();
      return board.speed >= .49;
    }, "pushing up to the rear rail", 1);
    input.set("up", true);
    input.flick("kickflip");
    until(() => board.mode === "grind", "kickflip onto the rear rail", 1);
    input.set("left", true);
    if (pop) input.flick("ollie");
    until(() => board.heading > (pop ? .9 : 1.3), "steering towards the rear wall", .61);
    input.set("left", false);
    until(() => board.wallRide, "transfer from rear rail to wall", 1.5);
    assert.deepEqual(tricks(), ["Kickflip", "50-50 Grind", ...(pop ? ["Ollie"] : []), "Wallride", "Rail to Wall"]);
  }
}

function line(fps: number) {
  const { board, input, events, run, until, game } = testRun();
  input.stick(0, -1);
  input.set("grind", true);
  until(() => board.x >= game.park.rails[0].x1 - BOARD_LENGTH * 2, "flip takeoff");
  input.flick("heelflip");
  run(.5, fps);
  assert.equal(board.mode, "grind");
  input.flick("kickflip");
  run(.8, fps);
  assert.equal(events.at(-1)?.type, "land");
  return { board, events };
}

assert.deepEqual(line(10), line(120));
assert.deepEqual(line(30), line(120));
assert.deepEqual(line(60), line(120));

console.log("PASS: intentional ollies, rail catches, wall transfers, CRT routes, board-relative drive, braking and checkpoints.");
