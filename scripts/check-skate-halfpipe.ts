import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SkateCamera } from "@/lib/skate/camera";
import { contains, rampHeight } from "@/lib/skate/course";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { H, mini, pipe, X, Z } from "@/lib/skate/klodzkoPlan";
import { supportPose } from "@/lib/skate/support";

const { halfpipe, mega, end } = KLODZKO;
const { tick, cruise } = SKATE.ride;
const events: SkateEvent[] = [];
const game = new SkateGame(false, event => events.push(event));
const { park, board, input } = game;
const mid = (pipe.leftToe + pipe.rightToe) / 2;
const low = H(halfpipe.floor);
const high = H(halfpipe.height);
const walls = park.ramps.filter(r => r.halfpipe && r.kind === "quarter");
const shoulder = park.ramps.find(r => r.halfpipe && r.transition)!;
const short = park.ramps.find(r => r.back === Z(mega.foot) && r.axis === "x" && r.kind === "quarter")!;
assert.equal(walls.length, 2);
assert(walls[0].left > park.solids.find(s => s.name === "RightSpeaker")!.right);
for (const solid of park.solids) {
  if (solid.bottom >= high) continue;
  assert(solid.right < X(pipe.west) || solid.left > X(mega.left) || solid.back >= Z(halfpipe.front) || solid.front <= Z(pipe.rear));
}
for (const wall of walls) {
  const values = wall.profile.map(p => p[1]);
  assert(Math.abs(Math.max(...values) - high) < 1e-8);
  assert(Math.abs(Math.min(...values) - low) < 1e-8);
}
for (const [front, side] of [[halfpipe.front, walls[1]], [mega.foot, short]] as const) {
  for (let i = 0; i < 80; i++) {
    const z = Z(front), x = side.left + (side.right - side.left) * i / 80;
    assert(Math.abs(rampHeight(shoulder, x, z) - rampHeight(side, x, z)) < 1e-7);
  }
}
for (let i = 1; i < 64; i++) {
  const z = Z(halfpipe.front + (mega.foot - halfpipe.front) * i / 64);
  const x = X(mini.toe + end.run / 2);
  assert.deepEqual(park.ramps.filter(r => !r.base[0] && contains(r, x, z)), [shoulder]);
}

function enter(x: number, z: number, heading: number) {
  game.reset();
  input.clear();
  events.length = 0;
  const ground = park.groundHeight(X(x), Z(z), H(.1));
  Object.assign(board, { x: X(x), z: Z(z), y: ground, ground, speed: cruise, heading, yaw: heading,
    vx: Math.cos(heading) * cruise, vz: -Math.sin(heading) * cruise });
  supportPose(park, board, heading, 0, 0, undefined, board.support);
}

for (const side of [-1, 1]) {
  const heading = side > 0 ? 0 : Math.PI;
  enter(mid, -11.25, heading + side * .13);
  input.set("up", true);
  for (let frame = 0; frame < 55; frame++) game.update(tick);
  assert.equal(board.heading, heading + side * .13);
  assert(walls.some(wall => contains(wall, board.x, board.z)));

  enter(mid, -11.25, heading);
  const key = side > 0 ? "right" : "left";
  input.set("up", true);
  let settled = 0;
  for (let frame = 0; frame < 68; frame++) {
    input.set(key, frame < 13);
    game.update(tick);
    assert.equal(board.mode, "ride");
    assert(!board.wallRide);
    const turn = (heading - board.heading) * side;
    if (frame === 12) assert(turn > .1);
    if (frame === 46) settled = turn;
    if (frame > 46) assert(Math.abs(turn - settled) < .002);
  }
  assert(settled > .18 && settled < .23);
}

function session(mode: "roll" | "hold" | "pump" | "flick", direction: number, pad = false) {
  const camera = new SkateCamera(park);
  const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const point = new Vector3();
  enter(mid, -11.25, (direction > 0 ? 0 : Math.PI) + .13);
  if (pad) input.stick(0, -1);
  else input.set("up", true);
  let jumps = 0, air = 0, side = direction, height = 0;
  for (let i = 0; i < (mode === "hold" || mode === "roll" ? 600 : 1440); i++) {
    const rising = board.vx > 0 ? board.x > X(pipe.rightToe) : board.x < X(pipe.leftToe);
    input.set("crouch", mode === "hold" || (mode !== "roll" && (!rising || board.vy < 0)));
    if (mode === "flick" && air === 21) input.flick("kickflip");
    game.update(tick);
    assert(board.mode === "ride" || board.mode === "air");
    assert(board.z < Z(halfpipe.front) && board.z > Z(pipe.rear));
    if (board.mode === "air") {
      if (!air) {
        assert(Math.abs(board.y - high) < 1e-6 && board.vy > 0);
        const edge = board.x > X(mid) ? 1 : -1;
        if (jumps) assert.notEqual(edge, side);
        side = edge;
        jumps++;
      }
      air++;
    } else air = 0;
    height = Math.max(height, board.y);
    const { chase } = camera.update(board, tick);
    lens.position.copy(chase.position);
    lens.lookAt(chase.target);
    lens.fov = chase.fov;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    point.copy(board.support).project(lens);
    assert(Math.max(Math.abs(point.x), Math.abs(point.y)) < .88 && Math.abs(point.z) < 1);
  }
  if (mode === "flick") {
    assert(events.filter(e => e.type === "trick" && e.name === "Late Kickflip").length >= 4);
  } else assert(!events.some(e => e.type === "pop"));
  return { jumps, height };
}
const coast = session("roll", 1);
assert(coast.height < high && !coast.jumps);
assert.deepEqual(session("hold", 1), coast);
const run = session("pump", 1);
assert(run.height > high + H(1.5) && run.jumps >= 6);
assert.deepEqual(session("pump", 1, true), run);
assert(session("flick", -1).jumps >= 6);

enter(mid, -8.4, Math.PI / 2);
input.set("up", true);
let launches = 0;
for (let i = 0; i < 1200; i++) {
  input.set("right", i < 72);
  input.set("crouch", i % 68 < 44);
  const air = board.mode === "air";
  game.update(tick);
  if (!air && board.mode === "air") launches++;
  assert(board.mode === "air" || board.mode === "ride");
}
assert(launches >= 3);
console.log("PASS: seamless halfpipe, steering release, rolling returns, pump cadence, repeated vert airs and late flips.");
