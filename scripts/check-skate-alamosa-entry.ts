import "./check-skate-intent";
import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, SKATE_PIPE as pipe } from "@/config/skatePipe";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H } from "@/lib/skate/klodzkoPlan";
import { bowlPoint, parkFrame, pipeFrame, skylight } from "@/lib/skate/pipePlan";
import { createPark } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";
import { BOARD_SHAPE } from "@/lib/skate/support";

const park = createPark(false);
const hull = new BoardHull();
const along = (b: SkateBoard) => (pipeFrame.x(b.x, b.z) - skylight.x) / H(1);
const { tick, cruise } = SKATE.ride;

function start(u: number, w: number, yaw: number, speed: number) {
  const [x, z] = bowlPoint(u, w);
  yaw += parkFrame.yaw;
  const spawn = { x, z, yaw };
  const game = new SkateGame({ ...park, spawn }, () => {});
  Object.assign(game.board, { speed, vx: speed * Math.cos(yaw), vz: -speed * Math.sin(yaw) });
  return game;
}

function grounded(b: SkateBoard) {
  const p = b.support;
  assert.equal(b.mode, "ride");
  assert(Math.abs(b.y - park.groundHeight(b.x, b.z)) < 1e-6);
  const distance = Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z);
  assert(distance < BOARD_SHAPE.front, `Deck displaced by ${distance / H(1)} m from contact`);
  hull.update(p, b.steer);
  let gap = Infinity;
  for (let i = 0; i < hull.points.length; i += 3) {
    const floor = park.groundHeight(p.x + hull.points[i], p.z + hull.points[i + 2]);
    gap = Math.min(gap, p.y + hull.points[i + 1] - floor);
  }
  assert(gap > -H(.01) && gap < BOARD_SHAPE.radius, `Hull clearance ${gap / H(1)} m`);
}

function enter(u: number, w: number, speed: number, action: "push" | "coast" | "ollie" = "push") {
  const game = start(u, w, Math.PI, speed);
  const b = game.board;
  assert.equal(b.y, H(ALAMOSA_DECK));
  game.input.set("up", action === "push");
  if (action === "ollie") game.input.flick("ollie");
  let airborne = false, rolling = 0;
  for (let i = 0; i < 360 && along(b) > 14; i++) {
    game.update(tick);
    if (b.mode === "air") {
      if (!airborne && action === "push" && speed === cruise) {
        assert(pipeFrame.dx(b.vx, b.vz) < -.9 * cruise && Math.abs(pipeFrame.dz(b.vx, b.vz)) < .02);
      }
      const p = b.support;
      assert(Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < BOARD_SHAPE.halfLength, "Tail caught above coping");
      airborne = true;
      continue;
    }
    assert.equal(b.mode, "ride");
    if (b.y < H(ALAMOSA_DECK - 2.1)) {
      grounded(b);
      rolling++;
    }
  }
  assert(rolling > 40 && along(b) <= 14);
  return airborne;
}

assert(enter(25, 0, cruise));
assert(!enter(25, -.5, cruise));
enter(25.5, 0, cruise);
enter(25, 1, 0);
assert(enter(25, 0, cruise, "ollie"));
assert(enter(23, -2, .13, "coast"));

for (const [x, z, yaw] of [[10.017, 3.734, 1.596], [10.406, 3.711, 1.645]]) {
  for (const speed of [0, cruise * .57, cruise]) {
    const game = start(x, z, yaw, speed);
    game.input.set("up", true);
    let contacts = 0;
    for (let i = 0; i < 240; i++) {
      game.update(tick);
      if (game.board.mode !== "ride" || game.board.y >= H(ALAMOSA_DECK - 1.35)) continue;
      grounded(game.board);
      contacts++;
    }
    assert(contacts > 15);
  }
}

for (const u of [-6.5, 6.8]) for (const sign of [-1, 1]) {
  const exit = start(u, 0, sign * Math.PI / 2, cruise);
  exit.input.set("up", true);
  const b = exit.board;
  let takeoff = -1, landed = false;
  const drop = H(ALAMOSA_DECK) - b.y;
  const duration = Math.ceil((cruise + Math.sqrt(cruise ** 2 + 2 * SKATE.ride.gravity * drop)) / SKATE.ride.gravity / tick);
  for (let i = 0; i < 200 || (!landed && i <= takeoff + duration); i++) {
    const { x, z } = b;
    exit.update(tick);
    assert(Math.hypot(b.x - x, b.z - z) < 2 * cruise * tick, `Discontinuous bowl exit at ${u}, direction ${sign}`);
    if (takeoff < 0 && b.mode === "air") takeoff = i;
    if (takeoff >= 0 && !landed && b.mode === "ride") {
      assert(b.y < H(ALAMOSA_DECK) && b.vy < 0 && i - takeoff > 20);
      landed = true;
    }
  }
  assert(takeoff >= 0 && takeoff < 200 && landed, `Bowl exit at ${u}, direction ${sign}, lifted at ${takeoff}, ended ${b.mode}`);
}

