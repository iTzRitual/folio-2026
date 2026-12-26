import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { FLIPS } from "@/config/skateTricks";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { SkateScore } from "@/lib/skate/score";
import { angleTo } from "@/lib/skate/ride";

const { tick } = SKATE.ride;
const sequences = {
  kickflip: ["kickflip"], heelflip: ["heelflip"], shove: ["shove"], frontShove: ["frontShove"], "360": ["360"], front360: ["front360"],
  varial: ["shove", "kickflip"], varialHeel: ["frontShove", "heelflip"], inward: ["shove", "heelflip"], hard: ["frontShove", "kickflip"],
  tre: ["360", "kickflip"], laser: ["front360", "heelflip"], hard360: ["front360", "kickflip"], inward360: ["360", "heelflip"],
  doubleKick: ["kickflip", "kickflip"], doubleHeel: ["heelflip", "heelflip"], tripleKick: ["kickflip", "kickflip", "kickflip"], tripleHeel: ["heelflip", "heelflip", "heelflip"],
  nightmare: ["varial", "kickflip"], daydream: ["frontShove", "heelflip", "heelflip"],
} satisfies Record<keyof typeof FLIPS, SkateFlick[]>;

function ride(flicks: readonly SkateFlick[], spacing: number, nose = false, charge = false, spin = false, frame = 1) {
  const events: SkateEvent[] = [];
  let banks = 0;
  const score = new SkateScore({ score: 0, line: "" }, () => banks++);
  const game = new SkateGame(false, event => {
    events.push(event);
    score.accept(event);
  });
  const { board, input } = game;
  const step = (ticks: number) => {
    game.update(ticks * tick);
    score.update(ticks * tick);
  };
  input.set("up", true);
  if (charge) input.set(nose ? "nose" : "jump", true);
  for (let i = 0; i < 60; i++) step(1);
  if (charge) assert((nose ? -1 : 1) * board.pitch > .13);
  let roll = 0, yaw = 0, high = 0;
  const altitudes = [];
  let time = 0, index = 0;
  input.set("left", spin);
  while (time < 100) {
    while (index < flicks.length && time >= index * spacing) {
      input.flick(flicks[index], nose && index === 0);
      index++;
    }
    const previous = { ...board };
    const delta = index < flicks.length ? Math.min(frame, index * spacing - time) : frame;
    step(delta);
    time += delta;
    high = Math.max(high, board.y);
    altitudes.push(board.y);
    roll += angleTo(previous.roll, board.roll);
    yaw += angleTo(previous.yaw, board.yaw);
    if (board.mode !== "air") break;
    assert(Math.abs(board.pitch) < 1.1);
  }
  input.set("left", false);
  score.update(1);
  const names = events.flatMap(e => e.type === "trick" ? [e.name] : []);
  assert.equal(events.filter(e => e.type === "pop").length, 1, "One impulse per flight");
  return { names, score, board, roll, yaw, high, altitudes, banks, events };
}

for (const [id, flicks] of Object.entries(sequences)) {
  const move = FLIPS[id as keyof typeof FLIPS];
  const charge = Math.abs(move.roll) === 3;
  for (const nose of [false, true]) {
    const name = (nose ? "Nollie " : "") + move.name;
    for (const interval of flicks.length === 1 ? [0] : [0, 7, 13]) {
      const trial = ride(flicks, interval, nose, charge);
      assert.deepEqual(trial.names, [name], name + " at " + interval);
      assert.equal(trial.board.mode, "ride");
      assert.equal(trial.banks, 1);
      assert.equal(trial.score.multiplier, 1);
      assert(trial.score.total >= move.points);
      assert(Math.abs(trial.yaw - Math.PI * move.spin) < .02, name);
      assert(Math.abs(trial.roll - Math.PI * 2 * move.roll) < .02, name);
    }
    for (const frame of [2, 4, 12]) {
      const result = ride(flicks, 12, nose, charge, false, frame);
      assert.deepEqual(result.names, [name], name + " at " + 120 / frame + " fps");
      assert.equal(result.banks, 1);
    }
  }
}

for (const [flicks, spacing, names] of [
  [["ollie", "kickflip"], 20, ["Ollie", "Late Kickflip"]],
  [["ollie", "heelflip"], 20, ["Ollie", "Late Heelflip"]],
  [["ollie", "shove"], 22, ["Ollie", "Late Shove-it"]],
  [["ollie", "frontShove"], 22, ["Ollie", "Late FS Shove-it"]],
  [["kickflip", "shove"], 28, ["Kickflip", "Late Shove-it"]],
  [["kickflip", "kickflip"], 32, ["Kickflip", "Late Kickflip"]],
  [["shove", "heelflip"], 26, ["Pop Shove-it", "Late Heelflip"]],
  [["heelflip", "kickflip"], 30, ["Heelflip", "Late Kickflip"]],
] as const) {
  for (const frame of [1, 2, 4, 12]) {
    const trial = ride(flicks, spacing, false, false, false, frame);
    assert.deepEqual(trial.names, names);
    assert.equal(trial.banks, 1);
    assert.equal(trial.score.multiplier, 2);
    assert.equal(trial.score.total, trial.score.base * 2);
    assert.equal(trial.board.mode, "ride");
  }
  const nose = ride(flicks, spacing, true);
  assert.deepEqual(nose.names, [flicks[0] === "ollie" ? "Nollie" : "Nollie " + names[0], names[1]]);
  assert.deepEqual(nose.altitudes, ride([flicks[0]], 0, true).altitudes, "A late flip cannot add airtime");
}

assert.deepEqual(ride(["ollie", "kickflip"], 5).names, ["Kickflip"]);
assert.deepEqual(ride(["ollie", "kickflip"], 39).names, ["Ollie"]);
assert.deepEqual(ride(["kickflip", "kickflip"], 14, true, false, true).names, ["Nollie Double Kickflip", "180 Spin"]);
assert.deepEqual(ride(["ollie", "kickflip"], 28, true, true, true).names, ["Nollie", "Late Kickflip", "180 Spin"]);
for (const [flicks, delay] of [[["kickflip", "kickflip", "kickflip"], 12], [["ollie", "kickflip"], 27], [["kickflip", "varial"], 29]] as const) {
  const bail = ride(flicks, delay);
  assert.equal(bail.board.mode, "bail", flicks.join(" + "));
  assert.equal(bail.score.total, 0);
  assert.equal(bail.banks, 0);
}
console.log("PASS: regular and nollie flips, true rotation counts, linked doubles, charged triples, late catches and bails.");
