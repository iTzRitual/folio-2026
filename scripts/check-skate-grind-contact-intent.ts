import assert from "node:assert/strict";
import { makeGrindLines, type GrindLine } from "@/lib/skate/edges";
import { SkateGame } from "@/lib/skate/game";
import { FlickPointer } from "@/lib/skate/gesture";
import { rideKeys } from "@/lib/skate/keyboard";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { createPark } from "@/lib/skate/park";
import { ride } from "@/lib/skate/ride";

const park = createPark(false);
const lines = makeGrindLines(park);
const rail = lines.find(line => line.name === "Flat Rail")!;
const pad = lines.findLast(line => line.name === "Manual Pad")!;
const noop = () => {};

function jump(line: GrindLine, direction: number, angle: number, speed: number, hold: keyof typeof trials, gap = 0) {
  const x = (line.start + line.end) / 2;
  const time = (ride.ollie + Math.sqrt(ride.ollie ** 2 - 2 * ride.gravity * line.heightAt(x))) / ride.gravity;
  const vx = direction * speed * Math.cos(angle * Math.PI / 180), vz = -speed * Math.sin(angle * Math.PI / 180);
  const spawn = { x: x - vx * time, z: line.cross + gap - vz * time, yaw: Math.atan2(-vz, vx) };
  const events: string[] = [];
  const game = new SkateGame({ ...park, spawn }, e => events.push(e.type === "trick" ? e.name : e.type));
  const { board, input } = game;
  Object.assign(board, { speed, vx, vz });
  input.set("up", true);
  input.flick("ollie");
  game.update(12 * ride.tick);
  assert.equal(board.mode, "air");
  if (hold === "RMB") new FlickPointer(input).sample(2, 100, 100);
  if (hold === "KeyG") input.set(rideKeys.KeyG, true);
  if (hold === "RT") {
    const sample = new PadSample();
    sample.mask = 1 | (1 << 7);
    new SkatePad(input, noop, noop, noop).apply(sample, false);
  }
  for (let i = 0; i < 60 && board.mode === "air"; i++) game.update(ride.tick);
  const caught = game.grindPoint?.z === line.cross;
  if (caught) {
    assert.equal(board.y, line.heightAt(board.x));
    assert.equal(events.filter(e => e === "grind").length, 1);
    game.update(12 * ride.tick);
    assert.equal(game.grindPoint?.z, line.cross);
    assert.equal(Math.sign(board.vx), direction);
  }
  return { caught, events, board };
}

const trials = { auto: 0, RMB: 0, KeyG: 0, RT: 0 };
let total = 0;
for (const line of [rail, pad]) for (const sign of [-1, 1]) for (const angle of [55, 60]) {
  for (const speed of [.22, ride.cruise, .65]) {
    total++;
    for (const hold of ["auto", "RMB", "KeyG", "RT"] as const) {
      const { caught, events } = jump(line, sign, angle, speed, hold);
      if (caught) trials[hold]++;
      if (caught === (hold === "auto")) console.log(line.name, sign, angle, speed, hold, events);
    }
  }
}
console.log("Grinds held for 12 ticks per", total, "ollies", trials);
assert.deepEqual(trials, { auto: 0, RMB: total, KeyG: total, RT: total });
for (const hold of ["RMB", "KeyG", "RT"] as const) {
  const miss = jump(rail, 1, 0, ride.cruise, hold, .023);
  assert(!miss.events.includes("grind"));
  assert.equal(miss.board.mode, hold === "RT" ? "ride" : "manual");
  for (const [angle, gap] of [[90, 0], [55, -.045]]) {
    const hop = jump(rail, 1, angle, ride.cruise, hold, gap);
    assert(hop.events.includes("Rail Hop") && !hop.events.includes("grind"), JSON.stringify({ angle, hold, events: hop.events }));
  }
}

for (const direction of [-1, 1]) for (const [spin, offset, late, expected] of [
  [15, -.0172, 0, "Tailslide"], [9, -.020, 0, "Tailslide"], [9, .024, 0, "Noseslide"],
  [15, -.023, 16, "Tailslide"], [15, -.023, 20, undefined],
] as const) {
  const x = (direction > 0 ? rail.start : rail.end) - direction * .082;
  const spawn = { x, z: rail.cross + direction * offset, yaw: direction > 0 ? 0 : Math.PI };
  const names: string[] = [];
  const game = new SkateGame({ ...park, spawn }, e => { if (e.type === "trick") names.push(e.name); });
  const { board, input } = game;
  Object.assign(board, { speed: ride.cruise, vx: direction * ride.cruise });
  input.set("up", true);
  input.flick("ollie");
  for (let i = 0; i < 48; i++) {
    input.set("left", i < spin);
    if (late && i === late) input.flick("kickflip");
    game.update(ride.tick);
  }
  assert.equal(board.mode === "grind", !!expected);
  assert.deepEqual(names, ["Ollie", ...(late ? ["Late Kickflip"] : []), ...(expected ? [expected] : [])]);
}
console.log("PASS: held grind intent, clear hops, manual landings, spinning ollies and late flips.");
