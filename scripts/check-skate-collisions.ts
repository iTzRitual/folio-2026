import { SKATE_PARK } from "@/config/skatePark";
import { testPark } from "./skate-test-park";
import assert from "node:assert/strict";
import { DeckContacts } from "@/lib/skate/collision";
import { SkateGame } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { profileSegment, type Ramp } from "@/lib/skate/park";
import { ride, spawnBoard } from "@/lib/skate/ride";
import { BOARD_SHAPE, supportPose, type SupportPose } from "@/lib/skate/support";
import { matrix, points } from "./skate-mesh";

const vertices = [...new Map(points.map(v => [v.toArray().map(n => Math.round(n * 700)).join(), v])).values()];

function interference(ramp: Ramp, pose: SupportPose) {
  const { axis, base, profile } = ramp;
  const m = matrix(pose).elements, u = axis === "x" ? 0 : 2, v = 2 - u;
  const start = profile[0][0], end = profile.at(-1)![0];
  const low = u ? ramp.left : ramp.back, high = u ? ramp.right : ramp.front;
  let depth = 0;
  for (const point of vertices) {
    const { x, y, z } = point;
    const cross = m[v] * x + m[v + 4] * y + m[v + 8] * z + m[v + 12];
    if (cross <= low + depth || cross >= high - depth) continue;
    const t = m[u] * x + m[u + 4] * y + m[u + 8] * z + m[u + 12];
    if (t <= start + depth || t >= end - depth) continue;
    const i = profileSegment(profile, t), [a, h] = profile[i], [b, k] = profile[i + 1];
    const above = (k - h) / (b - a), below = (base[i + 1] - base[i]) / (b - a);
    const height = pose.y + m[1] * x + m[5] * y + m[9] * z;
    depth = Math.max(depth, Math.min(cross - low, high - cross, t - start, end - t,
      (h + (t - a) * above - height) / Math.hypot(1, above),
      (height - base[i] - (t - a) * below) / Math.hypot(1, below)));
  }
  return depth;
}

let trials = 0;
for (const portrait of [false, true]) {
  const game = new SkateGame(testPark(portrait), () => {});
  const { park, input, board: b } = game;
  for (const speed of [ride.cruise, ride.turbo]) {
    function start(x: number, z: number, heading: number, move?: SkateFlick) {
      input.clear();
      game.reset();
      const y = park.groundHeight(x, z, .003);
      Object.assign(b, { x, y, ground: y, z, heading, yaw: heading, speed, boost: Number(speed === ride.turbo),
        vx: speed * Math.cos(heading), vz: -speed * Math.sin(heading) });
      input.set("up", true);
      if (move) input.flick(move);
      trials++;
    }
    function advance(ramp: Ramp) {
      const previous = b.y, velocity = b.vy;
      game.update(ride.tick);
      if (b.mode === "bail" || b.mode === "fall") return false;
      assert(b.y - previous <= Math.max(.011, velocity * ride.tick + .004), "Vertical step into " + ramp.kind);
      const depth = interference(ramp, b.support);
      assert(depth < .001, ramp.kind + " intersects the deck by " + depth * 1000 + " mm at " + [b.x, b.y, b.z]);
      return true;
    }
    for (const [index, u, front, gap] of [
      [0, -.659, false, .087], [1, -.601, false, .052], [2, 1.135, false, .085],
      [3, 1.19, false, .068], [4, -.634, false, .05], [5, -.534, true, .05],
      [6, 1.114, true, .092], [7, -.5, true, .089], [8, -.05, true, .06],
      [9, .331, false, .065], [10, .635, false, .08], [11, .69, false, .08],
    ] as const) {
      const ramp = park.ramps[index];
      const axis = ramp.axis === "x";
      const line = axis ? front ? ramp.front : ramp.back : ramp.left;
      const side = front ? 1 : -1;
      for (const move of [undefined, "ollie", "kickflip"] as const) {
        const cross = line + gap * side;
        start(axis ? u : cross, axis ? cross : u, axis ? side * Math.PI / 2 : 0, move);
        for (let i = 0; i < 80; i++) {
          if (!advance(ramp) || (b[axis ? "z" : "x"] - line) * side < -.09) break;
        }
        if (!move && index === 8) {
          assert(b.z > line + .032 * SKATE_PARK.scale && Math.abs(b.vz) < .02 && b.y === 0, "The bank stops the nose before the trucks enter");
          input.set("up", false);
          input.set("down", true);
          const z = b.z;
          for (let i = 0; i < 24; i++) advance(ramp);
          assert(b.z > z + .01, "Reverse away from a side impact");
        }
      }
    }
    const east = park.ramps[6];
    start(.92, -.31, 0);
    for (let i = 0; i < 90; i++) assert(advance(east));
    assert(Math.abs(b.vx) < .02 && b.x > 1 && b.x < 1.09 && !b.y, "Stop at the narrowing underside");
    for (const x of [1.084, 1.09, 1.094]) {
      start(x, -.109, Math.PI / 2);
      for (let i = 0; i < 140 && b.z > -.515; i++) assert(advance(east));
      assert(b.z <= -.515 && b.y === 0, "The board fits under the low bridge");
    }
    start(1.067, -.25, Math.PI / 2, "ollie");
    for (let i = 0; i < 40 && b.mode !== "bail"; i++) advance(east);
    assert(b.y === 0, "A pop under a bridge cannot teleport onto it");
  }
}

