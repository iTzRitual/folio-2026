import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import type { Point } from "@/lib/skate/course";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { resolveShell } from "@/lib/skate/pipeContact";
import { ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";

const { x, z, left, right, radius, centerY, floor } = skylight;
const { tick, cruise } = SKATE.ride;
const { shell, ride } = SKATE_PIPE;
const coping = H(ALAMOSA_DECK);
assert(Math.abs(centerY - coping - H(.05)) < 1e-7);
assert(Math.abs(coping - floor - H(2.65)) < 1e-7);
const bounds = { left: left - radius, right: right + radius, back: z - radius, front: z + radius };
const profile = Array.from({ length: 2 * shell.segments + 1 }, (_, i): Point => {
  const angle = Math.PI / 2 * (i / shell.segments - 1);
  return [z + radius * Math.sin(angle), centerY - radius * Math.cos(angle)];
});
const park = createPark(false, 0, () => ({
  bounds, spawn: { x, z, yaw: 0 }, rails: [], gaps: [], boosts: [],
  onTerrain: () => true, supported: () => true, wallRide: () => false,
  ramps: [{ ...bounds, axis: "z", kind: "bank", bowl: true, profile, base: profile.map(() => 0), drop: 0 }],
}));

function start(px: number, heading: number, speed: number) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(park, event => events.push(event));
  const { board, input } = game;
  Object.assign(board, { x: px, y: floor, ground: floor, heading, yaw: heading, speed,
    vx: speed * Math.cos(heading), vz: -speed * Math.sin(heading) });
  Object.assign(board.support, { x: px, yaw: heading });
  return { game, board, input, events };
}

for (const sign of [-1, 1]) {
  const { game, board, input, events } = start(sign > 0 ? left - H(1) : right + H(1), sign > 0 ? 0 : Math.PI, 0);
  input.set("up", true);
  for (let i = 0; i < 300 && sign * (board.x - x) <= right - x; i++) {
    game.update(tick);
    assert.equal(board.mode, "ride");
    assert(Math.abs(board.y - floor) < 1e-6 && Math.abs(board.z - z) < H(.01));
  }
  assert(sign * (board.x - x) > right - x);
  assert(!events.length);
}

function lap(px: number, sign: number, speed: number, carve = false) {
  const { game, board: b, input, events } = start(px, carve ? 0 : -sign * Math.PI / 2, speed);
  const hull = new BoardHull(), last = new Vector3(), rotation = new Quaternion(), previous = new Quaternion();
  const euler = new Euler();
  input.set("up", true);
  let track: number | undefined, inverted = false, descending = false;
  for (let frame = 0; frame < 360; frame++) {
    if (carve) input.set(sign > 0 ? "right" : "left", frame < 75);
    if (carve && descending) input.set("right", true);
    game.update(tick);
    const p = b.support;
    rotation.setFromEuler(euler.set(p.roll, p.yaw, p.pitch, "YZX"));
    if (frame) {
      assert(last.distanceTo(p) < .009);
      assert(previous.angleTo(rotation) < .13);
    }
    last.copy(p);
    previous.copy(rotation);
    if (b.mode !== "loop") {
      assert.equal(b.mode, "ride");
      if (track !== undefined) break;
      continue;
    }
    if (track === undefined) {
      assert(b.vz * sign > 0);
      track = b.x;
    }
    assert(!game.saveCheckpoint());
    assert(b.x >= left && b.x <= right);
    assert(Math.abs(Math.hypot(b.z - z, b.y - centerY) - radius) < 1e-7);
    assert(Math.abs(b.speed - Math.hypot(b.vx, b.vy, b.vz)) < 1e-7);
    hull.update(p);
    for (let i = 0; i < hull.points.length; i += 3) {
      const r = Math.hypot(p.y + hull.points[i + 1] - centerY, p.z + hull.points[i + 2] - z);
      assert(r <= radius + .00005);
    }
    if (b.y > centerY + radius * Math.cos(shell.opening)) {
      if (!carve) assert(Math.abs(b.x - px) < 1e-7);
      assert(Math.abs(b.vx) < 1e-7);
      if (b.y > centerY + radius * .99) {
        assert(new Vector3(0, 1, 0).applyQuaternion(rotation).y < -.98);
        inverted = true;
      }
    }
    if (inverted && b.y < centerY && b.vy < 0) {
      assert((b.z - z) * sign < 0);
      descending = true;
    }
  }
  assert(inverted && descending);
  assert.equal(b.mode, "ride");
  assert(Math.abs(b.y - floor) < 1e-7 && Math.abs(b.z - z) < 1e-7 && b.vz * sign > 0);
  if (carve) assert(b.vx * sign < 0);
  assert.deepEqual(events.filter(e => e.type === "trick"), [{ type: "trick", name: "Skylight Loop", points: ride.points }]);
  assert(events.some(e => e.type === "land"));
}

for (const sign of [-1, 1]) {
  lap(x, sign, 0);
  lap(x - H(2.5), sign, cruise, true);
  lap(x + sign * H(1.55), sign, cruise);
  lap(sign > 0 ? left + H(.35) : right - H(.35), sign, cruise);
  for (const [i, rib] of ribs.entries()) {
    if (i) lap((ribs[i - 1].end + rib.start) / 2, sign, cruise);
  }
}

for (const test of ["slow", "rollback", "brake", "release"] as const) {
  const speed = { slow: .12, rollback: .3, brake: cruise, release: .64 }[test];
  const { game, board: b, input, events } = start(x, Math.PI / 2, speed);
  let entered = false, peak = floor;
  if (test === "brake") input.set("up", true);
  for (let i = 0; i < 260; i++) {
    if (test === "brake" && i === 12) input.set("down", true);
    game.update(tick);
    peak = Math.max(peak, b.y);
    if (b.mode === "loop") entered = true;
    else if (entered) break;
  }
  assert.equal(entered, test !== "slow");
  assert(!events.some(e => e.type === "trick"));
  if (test === "release") {
    assert.equal(b.mode, "air");
    assert(b.y > centerY && b.vy > 0);
  } else {
    assert.equal(b.mode, "ride");
    assert(peak > floor && peak < centerY);
    if (entered) assert(b.vz > 0);
  }
}

function overhead(px: number, y: number) {
  const { board: b } = start(px, Math.PI / 2, 0);
  const hull = new BoardHull();
  b.mode = "air";
  b.y = b.support.y = y;
  b.vy = cruise;
  hull.update(b.support);
  resolveShell(b, hull, { deckX: px, deckY: y - cruise * tick, deckZ: z });
  return b.vy;
}

for (const sign of [-1, 1]) {
  const { board: b } = start(x, 0, cruise);
  const hull = new BoardHull();
  b.y = b.ground = coping;
  b.support.y = coping + (b.support.y - floor);
  hull.update(b.support);
  const outside = z + sign * (radius + shellThickness(Math.PI / 2) + hull.maxZ + H(.01));
  b.z = b.support.z = outside;
  resolveShell(b, hull, { deckX: x - tick * cruise, deckY: b.support.y, deckZ: outside });
  assert(b.z === outside && b.y === coping && b.vx === cruise);
}

const roof = centerY + radius;
assert.equal(overhead(right + H(1), roof), cruise);
assert.equal(overhead(x, roof + shellThickness(0) + H(1)), cruise);
for (const [i, rib] of ribs.entries()) {
  assert(overhead(rib.center, roof) < cruise * .05);
  if (i) assert(overhead((ribs[i - 1].end + rib.start) / 2, roof) < cruise * .05);
}
console.log("PASS: Alamosa axial travel, two-way carves, all eight glass lanes in both directions, rollback, braking and release.");