for (const sign of [-1, 1]) {
  const transfer = start(7, sign * pipe.radius, 0, cruise);
  transfer.input.set("up", true);
  transfer.update(14 * tick);
  assert.equal(transfer.board.mode, "grind");
  const turn = sign > 0 ? "left" : "right";
  transfer.input.set(turn, true);
  transfer.update(4 * tick);
  transfer.input.set(turn, false);
  transfer.update(14 * tick);
  assert.equal(transfer.board.mode, "air");
  for (let i = 0; i < 110; i++) {
    transfer.update(tick);
    if (transfer.board.y < H(ALAMOSA_DECK - 2.4)) grounded(transfer.board);
  }
  assert(transfer.board.y < H(ALAMOSA_DECK - 3.1));

  const game = start(0, 0, sign * Math.PI / 2, .3);
  const b = game.board;
  game.update(tick);
  assert.equal(b.mode, "loop");
  for (let i = 0; i < 300 && b.mode === "loop"; i++) game.update(tick);
  assert(pipeFrame.dz(b.vx, b.vz) * sign > 0);
  grounded(b);
}

for (const sign of [-1, 1]) {
  const heading = -sign * Math.PI / 2;
  const turn = sign > 0 ? "right" : "left";
  for (const [u, angle] of [[0, .36], [sign * 4.4, .14], [0, 0]]) {
    const game = start(u, 0, heading + angle, cruise);
    game.input.set("up", true);
    game.input.set(turn, !angle);
    for (let frame = 0; frame < 27; frame++) {
      game.update(tick);
      assert.equal(game.board.mode, "ride");
    }
    if (angle) assert.equal(game.board.heading, heading + angle + parkFrame.yaw);
    else assert((heading + parkFrame.yaw - game.board.heading) * sign > .3);
  }

  const game = start(0, 0, heading, cruise);
  const b = game.board;
  const initial = b.heading;
  game.input.set("up", true);
  let settled = 0, inverted = false;
  for (let frame = 0; frame < 300; frame++) {
    game.input.set(turn, frame >= 2 && frame < 22);
    game.update(tick);
    const change = (initial - b.heading) * sign;
    if (frame === 21) {
      assert(change > .12 && along(b) < -.06);
      assert(pipeFrame.dx(b.vx, b.vz) < -.08);
      assert(b.steer * sign > .02);
    }
    if (frame === 60) settled = change;
    if (frame > 60) assert(Math.abs(change - settled) < .002);
    if (b.y > skylight.centerY + skylight.radius * .99) inverted = true;
    if (b.mode !== "loop") break;
  }
  assert(inverted && settled > .2 && settled < .28);
  assert.equal(b.mode, "ride");
  assert.equal(Math.abs(b.steer), 0);
  assert(along(b) < -3 && Math.abs(b.y - skylight.floor) < 1e-7);

  const crown = start(0, 0, heading, cruise);
  for (let frame = 0; frame < 142; frame++) {
    const control = frame < 100 ? 0 : frame < 114 ? .8 : -.8;
    crown.input.stick(sign * control, -1);
    crown.update(tick);
    const board = crown.board;
    assert.equal(board.mode, "loop");
    if (frame === 113 || frame === 141) {
      assert(board.y > skylight.centerY + .75 * skylight.radius);
      assert((initial - board.heading) * sign * control > .03);
      assert(pipeFrame.dx(board.vx, board.vz) * control < -.015);
      assert(board.steer * sign * control > .02);
    }
  }

  const carve = start(0, 0, heading, cruise);
  carve.input.stick(0, -1);
  carve.update(tick);
  assert.equal(carve.board.mode, "loop");
  carve.input.stick(sign, -1);
  for (let frame = 0; frame < 55 && carve.board.mode === "loop"; frame++) carve.update(tick);
  assert.equal(carve.board.mode, "ride");
  assert(carve.board.y < skylight.centerY && carve.board.vy > 0);
  assert((initial - carve.board.heading) * sign > .4);
  assert(pipeFrame.dx(carve.board.vx, carve.board.vz) < -.2);

  const outward = start(sign * 4.1, 0, heading, cruise);
  const previous = new Vector3(), rotation = new Quaternion(), last = new Quaternion(), euler = new Euler();
  let released = false;
  for (let frame = 0; frame < 220; frame++) {
    outward.input.stick(frame >= 60 && frame < 90 ? -1 : 0, -1);
    outward.update(tick);
    const board = outward.board, p = board.support;
    rotation.setFromEuler(euler.set(p.roll, p.yaw, p.pitch, "YZX"));
    if (frame) {
      assert(previous.distanceTo(p) < .012);
      assert(last.angleTo(rotation) < .15);
    }
    previous.copy(p);
    last.copy(rotation);
    if (board.mode === "air" && !released) {
      assert(sign * along(board) > pipe.length / 2);
      assert(sign * pipeFrame.dx(board.vx, board.vz) > .12);
      released = true;
    }
    if (released && board.mode !== "air") break;
  }
  assert(released && (outward.board.mode === "ride" || outward.board.mode === "slide"));
}
console.log("PASS: Alamosa roll-ins, drops, ollies, coping transfers, loop rollbacks, steering and carve exits.");
