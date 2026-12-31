import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, ALAMOSA_JOIN, SKATE_PIPE as pipe } from "@/config/skatePipe";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";
import { BOARD_SHAPE } from "@/lib/skate/support";

const park = createPark(false);
const hull = new BoardHull();
const east = (u: number) => X(pipe.x + u), south = (w: number) => Z(pipe.z + w);
const { tick, cruise } = SKATE.ride;

function start(u: number, w: number, yaw: number, speed: number) {
  const spawn = { x: east(u), z: south(w), yaw };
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
  for (let i = 0; i < 360 && b.x > east(14); i++) {
    game.update(tick);
    if (b.mode === "air") {
      if (!airborne && action === "push" && speed === cruise) assert(b.vx < -.9 * cruise && Math.abs(b.vz) < .02);
      const p = b.support;
      assert(Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < BOARD_SHAPE.halfLength, "Tail caught above coping");
      airborne = true;
      continue;
    }
    assert.equal(b.mode, "ride");
    if (b.y < H(-1)) {
      grounded(b);
      rolling++;
    }
  }
  assert(rolling > 40 && b.x <= east(14));
  return airborne;
}

assert(enter(25, 0, cruise));
assert(!enter(25, -.5, cruise));
enter(ALAMOSA_JOIN - pipe.x + 1, 0, cruise);
enter(25, 1, 0);
assert(enter(25, 0, cruise, "ollie"));
assert(enter(23, -2, .13, "coast"));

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
    if (transfer.board.y < H(-1.3)) grounded(transfer.board);
  }
  assert(transfer.board.y < H(-2));

  const game = start(0, 0, sign * Math.PI / 2, .3);
  const b = game.board;
  game.update(tick);
  assert.equal(b.mode, "loop");
  for (let i = 0; i < 300 && b.mode === "loop"; i++) game.update(tick);
  assert(b.vz * sign > 0);
  grounded(b);
}
console.log("PASS: Alamosa board contact after roll-ins, drops, ollies, coping transfers and loop rollbacks.");
