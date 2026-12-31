import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import type { Bend, Point } from "@/lib/skate/course";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, stripBox } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { resolveShell } from "@/lib/skate/pipeContact";
import { parkFrame, pipeFrame, ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";

const { x, z, left, right, radius, centerY, floor } = skylight;
const { tick, cruise } = SKATE.ride;
const { shell, ride } = SKATE_PIPE;
const coping = H(ALAMOSA_DECK);
assert(Math.abs(centerY - coping - H(.05)) < 1e-7);
assert(Math.abs(coping - floor - H(2.65)) < 1e-7);
const ends = [left - radius, right + radius];
const bend: Bend = {
  frame: (px, pz) => ({ u: pipeFrame.z(px, pz), dx: parkFrame.dx(0, 1), dz: parkFrame.dz(0, 1) }),
  includes(px, pz) {
    const u = pipeFrame.x(px, pz);
    return u >= ends[0] && u <= ends[1] && Math.abs(pipeFrame.z(px, pz) - z) <= radius;
  },
  rows: w => ends.map(u => [parkFrame.x(u, w), parkFrame.z(u, w)] as const),
};
const profile = Array.from({ length: 2 * shell.segments + 1 }, (_, i): Point => {
  const angle = Math.PI / 2 * (i / shell.segments - 1);
  return [z + radius * Math.sin(angle), centerY - radius * Math.cos(angle)];
});
const bounds = stripBox(profile, bend);
const park = createPark(false, 0, () => ({
  bounds, spawn: { x, z, yaw: parkFrame.yaw }, rails: [], gaps: [], boosts: [],
  onTerrain: () => true, supported: () => true, wallRide: () => false,
  ramps: [{ ...bounds, axis: "z", kind: "bank", bowl: true, bend, profile, base: profile.map(() => 0), drop: 0 }],
}));

function start(px: number, heading: number, speed: number, pz = z) {
  const events: SkateEvent[] = [];
  const spawn = { x: parkFrame.x(px, pz), z: parkFrame.z(px, pz), yaw: heading + parkFrame.yaw };
  const game = new SkateGame({ ...park, spawn }, event => events.push(event));
  const { board, input } = game;
  board.speed = speed;
  board.vx = speed * Math.cos(spawn.yaw);
  board.vz = -speed * Math.sin(spawn.yaw);
  return { game, board, input, events };
}

for (const sign of [-1, 1]) {
  const { game, board, input, events } = start(sign > 0 ? left - H(1) : right + H(1), sign > 0 ? 0 : Math.PI, 0);
  input.set("up", true);
  for (let i = 0; i < 300 && sign * (pipeFrame.x(board.x, board.z) - x) <= right - x; i++) {
    game.update(tick);
    assert.equal(board.mode, "ride");
    assert(Math.abs(board.y - floor) < 1e-6 && Math.abs(pipeFrame.z(board.x, board.z) - z) < H(.01));
  }
  assert(sign * (pipeFrame.x(board.x, board.z) - x) > right - x);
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
    const u = pipeFrame.x(b.x, b.z), w = pipeFrame.z(b.x, b.z) - z;
    if (track === undefined) {
      assert(pipeFrame.dz(b.vx, b.vz) * sign > 0);
      track = u;
    }
    assert(!game.saveCheckpoint());
    assert(u >= left && u <= right);
    assert(Math.abs(Math.hypot(w, b.y - centerY) - radius) < 1e-7);
    assert(Math.abs(w * pipeFrame.dz(b.vx, b.vz) + (b.y - centerY) * b.vy) < 1e-7);
    assert(Math.abs(pipeFrame.x(p.x, p.z) - u) < 1e-7);
    assert(Math.abs(b.speed - Math.hypot(b.vx, b.vy, b.vz)) < 1e-7);
    hull.update(p, b.steer);
    for (let i = 0; i < hull.points.length; i += 3) {
      const across = pipeFrame.z(p.x + hull.points[i], p.z + hull.points[i + 2]) - z;
      const r = Math.hypot(p.y + hull.points[i + 1] - centerY, across);
      assert(r <= radius + .00005);
    }
    if (b.y > centerY + radius * Math.cos(shell.opening)) {
      const axial = pipeFrame.dx(b.vx, b.vz);
      if (carve) {
        assert(axial > .05 * b.speed);
        assert(Math.abs(axial - b.speed * Math.cos(b.heading + pipeFrame.yaw)) < .001);
      } else {
        assert(Math.abs(u - px) < 1e-7);
        assert(Math.abs(axial) < 1e-7);
      }
      if (b.y > centerY + radius * .99) {
        assert(new Vector3(0, 1, 0).applyQuaternion(rotation).y < -.98);
        inverted = true;
      }
    }
    if (inverted && b.y < centerY && b.vy < 0) {
      assert(w * sign < 0);
      descending = true;
    }
  }
  assert(inverted && descending);
  assert.equal(b.mode, "ride");
  assert(Math.abs(b.y - floor) < 1e-7 && Math.abs(pipeFrame.z(b.x, b.z) - z) < 1e-7);
  assert(pipeFrame.dz(b.vx, b.vz) * sign > 0);
  if (carve) assert(pipeFrame.dx(b.vx, b.vz) * sign < 0);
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
  const { game, board: b, input, events } = start(test === "release" ? x + H(2) : x, Math.PI / 2, speed);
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
    for (let i = 0; i < 180 && b.mode === "air"; i++) {
      game.update(tick);
      assert(Math.abs(pipeFrame.x(b.x, b.z) - x - H(2)) < 1e-7);
      assert(Math.abs(pipeFrame.x(b.support.x, b.support.z) - x - H(2)) < 1e-7);
    }
    assert.equal(b.mode, "ride");
    assert(Math.abs(b.y - park.groundHeight(b.x, b.z)) < 1e-7);
  } else {
    assert.equal(b.mode, "ride");
    assert(peak > floor && peak < centerY);
    if (entered) assert(pipeFrame.dz(b.vx, b.vz) > 0);
  }
}

