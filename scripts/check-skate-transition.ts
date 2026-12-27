import { testPark } from "./skate-test-park";
import { pushCadence } from "./skate-test-drive";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { contains, rampSlope } from "@/lib/skate/park";
import { angleTo } from "@/lib/skate/ride";

const { ride } = SKATE;
const { tick, gravity } = ride;
const near = (a: number, b: number, tolerance = 1e-6) =>
  assert(Math.abs(a - b) <= tolerance, `Expected ${b} ± ${tolerance}, received ${a}`);

function session(portrait = false) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(testPark(portrait), event => events.push(event));
  function until(done: () => boolean, max = 600) {
    for (let i = 0; i < max; i++) {
      if (done()) return;
      game.update(tick);
    }
    assert.fail("Unreachable position " + JSON.stringify(game.board));
  }
  const tricks = () => events.flatMap(e => e.type === "trick" ? [e.name] : []);
  return { game, b: game.board, input: game.input, events, tricks, step: () => game.update(tick), until };
}

function quarter(portrait: boolean, turbo: boolean, move?: SkateFlick, spin = false) {
  const { game, b, input, events, tricks, step, until } = session(portrait);
  const ramp = game.park.ramps.find(part => part.kind === "quarter" && part.back < b.z && part.front > b.z)!;
  const lip = ramp.profile.at(-1)![1];
  input.set("up", true);
  const push = pushCadence(input);
  if (move) input.set("jump", true);
  until(() => {
    if (turbo) push();
    return b.y >= lip * .68;
  });
  input.set("up", true);
  const approach = b.mode;
  assert.equal(approach, "ride");
  if (move) input.flick(move);
  let speed = b.speed;
  until(() => {
    if (b.mode === "air") return true;
    speed = b.speed;
    return false;
  }, 50);
  const start = { ...b };
  if (!move) {
    near(start.y, lip);
    near(start.speed, speed, .012);
    near(start.vy, start.vx * rampSlope(ramp, b.x, b.z));
    assert(start.vy > .96 * start.speed);
  }
  let peak = b.y, peakPitch = b.pitch, duration = 0;
  let previous = b.yaw;
  while (b.mode === "air" && duration < 2) {
    if (spin) input.set("left", duration < .235);
    previous = b.yaw;
    step();
    duration += tick;
    if (b.y > peak) {
      peak = b.y;
      peakPitch = b.pitch;
    }
    if (b.mode === "air") {
      near(b.vy, start.vy - gravity * duration);
      near(b.y, start.y + start.vy * duration - gravity * duration ** 2 / 2);
      if (!spin) near(b.heading, start.heading);
    }
  }
  near(peak, start.y + start.vy ** 2 / (2 * gravity), .00003);
  if (!spin) assert(peakPitch > 1, "The deck retains its steep nose at the apex");
  assert.equal(b.mode, "ride");
  assert.equal(events.filter(e => e.type === "pop").length, Number(!!move));
  if (!move) {
    assert.deepEqual(tricks(), []);
    near(duration, 2 * start.vy / gravity, tick);
    near(angleTo(previous, b.yaw), 0);
    assert(b.vx < 0 && Math.cos(b.heading) < -.99, "Landing swaps the leading truck without spinning the deck");
  } else {
    assert(tricks().includes(move === "ollie" ? "Ollie" : "Kickflip"));
    assert(tricks().includes("Quarter Air"));
    assert.equal(tricks().includes("180 Spin"), spin);
  }
  if (!spin) {
    until(() => {
      assert(!b.braking, "Holding W carries the return instead of braking");
      return b.x < ramp.left - .065;
    }, 160);
    assert(b.vx < -.38 && b.speed >= ride.cruise * .94);
    input.set("up", false);
    input.set("down", true);
    step();
    assert(b.braking);
  }
  return peak - lip;
}

for (const portrait of [false, true]) {
  const normal = quarter(portrait, false);
  const fast = quarter(portrait, true);
  const popped = quarter(portrait, false, "ollie");
  quarter(portrait, false, "kickflip", true);
  assert(normal > .025 && fast > normal * 3 && popped > fast);
}

{
  const { b, game, events, step } = session();
  const part = game.park.ramps.find(r => r.kind === "quarter" && r.back < b.z)!;
  Object.assign(b, { x: part.left, vx: .27, speed: .27 });
  let maximum = 0;
  for (let i = 0; i < 160; i++) {
    step();
    assert.equal(b.mode, "ride");
    maximum = Math.max(maximum, b.y);
  }
  assert(maximum > .006 && maximum < .02 && b.vx < 0, "Coasting uphill can stall before the lip");
  assert.deepEqual(events, []);
}

for (const heading of [0, Math.PI]) {
  for (const boost of [false, true]) {
    const { game, input, b, events, until, step } = session();
    const right = heading === 0;
    const kicker = game.park.ramps.find(r => r.kind === "kicker" && (r.left < .5) === right)!;
    const sign = right ? 1 : -1;
    const speed = boost ? ride.turbo : ride.cruise;
    const x = right ? kicker.left - .05 : kicker.right + .05;
    Object.assign(b, { x, z: .20, heading, speed, vx: speed * sign });
    input.set("up", true);
    let incoming = b.speed;
    until(() => {
      if (b.mode === "air") return true;
      incoming = b.speed;
      return false;
    }, 120);
    const start = { ...b };
    near(start.x, right ? kicker.right : kicker.left);
    near(start.vy, start.vx * rampSlope(kicker, start.x, start.z));
    near(start.speed, incoming, .012);
    assert(start.vx * sign > .25 && start.vy > .26);
    for (let i = 1; i < 13; i++) {
      step();
      near(b.x, start.x + start.vx * i * tick);
      near(b.y, start.y + start.vy * i * tick - gravity * (i * tick) ** 2 / 2);
    }
    until(() => b.mode === "ride", 180);
    assert(!events.some(e => e.type === "pop" || (e.type === "trick" && e.name === "Ollie")));
  }
}

