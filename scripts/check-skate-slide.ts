import { testPark } from "./skate-test-park";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { readStroke } from "@/lib/skate/gesture";
import { SkatePad } from "@/lib/skate/pad";
import { angleTo, ride } from "@/lib/skate/ride";
import { SkateScore } from "@/lib/skate/score";

const { tick } = ride;
const sidewaysTicks = Math.round(.125 / tick);

function session() {
  const events: SkateEvent[] = [];
  let banks = 0;
  const score = new SkateScore({ score: 0, line: "" }, () => banks++);
  const game = new SkateGame(testPark(false), event => {
    events.push(event);
    score.accept(event);
  });
  const { board, input } = game;
  function run(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      score.update(tick);
      game.update(tick);
    }
  }
  function until(done: () => boolean, limit = 120) {
    for (let i = 0; i < limit && !done(); i++) run();
    assert(done(), JSON.stringify(board));
  }
  const tricks = () => events.flatMap(e => e.type === "trick" ? [e.name] : []);
  return { game, board, input, score, events, tricks, run, until, banks: () => banks };
}

for (const turn of ["left", "right"] as const) {
  for (const move of ["Ollie", "Kickflip", "Pop Shove-it"]) {
    const { board: b, input, score, events, tricks, run, until, banks } = session();
    input.set("up", true);
    run(96);
    if (move === "Ollie") {
      input.set("jump", true);
      input.set("jump", false);
    } else if (move === "Kickflip") {
      const stroke = readStroke([{ x: 80, y: 120 }, { x: 30, y: 45 }]);
      assert.equal(stroke, "kickflip");
      input.flick(stroke);
    } else input.flick("shove");
    input.set(turn, true);
    run(sidewaysTicks);
    input.set(turn, false);
    let before = { ...b };
    until(() => {
      if (b.mode !== "air") return true;
      before = { ...b };
      return false;
    });
    assert.equal(b.mode, "slide");
    assert(b.sliding && b.braking && Math.abs(Math.sin(b.yaw - b.heading)) > .9);
    assert(Math.abs(angleTo(before.yaw, b.yaw)) <= ride.airTurn * tick + 1e-6);
    const line = Math.atan2(-before.vz, before.vx);
    const speed = Math.hypot(before.vx, before.vz);
    const nearest = Math.sign(Math.cos(b.yaw - line));
    assert(Math.abs(b.speed - speed) < .001);
    const start = b.x;
    let duration = 0;
    while (b.sliding && duration < .6) {
      const { speed, yaw } = b;
      assert(b.braking && b.mode === "slide");
      assert.equal(score.status, "active");
      run();
      duration += tick;
      if (b.sliding) assert(b.speed <= speed, "No push while the wheels are skidding");
      assert(Math.abs(angleTo(yaw, b.yaw)) < .09, "The nearest truck recovers without snapping");
      assert(Math.abs(angleTo(line, Math.atan2(-b.vz, b.vx))) < .01, "Keep the incoming line");
    }
    assert(duration > .16 && duration < .45 && b.x > start + .06);
    assert.equal(b.mode, "ride");
    assert(!b.braking && b.speed < speed * .84 && b.speed > speed * .45);
    assert(Math.cos(b.yaw - line) * nearest > .999);
    assert.deepEqual(tricks(), [move, "Powerslide"]);
    const landings = events.filter(e => e.type === "land");
    assert.equal(landings.length, 1);
    assert((landings[0].impact ?? 0) > .3);
    assert.equal(score.multiplier, 2);
    const points = score.points;
    run(Math.ceil(SKATE.presentation.comboGrace / tick) + 2);
    assert(b.vx > ride.cruise * .95, "Holding W drives the leading truck after recovery");
    assert.equal(score.total, points);
    assert.equal(banks(), 1);
    assert(!events.some(e => e.type === "bail"));
  }
}