function overhead(px: number, y: number) {
  const { board: b } = start(px, Math.PI / 2, 0);
  const hull = new BoardHull();
  b.mode = "air";
  b.y = b.support.y = y;
  b.vy = cruise;
  hull.update(b.support);
  resolveShell(b, hull, { deckX: b.x, deckY: y - cruise * tick, deckZ: b.z });
  return b.vy;
}

const roof = centerY + radius;
for (const sign of [-1, 1]) {
  const hull = new BoardHull();
  const outside = z + sign * (radius + shellThickness(Math.PI / 2) + BOARD_SHAPE.halfWidth + H(.01));
  const { board: b } = start(x, 0, cruise, outside);
  const { x: px, z: pz, vx, vz } = b;
  b.y = b.ground = coping;
  b.support.y = coping + BOARD_SHAPE.clearance;
  hull.update(b.support);
  resolveShell(b, hull, { deckX: px - tick * vx, deckY: b.support.y, deckZ: pz - tick * vz });
  assert(b.x === px && b.z === pz && b.y === coping && b.vx === vx && b.vz === vz);

  const end = sign < 0 ? left : right;
  const u = end + sign * (BOARD_SHAPE.halfLength - H(.02));
  const { board: rim } = start(u, sign < 0 ? 0 : Math.PI, cruise);
  rim.y = rim.support.y = roof + shellThickness(0) / 2;
  hull.update(rim.support);
  resolveShell(rim, hull, { deckX: rim.x - tick * rim.vx, deckY: rim.y, deckZ: rim.z - tick * rim.vz });
  assert(sign * (pipeFrame.x(rim.x, rim.z) - end) >= BOARD_SHAPE.halfLength);
  assert(Math.abs(pipeFrame.z(rim.x, rim.z) - z) < 1e-7);
  assert(Math.hypot(rim.vx, rim.vz) < 1e-7);

  const lane = end - sign * H(.6), across = outside - sign * H(.06);
  const { board: side } = start(lane, 0, cruise, across);
  side.y = side.support.y = centerY + H(.1);
  side.vx = parkFrame.dx(cruise, -sign * cruise);
  side.vz = parkFrame.dz(cruise, -sign * cruise);
  hull.update(side.support);
  resolveShell(side, hull, { deckX: side.x - tick * side.vx, deckY: side.y, deckZ: side.z - tick * side.vz });
  assert(sign * (pipeFrame.z(side.x, side.z) - across) > 0);
  assert(Math.abs(pipeFrame.x(side.x, side.z) - lane) < 1e-7);
  assert(Math.abs(pipeFrame.dx(side.vx, side.vz) - cruise) < 1e-7);
  assert(Math.abs(pipeFrame.dz(side.vx, side.vz)) < cruise * .05);
}

assert.equal(overhead(right + H(1), roof), cruise);
assert.equal(overhead(x, roof + shellThickness(0) + H(1)), cruise);
for (const [i, rib] of ribs.entries()) {
  assert(overhead(rib.center, roof) < cruise * .05);
  if (i) assert(overhead((ribs[i - 1].end + rib.start) / 2, roof) < cruise * .05);
}
console.log("PASS: Alamosa axial travel, two-way carves, all eight glass lanes in both directions, rollback, braking and release.");
