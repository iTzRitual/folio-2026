import assert from "node:assert/strict";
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
  let lifted = false, landed = false;
  for (let i = 0; i < 200; i++) {
    const { x, z } = b;
    exit.update(tick);
    assert(Math.hypot(b.x - x, b.z - z) < 2 * cruise * tick, `Discontinuous bowl exit at ${u}, direction ${sign}`);
    if (b.mode === "air") lifted = true;
    if (lifted && b.mode === "ride") landed = true;
  }
  assert(lifted && landed);
}

for (const sign of [-1, 1]) {
  const transfer = start(7, sign * pipe.radius, 0, cruise);
  transfer.input.set("grind", true);
  transfer.input.set("up", true);
  transfer.update(14 * tick);
  assert.equal(transfer.board.mode, "grind");
  transfer.input.set("grind", false);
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
console.log("PASS: Alamosa board contact after roll-ins, drops, ollies, coping transfers and loop rollbacks.");
