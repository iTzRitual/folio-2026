import "./check-skate-alamosa";
import "./check-skate-alamosa-entry";
import "./check-skate-alamosa-loop";
import "./check-skate-alamosa-camera";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { ALAMOSA_DECK, FRONT_BOWL, SKATE_PIPE } from "@/config/skatePipe";
import { apronHeight, bedHeight, outlines } from "@/lib/skate/alamosa";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { apronFront, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { bowlPoint } from "@/lib/skate/pipePlan";

assert(FRONT_BOWL);
assert.equal(SKATE_PIPE.x, 13.29);
assert.equal(SKATE_PIPE.z, 20.49);
assert(Math.abs(SKATE_PIPE.clockwise * 180 / Math.PI - 178.87) < 1e-8);

const park = createPark(false);
const hull = new BoardHull();
const { tick, cruise } = SKATE.ride;
const { depth, hip, plaza } = KLODZKO;
assert.equal(ALAMOSA_DECK, plaza.height);
for (const x of [plaza.start, 14, 18, 19.8, plaza.end]) {
  for (const z of [depth - .1, depth, depth + 1, 16.3]) {
    assert(Math.abs(park.groundHeight(X(x), Z(z)) - H(plaza.height)) < 1e-7);
  }
}

for (const [u, w] of [[18.584, 8.225], [13.689, 4.67], [12.594, 3.351]]) {
  assert.equal(apronHeight(u, w), hip.height);
}
assert.equal(apronHeight(6.336, 2.695), plaza.height);
for (const path of outlines) for (const [i, section] of path.entries()) {
  const [u, w, a, b] = section;
  const [toeX, toeZ] = bowlPoint(a, b);
  assert(Math.abs(park.groundHeight(toeX, toeZ) - H(bedHeight(a, b))) < H(.001));
  if (!i) continue;
  const [prevU, prevW] = path[i - 1];
  const rise = apronHeight(u, w) - apronHeight(prevU, prevW);
  assert(Math.abs(rise) < .26 * Math.hypot(u - prevU, w - prevW), `Coping step at ${u}, ${w}`);
}

for (let i = 0; i <= 620; i++) {
  const x = .5 + i * .05;
  const join = apronFront(X(x));
  const below = park.groundHeight(X(x), join - H(.0001));
  const above = park.groundHeight(X(x), join + H(.0001));
  assert(Math.abs(above - below) < H(.0015), `Bank crest at ${x}`);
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

const spawn = bowlStart("plaza")!;
const run = new SkateGame({ ...park, spawn }, () => {});
run.input.set("up", true);
assert.equal(run.board.y, H(plaza.height));
let entered = false;
for (let i = 0; i < 360; i++) {
  const b = run.board;
  const { x, z } = b;
  run.update(tick);
  assert(Math.hypot(b.x - x, b.z - z) < 2 * cruise * tick);
  if (b.z < Z(17.8)) assert.equal(b.mode, "ride");
  if (b.mode === "ride" && b.y < H(-1.5)) entered = true;
}
assert(entered);

console.log("PASS: Front plaza, shoulder, unchanged basin, 26 two-way runs and diagonal drop-in.");