for (const ticks of [4, 8]) {
  const { board, input, run, until, tricks } = session();
  input.set("up", true);
  run(80);
  input.set("left", true);
  input.flick("ollie");
  run(ticks);
  input.set("left", false);
  until(() => board.mode !== "air");
  assert.equal(board.sliding, ticks === 8);
  until(() => board.mode === "ride");
  assert.deepEqual(tricks(), ["Ollie"], "Small turns and short skids earn no extra trick");
}

for (const backwards of [false, true]) {
  const { board: b, game, input, run, until } = session();
  if (backwards) b.x = .9;
  input.set(backwards ? "down" : "up", true);
  if (backwards) until(() => b.x < game.park.rails[0].x1, 240);
  else until(() => b.vx < -.29 && b.x < .98, 600);
  input.flick("ollie");
  const turn = backwards ? "right" : "left";
  input.set(turn, true);
  run(sidewaysTicks);
  input.set(turn, false);
  let z = b.z;
  until(() => {
    assert(Math.abs(b.z - z) < .01, "Clip the rail without snapping the deck sideways");
    z = b.z;
    return b.sliding;
  });
  until(() => b.mode === "ride");
  assert(b.vx < -.1 && !b.braking);
  assert(Math.cos(b.heading) * (backwards ? 1 : -1) > .98);
  run(8);
  assert(b.vx < -.16 && !b.braking, "S keeps reversing and W carries the quarter return");
}

for (const brake of ["down", "brake"] as const) {
  const { board, input, run, until, tricks, events } = session();
  input.set("up", true);
  run(80);
  input.flick("ollie");
  input.set("left", true);
  run(sidewaysTicks);
  input.set("left", false);
  until(() => board.sliding);
  input.set("left", true);
  input.set(brake, true);
  run(25);
  assert(board.sliding && board.braking && Math.sin(board.yaw - board.heading) > .9);
  until(() => board.speed < .001);
  assert.deepEqual(tricks(), ["Ollie", "Powerslide"]);
  assert.equal(events.filter(e => e.type === "land").length, 1);
  input.set("left", false);
  input.set(brake, false);
  run(24);
  assert(board.vx > .1 && !board.braking);
}

{
  const { game, board, input, run, until, tricks } = session();
  const wall = game.park.ramps.find(part => part.kind === "wall")!;
  Object.assign(board, {
    x: wall.left + .055, z: wall.front + .02, heading: Math.PI / 2, yaw: Math.PI / 2,
    speed: ride.cruise, vz: -ride.cruise,
  });
  input.set("up", true);
  input.set("lip", true);
  until(() => board.wallRide);
  until(() => !board.wallRide);
  assert(board.mode === "air" && board.x < wall.left);
  const start = board.z;
  run();
  assert(Math.abs(board.z - start - ride.wallKick * tick) < 1e-8);
  until(() => board.mode !== "air");
  assert.equal(board.mode, "ride");
  assert.equal(board.vz, ride.wallKick);
  assert.deepEqual(tricks(), ["Wallride"]);
}

{
  const { game, board, input, run, until, tricks } = session();
  const pad = new SkatePad(input, () => {}, () => {}, () => {});
  const axes = [0, 0, 0, 0];
  const buttons = [{ pressed: true, touched: true, value: 1 }];
  const poll = () => pad.poll([{ connected: true, mapping: "standard", axes, buttons }], 0, false);
  poll();
  run(80);
  axes[3] = 1;
  poll();
  run();
  axes.splice(0, 4, -1, 0, -.5, -.8);
  poll();
  run(sidewaysTicks);
  axes.fill(0);
  poll();
  until(() => board.sliding);
  until(() => board.mode === "ride");
  assert.deepEqual(tricks(), ["Kickflip", "Powerslide"]);
  input.flick("ollie");
  input.set("right", true);
  run(sidewaysTicks);
  input.set("right", false);
  until(() => board.sliding);
  game.reset();
  run();
  assert(!board.sliding && !board.braking && board.mode === "ride" && board.yaw === board.heading);
}

console.log("PASS: lateral landings, skid friction, switch, reverse, gesture and gamepad slides, single combo bank.");
