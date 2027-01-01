import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { FlickPointer } from "@/lib/skate/gesture";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { createPark } from "@/lib/skate/park";
import { supportPose } from "@/lib/skate/support";

const park = createPark(false);
const rail = park.rails[0];
const { tick, cruise } = SKATE.ride;

function approach(offset: number, reverse = false, distance = .082) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(park, event => events.push(event));
  const { board, input } = game;
  const heading = reverse ? Math.PI : 0;
  const sign = reverse ? -1 : 1;
  Object.assign(board, {
    x: (reverse ? rail.x2 : rail.x1) - sign * distance, z: rail.z1 + sign * offset,
    heading, yaw: heading, speed: cruise, vx: sign * cruise,
  });
  supportPose(park, board, heading, 0, 0, undefined, board.support);
  const step = (ticks = 1) => {
    for (let i = 0; i < ticks; i++) game.update(tick);
  };
  const land = () => {
    for (let i = 0; i < 75 && board.mode === "air"; i++) step();
    assert.equal(board.mode, "grind", JSON.stringify({ offset, reverse, board, events }));
  };
  const tricks = () => events.flatMap(event => event.type === "trick" ? [event.name] : []);
  return { game, input, board, step, land, tricks };
}

for (const reverse of [false, true]) {
  for (const [offset, spin, name] of [
    [0, 0, "50-50 Grind"], [.012, 6, "Nosegrind"], [-.012, 6, "5-0 Grind"],
    [0, 15, "Boardslide"], [.0256, 15, "Noseslide"], [.028, 15, "Noseslide"], [-.024, 15, "Tailslide"],
  ] as const) {
    const { game, board, input, step, land, tricks } = approach(offset, reverse);
    input.set("up", true);
    const mouse = new FlickPointer(input);
    mouse.sample(1, 200, 200);
    mouse.sample(0, 200, 130);
    if (spin) input.set("left", true);
    step(spin || 1);
    input.set("left", false);
    land();
    assert.deepEqual(tricks(), ["Ollie", name]);
    assert.equal(input.trace.label, "Ollie");
    step(26);
    assert.equal(board.mode, "grind");
    const point = game.grindPoint;
    assert(point && point.z === rail.z1 && point.y === rail.y);
    if (spin === 6) assert.equal(Math.sign(point.x - board.x), Math.sign(offset) * (reverse ? -1 : 1));
    if (offset) assert.equal(Math.sign(board.pitch), -Math.sign(offset));
    if (spin === 15 && offset) assert(Math.abs(board.z - rail.z1) > .023);
    else assert(Math.abs(board.z - rail.z1) < .001);
  }

  const { input, step, board, land, tricks } = approach(0, reverse, .13);
  input.flick("ollie");
  step();
  land();
  assert.equal(tricks().at(-1), "Nosegrind");
  assert(reverse ? board.x > rail.x2 : board.x < rail.x1);
  const x = board.x;
  step();
  assert(Math.abs(board.x - x) <= tick * cruise);
  step(15);
  assert.equal(board.mode, "grind");
}

for (const device of ["key", "stick", "pad"]) {
  const { board, input, step, land, tricks } = approach(0);
  const pad = new SkatePad(input, () => {}, () => {}, () => {});
  const sample = new PadSample();
  function turn(x: number) {
    if (device === "key") input.set("right", x > 0);
    else if (device === "stick") input.stick(x, 0);
    else {
      sample.leftX = x;
      pad.apply(sample, false);
    }
  }
  input.flick("ollie");
  step(30);
  turn(1);
  land();
  for (let i = 0; i < 23; i++) {
    turn(i % 2 ? .82 : 1);
    step();
    assert.equal(board.mode, "grind");
  }
  turn(0);
  step(2);
  turn(1);
  turn(0);
  step(12);
  assert.equal(board.mode, "air");
  assert(board.vz > .1 && board.x < rail.x2);
  assert.equal(tricks().length, 2);
}

console.log("PASS: Flat Rail contact on both trucks, either tip and overhanging entries, held steering and fresh exit taps.");
