import "./check-skate-alamosa";
import "./check-skate-alamosa-entry";
import "./check-skate-alamosa-loop";
import "./check-skate-alamosa-camera";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { FRONT_BOWL, SKATE_PIPE } from "@/config/skatePipe";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";

assert(FRONT_BOWL);
assert.equal(SKATE_PIPE.x, 13.29);
assert.equal(SKATE_PIPE.z, 20.49);
assert(Math.abs(SKATE_PIPE.clockwise * 180 / Math.PI - 178.87) < 1e-8);

const park = createPark(false);
const hull = new BoardHull();
const { tick, cruise } = SKATE.ride;
const { depth, plaza } = KLODZKO;
for (let i = 0; i <= 620; i++) {
  const x = .5 + i * .05;
  if (x >= plaza.block.left && x <= plaza.block.right) continue;
  const before = park.groundHeight(X(x), Z(depth - .0001));
  const after = park.groundHeight(X(x), Z(depth + .0001));
  assert(Math.abs(before - after) < H(.001), `Street seam at ${x}`);
}

const lines = [1, 2.4, 4.55, 5.9, 7.5, 9.94, 12.5, 16, 19, 24.5, 26.8, 29.4, 30.9];
for (const x of lines) for (const sign of [-1, 1]) {
  const underArch: boolean = Math.abs(x - SKATE_PIPE.x) < SKATE_PIPE.length / 2;
  const stop = underArch ? 15.78 : 17.05;
  const spawn = { x: X(x), z: Z(sign < 0 ? stop : 13), yaw: -sign * Math.PI / 2 };
  const game: SkateGame = new SkateGame({ ...park, spawn }, () => {});
  const b = game.board;
  Object.assign(b, { speed: cruise, vz: sign * cruise });
  game.input.set("up", true);
  const target = Z(sign < 0 ? 13 : stop);
  const label = `Front run x=${x}, direction ${sign}`;
  for (let i = 0; sign * (b.z - target) < 0 && i < 160; i++) {
    game.update(tick);
    assert.equal(b.mode, "ride", label);
    assert(Math.abs(b.y - park.groundHeight(b.x, b.z)) < H(.001), label);
    const p = b.support;
    hull.update(p, b.steer);
    let gap = Infinity;
    for (let j = 0; j < hull.points.length; j += 3) {
      const floor = park.groundHeight(p.x + hull.points[j], p.z + hull.points[j + 2]);
      gap = Math.min(gap, p.y + hull.points[j + 1] - floor);
    }
    assert(Math.abs(gap) < H(.01), `${label} wheel clearance ${gap / H(1)}`);
  }
  assert(sign * (b.z - target) >= 0, label);
}

console.log("PASS: Front Alamosa placement, shared plaza edge and 26 two-way runs.");
