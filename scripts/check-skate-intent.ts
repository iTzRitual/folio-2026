import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SKATE_PIPE } from "@/config/skatePipe";
import { SkateGame } from "@/lib/skate/game";
import { createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";

const { tick } = SKATE.ride;
const park = createPark(false);
const [x, z] = bowlPoint(0, 0);

for (const sign of [-1, 1]) {
  const yaw = parkFrame.yaw - sign * Math.PI / 2;
  const start = () => new SkateGame({ ...park, spawn: { x, z, yaw } }, () => {});
  const turn = sign > 0 ? "right" : "left";
  const carve = start();
  carve.input.set("up", true);
  let turned = false;
  for (let frame = 0; frame < 60; frame++) {
    carve.input.set(turn, frame >= 22 && frame < 42);
    carve.update(tick);
    assert.equal(carve.board.mode, "ride", "A turn through the pipe mouth stays a carve");
    if (frame === 42) turned = Math.abs(carve.board.heading - yaw) > .15;
  }
  assert(turned);

  for (const steering of [false, true]) {
    const game = start();
    const { board, input } = game;
    const speed = .31;
    Object.assign(board, { speed, vx: speed * Math.cos(yaw), vz: -speed * Math.sin(yaw) });
    let switches = 0;
    for (let frame = 0; frame < 212; frame++) {
      const previous = board.heading;
      input.set(turn, steering && frame >= 55 && frame < 119);
      game.update(tick);
      if (frame === 1) assert.equal(board.mode, "loop");
      if (Math.cos(previous - board.heading) >= 0) continue;
      assert(board.speed >= (input.x ? SKATE_PIPE.intent.speed : SKATE.ride.switchSpeed), "No pivot at the stall");
      switches++;
    }
    assert.equal(switches, 1, `Expected one switch on the confirmed rollback (${sign}, steering ${steering})`);
  }
}

console.log("PASS: intentional loop approaches, uninterrupted carves, slow exits and confirmed rollbacks.");
