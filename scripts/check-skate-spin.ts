import { testPark } from "./skate-test-park";
import { pushCadence } from "./skate-test-drive";
import assert from "node:assert/strict";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { FlickDrag } from "@/lib/skate/gesture";
import { SkatePad } from "@/lib/skate/pad";
import { angleTo, ride } from "@/lib/skate/ride";

const { tick, cruise, reverse } = ride;
const degrees = Math.PI / 180;

function session(portrait = false) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(testPark(portrait), event => events.push(event));
  const { board, input } = game;
  const tricks = () => events.flatMap(e => e.type === "trick" ? [e.name] : []);
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) game.update(tick);
  }
  function until(done: () => boolean, fps = 120) {
    for (let i = 0; i < 6 * fps && !done(); i++) game.update(1 / fps);
    assert(done(), JSON.stringify({ board, tricks: tricks() }));
  }
  return { game, board, input, events, tricks, advance, until };
}

const keyboard = new EventTarget();
function key(code: string, down: boolean) {
  const event = Object.assign(new Event(down ? "keydown" : "keyup", { cancelable: true }), { code });
  keyboard.dispatchEvent(event);
  assert(event.defaultPrevented, code);
}

function keyboardSpin(turn: "KeyA" | "KeyD", move: "ollie" | "charged" | "kickflip", fps: number, delay: number, backwards = false, crouch = false) {
  const { board, input, tricks, events, advance, until } = session();
  const dispose = input.bind();
  if (backwards) board.x = .55;
  if (crouch) key("Space", true);
  key(backwards ? "KeyS" : "KeyW", true);
  if (move !== "charged") advance(80);
  const stroke = new FlickDrag(input);
  stroke.add(70, 120);
  stroke.add(move === "kickflip" ? 22 : 70, 60);
  stroke.preview();
  if (move === "charged") advance(80);
  const initial = { ...board };
  if (move === "charged") assert.equal(board.charge, 1);
  stroke.finish();
  advance(delay);
  key(turn, true);
  until(() => events.some(event => event.type === "land"), fps);
  key(turn, false);
  const direction = turn === "KeyA" ? 1 : -1;
  const delta = angleTo(initial.yaw + direction * Math.PI, board.yaw);
  assert(Math.abs(delta) < 14 * degrees, JSON.stringify({ turn, move, fps, delay, delta }));
  assert.deepEqual(tricks(), [move === "kickflip" ? "Kickflip" : "Ollie", "180 Spin"]);
  assert.equal(board.mode, "ride");
  assert.equal(events.filter(e => e.type === "land").length, 1);
  assert(Math.abs(board.speed - initial.speed) < .02);
  const yaw = board.yaw;
  advance(12);
  assert(Math.abs(angleTo(yaw, board.yaw)) < .1, "The air turn cannot bleed into a carve after release");
  assert(!board.braking && !board.sliding);
  assert(board.vx * (backwards ? -1 : 1) > (backwards ? reverse : cruise) * .9);
  dispose();
}

const globals = { window: globalThis.window, document: globalThis.document };
Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
try {
  for (const turn of ["ArrowLeft", "ArrowRight"]) {
    const { board, input, tricks, advance, until } = session();
    const dispose = input.bind();
    key("KeyW", true);
    advance(80);
    const stroke = new FlickDrag(input);
    stroke.add(30, 110);
    stroke.add(30, 30);
    stroke.finish();
    key(turn, true);
    advance(1);
    assert.equal(board.mode, "air");
    until(() => board.mode === "ride");
    assert.deepEqual(tricks(), ["Ollie"]);
    assert(Math.abs(board.heading) < .001);
    advance(16);
    assert(Math.abs(board.heading) > .05);
    dispose();
  }
  for (const turn of ["KeyA", "KeyD"] as const) {
    for (const move of ["ollie", "kickflip", "charged"] as const) {
      for (const fps of [10, 30, 60, 120, 144]) {
        keyboardSpin(turn, move, fps, 0);
        keyboardSpin(turn, move, fps, 6);
        keyboardSpin(turn, move, fps, 0, false, true);
      }
      keyboardSpin(turn, move, 60, 0, true);
    }
  }
} finally {
  Object.assign(globalThis, globals);
}

for (const sign of [-1, 1]) {
  for (const drive of [0, -Math.SQRT1_2]) {
    const { board, input, until, advance, tricks } = session();
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const axes = [0, 0, 0, 0];
    const buttons = [{ pressed: true, touched: true, value: 1 }];
    const poll = () => pad.poll([{ connected: true, mapping: "standard", axes, buttons }], 0, false);
    poll();
    advance(80);
    axes[3] = 1;
    poll();
    advance(1);
    axes.splice(0, 4, sign * Math.sqrt(1 - drive ** 2), drive, 0, -.95);
    poll();
    advance(18);
    assert(board.mode === "air" && board.yaw * sign < -1);
    until(() => board.mode !== "air");
    assert.equal(board.mode, "ride");
    assert(Math.abs(angleTo(-sign * Math.PI, board.yaw)) < 14 * degrees);
    assert.deepEqual(tricks(), ["Ollie", "180 Spin"]);
  }
}

{
  const { board, input, advance, until, tricks } = session();
  input.set("up", true);
  advance(60);
  input.set("left", true);
  advance(10);
  input.set("left", false);
  const direction = board.heading;
  input.flick("ollie");
  advance(1);
  until(() => board.mode !== "air");
  assert.equal(board.heading, direction, "The preceding carve does not start a spin");
  assert.deepEqual(tricks(), ["Ollie"]);
}

for (const portrait of [false, true]) {
  for (const turn of ["left", "right"] as const) {
    const { game, board, input, tricks, until, advance } = session(portrait);
    const kicker = game.park.ramps.find(part => part.kind === "kicker" && part.left < .5)!;
    Object.assign(board, { x: kicker.left - .08, z: .20, speed: cruise, vx: cruise });
    input.set("up", true);
    until(() => board.y > .016);
    input.flick("ollie");
    input.set(turn, true);
    advance(1);
    until(() => board.mode !== "air");
    assert.deepEqual(tricks(), ["Ollie", "180 Spin"]);
    assert(board.mode === "ride" && board.vx > .3);
  }

  for (const boost of [false, true]) {
    const { game, board, input, advance, until, tricks } = session(portrait);
    const ramp = game.park.ramps.find(part => part.kind === "quarter" && part.back < board.z && part.front > board.z)!;
    input.set("up", true);
    const push = pushCadence(input);
    input.set("jump", true);
    until(() => {
      if (boost) push();
      return board.y >= ramp.profile.at(-1)![1] * .68;
    });
    input.set("up", true);
    input.flick("ollie");
    input.set("left", true);
    advance(1);
    let angle = board.yaw;
    until(() => {
      if (board.mode !== "air") return true;
      assert(board.yaw >= angle && board.yaw - angle <= ride.airTurn * tick + 1e-8);
      angle = board.yaw;
      return false;
    });
    const halfTurns = Math.round(angle / Math.PI);
    assert(halfTurns >= (boost ? 3 : 2));
    assert.deepEqual(tricks(), ["Ollie", "Quarter Air", halfTurns * 180 + " Spin"]);
    assert.equal(board.mode, "ride");
  }
}

console.log("PASS: keyboard and analog 180s, delayed turns, fakie, low kickers and sustained spins on the quarter.");