{
  const { b, input, until, step, tricks, events } = session();
  input.set("up", true);
  input.set("jump", true);
  until(() => b.mode === "air");
  for (let i = 0; i < 4; i++) step();
  const drift = b.vy;
  input.set("jump", false);
  step();
  near(b.vy, drift + ride.charged - tick * gravity);
  until(() => b.mode === "ride");
  assert.equal(events.filter(e => e.type === "pop").length, 1);
  assert.deepEqual(tricks(), ["Ollie", "Quarter Air"]);
}


{
  const { b, game, until, events } = session();
  const part = game.park.ramps.find(r => r.kind === "quarter" && r.back < b.z)!;
  Object.assign(b, { x: part.left - .001, vx: ride.turbo, speed: ride.turbo });
  until(() => b.mode === "air", 100);
  near(b.y, part.profile.at(-1)![1]);
  assert(b.vy > .15 && b.speed ** 2 + 2 * gravity * b.y < ride.turbo ** 2);
  assert.deepEqual(events, [], "Entering at speed without any input clears the coping on momentum alone");
  until(() => b.mode === "ride", 50);
  assert(b.vx < 0 && b.vy < 0);
}

for (const portrait of [false, true]) {
  const { b, game, input, events, until } = session(portrait);
  const part = game.park.ramps.find(r => r.kind === "quarter" && r.left === game.park.bounds.left)!;
  Object.assign(b, { x: part.right + .02, z: .28, heading: Math.PI, speed: ride.cruise, vx: -ride.cruise });
  input.set("up", true);
  until(() => b.mode === "air");
  assert(b.vy > .35 && b.vx < 0);
  until(() => b.x < part.left);
  until(() => b.mode === "ride");
  assert(b.vx > 0 && b.vy < 0 && Math.cos(b.heading) > .99);
  assert.deepEqual(events.map(e => e.type), ["land"], "A truck can catch the outer coping on the way back in");
}

for (const portrait of [false, true]) {
  for (const west of [false, true]) {
    const { game, b, input, events, until, step } = session(portrait);
    const { bounds, spawn } = game.park;
    input.set(west ? "down" : "up", true);
    for (let i = 0; i < 350 && b.mode !== "fall"; i++) {
      if (west) input.set("left", i >= 252);
      else input.set("right", i >= 16 && i < 97);
      if (west && i === 140) assert(game.saveCheckpoint());
      step();
    }
    assert.equal(b.mode, "fall");
    assert(west ? b.x < bounds.left && b.vx < -.2 : b.z > bounds.front && b.vz > .3);
    const start = { ...b };
    assert(!game.saveCheckpoint());
    input.clear();
    input.flick("kickflip");
    for (let i = 1; i < SKATE.fall.duration / tick; i++) {
      step();
      const elapsed = i * tick;
      near(b.fallTime, elapsed);
      near(b.x, start.x + start.vx * elapsed);
      near(b.z, start.z + start.vz * elapsed);
      near(b.y, start.y + start.vy * elapsed - .5 * gravity * elapsed ** 2);
      near(b.vy, start.vy - gravity * elapsed);
    }
    assert(events.at(-1)?.type === "bail" && events.filter(e => e.type === "bail").length === 1);
    assert(!events.some(e => e.type === "pop" || e.type === "trick"));
    until(() => b.mode === "ride", 3);
    if (west) {
      assert(game.checkpoint);
      near(b.x, game.checkpoint.x);
      near(b.z, game.checkpoint.z);
      near(b.y, game.checkpoint.y);
    } else {
      assert.equal(game.checkpoint, null);
      assert(Math.abs(b.x - start.x) < .02 && b.z < bounds.front && b.z > spawn.z);
      assert(!game.park.boosts.some(zone => contains(zone, b.x, b.z)));
      near(b.y, game.park.groundHeight(b.x, b.z, b.y + .001));
    }
    assert.equal(b.fallTime, 0);
    assert.equal(b.speed, 0);
    assert.equal(events.at(-1)?.type, "reset");
  }
}

{
  const { b, game, input, events, until, step } = session();
  Object.assign(b, { x: 0, z: .28, heading: -Math.PI / 2, speed: ride.cruise, vz: ride.cruise });
  input.flick("ollie");
  until(() => b.z > game.park.bounds.front);
  assert(b.y > 0 && b.mode === "air");
  until(() => b.y < 0);
  assert.equal(b.mode, "fall");
  assert.deepEqual(events, [{ type: "pop" }, { type: "bail", offDesk: true }]);
  input.set("reset", true);
  step();
  near(b.x, game.park.spawn.x);
  near(b.fallTime, 0);
}

console.log("PASS: inertial airs, unpowered takeoffs, leading truck swaps, open edges, gravity and checkpoint recovery.");
