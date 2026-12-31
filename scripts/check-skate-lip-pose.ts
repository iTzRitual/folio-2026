import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";

const park = createPark(false);
const hull = new BoardHull();
const { tick } = SKATE.ride;

for (const [name, u, w, direction] of [
  ["North", 12, -10, 1], ["Far", 6.8, 0, 1], ["Near", 6.8, 0, -1],
] as const) {
  const [x, z] = bowlPoint(u, w);
  const yaw = parkFrame.yaw + direction * Math.PI / 2 + .29;
  const game = new SkateGame({ ...park, spawn: { x, z, yaw } }, () => {});
  const { board, input } = game;
  input.set("up", true);
  let launch = -1, grinding = 0;
  for (let i = 0; i < 500 && grinding < 8; i++) {
    if (launch >= 0 && i - launch === 11) input.holdManual();
    const p = board.support;
    const { x, y, z } = p;
    game.update(tick);
    if (launch < 0 && board.mode === "air") launch = i;
    if (launch < 0 || (!grinding && board.mode === "air")) continue;
    const label = `${name} grind tick ${++grinding}`;
    assert.equal(board.mode, "grind", label);
    const step = Math.hypot(p.x - x, p.y - y, p.z - z);
    assert(step < SKATE_COLLISION.supportStep, `${label} moved ${step}`);
    hull.update(p, board.steer);
    let gap = Infinity;
    for (let j = 0; j < hull.points.length; j += 3) {
      const height = park.groundHeight(p.x + hull.points[j], p.z + hull.points[j + 2]);
      gap = Math.min(gap, p.y + hull.points[j + 1] - height);
    }
    assert(Math.abs(gap) < SKATE_COLLISION.skin, `${label} hull gap ${gap}`);
  }
  assert.equal(grinding, 8, name);
}

console.log("PASS: Bowl coping catches keep the deck in contact without a support jump.");
