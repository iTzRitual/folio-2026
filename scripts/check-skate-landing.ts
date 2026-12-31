import assert from "node:assert/strict";
import { Euler, Quaternion } from "three";
import { SKATE } from "@/config/skate";
import { FRONT_BOWL } from "@/config/skatePipe";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateGame, type SkateBoard } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, X } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";

const park = createPark(false);
const field = park.ramps.find(part => part.field)!.field!;
const hull = new BoardHull();
const { cruise, tick } = SKATE.ride;
const euler = new Euler(0, 0, 0, "YZX");

function seated(b: SkateBoard, label: string) {
  const p = b.support;
  assert(Math.abs(b.y - field.height(b.x, b.z)) < 1e-6, label + " lost surface");
  hull.update(p, b.steer);
  let gap = Infinity;
  for (let j = 0; j < hull.points.length; j += 3) {
    const { height, slope } = field.sample(p.x + hull.points[j], p.z + hull.points[j + 2]);
    gap = Math.min(gap, (p.y + hull.points[j + 1] - height) / Math.hypot(1, slope));
  }
  assert(Math.abs(gap) < H(.01), `${label} hull gap ${gap / H(1)} m`);
}

function play(game: SkateGame, line: string, ticks: number, speed: number, steer?: "left" | "right", start = 0, duration = 0) {
  game.reset();
  const { board: b, input } = game;
  input.clear();
  Object.assign(b, { speed, vx: speed * Math.cos(b.heading), vz: -speed * Math.sin(b.heading) });
  input.set("up", true);
  const previous = new Quaternion(), current = new Quaternion();
  let steep = false;
  const modes: SkateBoard["mode"][] = [];
  for (let i = 0; i < ticks; i++) {
    const { vx, vy, vz, mode, support: { x, y, z } } = b;
    if (steer) input.set(steer, i >= start && i < start + duration);
    game.update(tick);
    const p = b.support;
    const label = `${line} tick ${i + 1} ${mode}>${b.mode}`;
    current.setFromEuler(euler.set(p.roll, p.yaw, p.pitch));
    if (i) {
      const turn = current.angleTo(previous);
      assert(turn < .16, `${label} rotated ${turn} rad`);
      const distance = Math.hypot(p.x - x, p.y - y, p.z - z);
      assert(distance < H(.2), `${label} moved ${distance / H(1)} m`);
    }
    previous.copy(current);
    if (mode === "ride" && b.mode === "ride") {
      const change = Math.hypot(b.vx - vx, b.vy - vy, b.vz - vz);
      assert(change < H(2), `${label} velocity changed by ${change / H(1)} m/s`);
    }
    if (b.mode === "ride" || b.mode === "slide") seated(b, label);
    if (mode === "ride" && b.mode === "air" && b.vy > 0) steep ||= Math.max(Math.abs(p.roll), Math.abs(p.pitch)) > 1.2;
    if (b.mode !== modes.at(-1)) modes.push(b.mode);
  }
  return { modes, steep };
}

const [x, z] = bowlPoint(-4.6, 0);
const run = new SkateGame({ ...park, spawn: { x, z, yaw: parkFrame.yaw - Math.PI / 2 } }, () => {});
for (const [steer, start, duration, ticks] of [
  ["left", 84, 180, 240], ["left", 90, 180, 245],
  ["right", 102, 180, 210], ["right", 120, 15, 215], ["right", 130, 26, 204], ["right", 135, 90, 215],
] as const) {
  const { modes } = play(run, `${steer} ${start}/${duration}`, ticks, cruise, steer, start, duration);
  assert.deepEqual(modes, ["loop", "air", "ride"]);
}
assert.deepEqual(play(run, "late exit", 212, cruise, "right", 135, 13).modes, ["loop", "ride"]);
const opposite = new SkateGame({ ...park, spawn: { x, z, yaw: parkFrame.yaw + Math.PI / 2 } }, () => {});
assert.deepEqual(play(opposite, "near lip", 204, cruise, "left", 131, 20).modes, ["loop", "air", "ride"]);
assert.deepEqual(play(run, "deck slide", 223, cruise, "right", 120, 180).modes, ["loop", "air", "slide", "ride"]);
for (const [start, duration] of [[69, 60], [75, 180]]) {
  const { modes, steep } = play(run, `return ${start}`, 365, cruise, "right", start, duration);
  assert.deepEqual(modes, ["loop", "air", "ride", "air", "ride"]);
  assert(steep);
}

if (FRONT_BOWL) {
  for (const [start, duration] of [[108, 180], [114, 60]]) {
    const { modes } = play(run, `coping ${start}/${duration}`, 274, cruise, "right", start, duration);
    assert.ok(modes.includes("grind") && !modes.includes("bail"));
  }
  const z = bowlStart("tunnel")!.z;
  const crossing = new SkateGame({ ...park, spawn: { x: X(19), z, yaw: -96 * Math.PI / 180 } }, () => {});
  assert.deepEqual(play(crossing, "tunnel 19", 204, 0).modes, ["ride", "loop"]);
  const wall = new SkateGame({ ...park, spawn: { x: X(18.2), z, yaw: -Math.PI / 2 } }, () => {});
  const { steep, modes } = play(wall, "pipe side", 340, 0);
  assert.deepEqual(modes, ["ride", "air", "ride", "air", "ride"]);
  assert(steep);
} else {
  const [x, z] = bowlPoint(25, -.5);
  const entry = new SkateGame({ ...park, spawn: { x, z, yaw: parkFrame.yaw + Math.PI } }, () => {});
  assert.deepEqual(play(entry, "side roll-in", 95, cruise).modes, ["ride"]);
}
console.log("PASS: Alamosa support rotation, displacement, velocity, wheel contact and steep returns.");
