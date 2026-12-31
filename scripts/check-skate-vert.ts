import assert from "node:assert/strict";
import { Euler, Quaternion } from "three";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { ALAMOSA_DECK } from "@/config/skatePipe";
import { FLIPS } from "@/config/skateTricks";
import { bowlStart } from "@/lib/skate/bowl";
import type { Bend, PlanPoint } from "@/lib/skate/course";
import { SkateGame } from "@/lib/skate/game";
import { east, H, mini, west, X, Z } from "@/lib/skate/klodzkoPlan";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";
import { contact, slopeAt } from "@/lib/skate/surface";
import { supportPose } from "@/lib/skate/support";

const events: string[] = [];
const game = new SkateGame(false, event => events.push(event.type === "trick" ? event.name : event.type));
const { park, input, board: b } = game;
const { tick, cruise, gravity } = SKATE.ride;
const { end, hip, plaza } = KLODZKO;
type Line = { name: string; x: number; z: number; yaw: number; lip: number };

function street(name: string, x: number, z: number, yaw: number, lip: number): Line {
  return { name, x: X(x), z: Z(z), yaw, lip: H(lip) };
}

function corner(name: string, [x, z]: PlanPoint, bend: Pick<Bend, "frame">, run: number, height: number): Line {
  const { dx, dz } = bend.frame(x, z);
  const reach = H(run + .7);
  return { name, x: x - dx * reach, z: z - dz * reach, yaw: Math.atan2(-dz, dx), lip: H(height) };
}

function basin(name: string, u: number, w: number, yaw: number): Line {
  const [x, z] = bowlPoint(u, w);
  return { name, x, z, yaw: yaw + parkFrame.yaw, lip: H(ALAMOSA_DECK) };
}

const tall = street("Tall", 29, 6.65, 0, end.height);
const extension = street("Extension", 29, 11.3, 0, end.vertHeight);
const plazaWall = street("Plaza", 21.6, 6, -Math.PI / 2, plaza.quarter.top);
const westWall = basin("West", -11, -4.2, Math.PI);
const deep = basin("Deep", 17, 0, 0);
const north = basin("North", 12, -10, Math.PI / 2);
const near = basin("Near", 6.8, 0, -Math.PI / 2);
const far = basin("Far", 6.8, 0, Math.PI / 2);
const lines = [
  tall, extension, plazaWall, street("Short", 25, -5.5, 0, end.height),
  corner("Pocket", west.radial(hip.run, .25), west, hip.run, hip.height),
  corner("Corner", east.radial(end.run, .75), east, end.run, end.height),
  corner("Turn", mini.turn.rows(H(end.run))[32], mini.turn, end.run, end.height),
  westWall, deep, north, near, far,
];

function start({ x, z, yaw }: Line, speed: number, reverse = false) {
  game.reset();
  input.clear();
  events.length = 0;
  const ground = park.groundHeight(x, z, park.gallery!.bottom);
  const heading = yaw + (reverse ? Math.PI : 0);
  Object.assign(b, { x, z, y: ground, ground, speed, vx: speed * Math.cos(yaw), vz: -speed * Math.sin(yaw), heading, yaw: heading });
  supportPose(park, b, heading, 0, 0, undefined, b.support);
}

type Options = {
  speed?: number;
  reverse?: boolean;
  pump?: boolean;
  transfer?: boolean;
  move?: keyof typeof FLIPS;
  at?: number | "lip" | "late";
};