{
  const park = testPark(false);
  const contacts = new DeckContacts();
  const b = spawnBoard(park);
  const inset = .036 - BOARD_SHAPE.halfLength;
  Object.assign(b, { x: -.59157 - inset, y: .00197, z: -.42551, ground: .00197 });
  contacts.begin(b);
  Object.assign(b, { x: -.59751 - inset, y: 0, z: -.42314, ground: 0, vx: -.73043, vz: .28355 });
  Object.assign(b.support, { x: -.59774 - inset, y: .00799, z: -.42314, yaw: 3.5596, pitch: -.03107, roll: .00632 });
  assert(!contacts.resolve(park, b));
  assert(b.z < -.425 && Math.abs(b.vz) < 1e-8, "The record sleeve stops the outside wheels");
  assert(interference(park.ramps[4], b.support) < .001, "A stop at the record sleeve keeps the wheels above the quarter");
}

for (const portrait of [false, true]) {
  const park = testPark(portrait);
  const contacts = new DeckContacts();
  const b = spawnBoard(park);
  Object.assign(b, { x: 1.0158, y: .02747, z: -.5099, mode: "air" });
  contacts.begin(b);
  Object.assign(b, { x: 1.01141, y: .02737, z: -.50516, vx: -.52674, vy: -.02167, vz: .56842 });
  Object.assign(b.support, { x: 1.01078, y: .03453, z: -.50378, yaw: 7.42417, pitch: .20931, roll: .01079 });
  assert(!contacts.resolve(park, b));
  assert(b.z === -.50516 && b.y < .02737, "A truck grazing the underside of a rail can keep moving forward");
  const spine = (x: number) => .656 + (x - .656) * SKATE_PARK.scale;
  Object.assign(b, { x: spine(.69097), y: .05922, z: .16315, ground: .05922 });
  contacts.begin(b);
  Object.assign(b, { x: spine(.68421), y: .06029, z: .1662, ground: .0531, vx: -.81216, vy: .117, vz: .3656 });
  Object.assign(b.support, { x: spine(.68032), y: .06632, z: .1676, yaw: 3.48672, pitch: -.60061, roll: 4.36014 });
  assert(!contacts.resolve(park, b));
  assert(Math.abs(b.support.x - b.x) < .008, "The two faces of a spine cannot shift a flipping deck to opposite sides");
  for (const ramp of park.ramps.slice(10)) assert(interference(ramp, b.support) < .001);
}

{
  const park = testPark(false);
  const contacts = new DeckContacts();
  const b = spawnBoard(park);
  Object.assign(b, { x: -.15247, z: -.11517, heading: -7.61691, yaw: -7.61691 });
  contacts.begin(b);
  Object.assign(b, { x: -.15118, z: -.1098, vx: .15569, vz: .64438 });
  supportPose(park, b, b.yaw, 0, 0, undefined, b.support);
  assert(!contacts.resolve(park, b));
  assert(b.z === -.1098 && !b.vx && b.vz > .64, "Contact along the underside must not eject the tail out of the side");
  assert(interference(park.ramps[7], b.support) < .001);
}

{
  const park = testPark(true);
  const contacts = new DeckContacts();
  const b = spawnBoard(park);
  Object.assign(b, { mode: "air", x: .16292, y: .0208, z: -.01199, vx: -.00717, vy: -.48967, vz: .08194 });
  contacts.begin(b);
  Object.assign(b, { x: .16125, y: .01681, z: -.01145, yaw: 6.20363, roll: 3.95405 });
  Object.assign(b.support, { x: b.x, y: b.y + BOARD_SHAPE.clearance, z: b.z, yaw: b.yaw, pitch: .0002, roll: b.roll });
  assert(contacts.resolve(park, b), "An inverted deck striking the keyboard edge bails on contact");
  assert(b.ground > .02 && Math.abs(b.z + .01145) < .001);
}

{
  const park = testPark(false);
  const contacts = new DeckContacts();
  const b = spawnBoard(park);
  Object.assign(b, { x: -.38903, y: .21881, z: -.49201, mode: "air" });
  Object.assign(b.support, { x: -.39259, y: .22772, z: -.49113, yaw: 1.05372, pitch: .13822, roll: -.36064 });
  contacts.begin(b);
  Object.assign(b, { x: -.38836, y: .21926, z: -.49243, vx: .08096, vy: .04288, vz: -.05127 });
  Object.assign(b.support, { x: -.38872, y: .22653, z: -.49176, yaw: 1.08303, pitch: .10498, roll: -.28322 });
  assert(!contacts.resolve(park, b));
  assert(Math.hypot(b.x + .38903, b.z + .49201) < .006, "A speaker grazing the tail must not throw the deck off the bridge");
  assert(interference(park.ramps[5], b.support) < .001);
}

console.log("PASS: " + trials + " ramp impacts, jumps and low clearances plus overlapping contacts checked against the board model.");