function run(line: Line, { speed = cruise, reverse, pump, transfer, move, at = 1 }: Options = {}) {
  start(line, speed, reverse);
  input.set(reverse ? "down" : "up", true);
  const approach = b.heading;
  const along = () => b.vx * Math.cos(line.yaw) - b.vz * Math.sin(line.yaw);
  let launch = -1, peak = b.y, pumped = false, flicked = false, rise = 0, expectedPeak = 0;
  const label = `${line.name} ${move ?? "coast"} at ${at}`;
  const orientation = new Euler(0, 0, 0, "YZX");
  const previous = new Quaternion(), current = new Quaternion();
  for (let i = 0; i < 400; i++) {
    input.set("crouch", !!transfer || (!!pump && b.vy < .025 && launch < 0));
    if (move && !flicked && (typeof at === "number"
      ? b.vy > 0 && Math.abs(slopeAt(contact(park, b), b)) >= at
      : launch >= 0 && i === launch + (at === "lip" ? 4 : 15))) {
      input.flick(move);
      flicked = true;
    }
    const { x, y, z, vy, mode, support: { x: px, y: py, z: pz, roll, yaw, pitch } } = b;
    const popping = input.trick && at === "lip";
    game.update(tick);
    pumped ||= b.pumpTime > 0;
    assert(b.mode === "ride" || b.mode === "air", label + " " + b.mode);
    assert(Math.hypot(b.x - x, b.y - y, b.z - z) < .014, label + " position");
    assert(Math.hypot(b.support.x - px, b.support.y - py, b.support.z - pz) < .016, label + " deck motion");
    if (!move || b.mode !== mode) {
      previous.setFromEuler(orientation.set(roll, yaw, pitch));
      current.setFromEuler(orientation.set(b.support.roll, b.support.yaw, b.support.pitch));
      assert(previous.angleTo(current) < .16, label + " deck rotation " + i);
    }
    peak = Math.max(peak, b.y);
    if (b.mode === "air") {
      assert.equal(b.heading, approach, label);
      if (launch === -1) {
        launch = i;
        rise = b.vy;
        if (!flicked) assert(Math.abs(b.y - line.lip) < H(.03), label + " lip");
      } else if (!popping) assert(Math.abs(b.vy - vy + gravity * tick) < 1e-8, label + " gravity");
      if (launch === i || popping) expectedPeak = b.y + b.vy ** 2 / (2 * gravity);
      continue;
    }
    if (launch < 0) continue;
    assert(i - launch > 20 && Math.abs(peak - expectedPeak) < .00003, label + " arc");
    if (!move || typeof at === "string" || at > 1) assert(peak > line.lip + H(.1), label + " clearance");
    assert.equal(pumped, !!pump, label);
    if (move) {
      const name = (at === "late" ? "Late " : "") + FLIPS[move].name;
      const bonus = typeof at === "number" && at < .6 ? [] : ["Quarter Air"];
      assert.deepEqual(events, ["pop", name, ...bonus, "land"], label);
    } else assert.deepEqual(events, ["land"], label);
    if (transfer) {
      assert(along() > 0 && Math.abs(b.vy) < .02, label + " deck transfer");
    } else {
      assert(b.vy < 0 && b.y < line.lip && contact(park, b), label + " reentry");
      assert(Math.cos(b.heading - approach) < -.99, label + " leading truck");
      for (let j = 0; j < 20; j++) {
        game.update(tick);
        assert(b.mode === "ride" && !b.braking, label + " rollout");
      }
      assert(along() < -.17, label + " downhill");
    }
    return rise;
  }
  assert.fail(label + ` did not land at ${b.x}, ${b.y}, ${b.z} with speed ${b.speed}`);
}

for (const line of lines) {
  run(line);
  run(line, { move: "kickflip" });
}
for (const line of [tall, westWall]) {
  const pump = run(line, { pump: true }), plain = run(line);
  assert(pump > plain + .04, `${line.name} pump ${pump} vs ${plain}`);
  run(line, { transfer: true });
  run(line, { reverse: true, move: "heelflip", at: 1.8 });
  run(line, { move: "tre", at: "lip" });
  run(line, { move: "kickflip", at: "late" });
}
run(far, { speed: .72 });
run(near, { speed: .72, move: "kickflip", at: 1.8 });
run(extension, { speed: .72, move: "kickflip", at: .4 });
run(westWall, { speed: .72, move: "kickflip", at: .4 });
run(basin("Carve", -11, -4.2, -Math.PI / 2 + .18));

for (const [name, lip] of [["quarter", tall.lip], ["carve", near.lip]] as const) {
  const spawn = bowlStart(name);
  if (!spawn) continue;
  const line = { name, lip, ...spawn };
  run(line, { speed: 0 });
  run(line, { speed: 0, transfer: true });
  run(line, { speed: 0, move: "heelflip", at: "late" });
}

for (const line of [near, far]) {
  start(line, 0);
  input.set("up", true);
  let air = 0, passes = 0;
  for (let i = 0; i < 600 && passes < 3; i++) {
    if (air === 16) input.flick("heelflip");
    game.update(tick);
    if (b.mode === "air") {
      if (!air) assert(Math.cos(b.heading - line.yaw) * (-1) ** passes > .99);
      air++;
    } else {
      assert.equal(b.mode, "ride");
      if (air) passes++;
      air = 0;
    }
  }
  assert.equal(passes, 3);
  assert.deepEqual(events, Array(3).fill(["pop", "Late Heelflip", "Quarter Air", "land"]).flat());
}

start(street("Rollback", end.toe - .1, 6.65, 0, end.height), .27);
for (let i = 0; i < 120; i++) game.update(tick);
assert(b.x < X(end.toe) && b.vx < 0 && b.mode === "ride");
assert.deepEqual(events, []);

console.log("PASS: Kłodzko quarters, curved lips, bowl pockets, fakie, pumped airs, flips, reentry, transfers and rollback.");
