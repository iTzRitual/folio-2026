import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Texture, Vector3 } from "three";
import { createNitroSurface } from "@/components/Skate/NitroStrip";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { galleryStrips, H, megaLip, nitroStrip, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera } from "@/lib/skate/overview";
import { BOARD_SHAPE, supportPose } from "@/lib/skate/support";

const { mega, gallery, alcove } = KLODZKO;
const { tick, nitro } = SKATE.ride;
const { left, right, back, front, nitroHeight } = nitroStrip;
const center = (left + right) / 2;
const events: SkateEvent[] = [];
const game = new SkateGame(false, event => events.push(event));
const { board, input, park } = game;
const hull = new BoardHull();
const pad = createNitroSurface(new Texture());
assert(pad.material.transparent && pad.material.emissive.getHex() === 0);
assert.deepEqual(park.boosts, [nitroStrip, ...galleryStrips]);
assert.equal(left, X(mega.left));
assert.equal(right, X(mega.right));
assert(back > Z(mega.foot));
const paint = pad.material.map!;
const sketch = createNitroSurface(paint, 1);
assert.equal(sketch.geometry.getAttribute("uv").getX(1), 1);
assert.equal(pad.geometry.getAttribute("uv").getX(1), mega.nitro.arrows);
assert.equal(paint.repeat.x, 1);
sketch.geometry.dispose();
sketch.material.dispose();
assert.equal(pad.geometry.parameters.width, right - left);
assert.equal(pad.geometry.parameters.height, front - back);
assert.equal(pad.position.x, center);
assert(pad.position.y > nitroHeight && pad.position.y < nitroHeight + .0001);
for (const x of [left, left + .001, center, right - .001, right]) {
  for (const z of [back, pad.position.z, front]) {
    assert.equal(park.groundHeight(x, z, nitroHeight + SKATE.ride.clearance), nitroHeight);
  }
}
const lip = H(gallery.height + gallery.rise);
assert(Math.abs(park.groundHeight(center, megaLip) - lip) < 1e-6);
pad.geometry.dispose();
pad.material.dispose();

function start(x: number, z: number, heading: number, speed = 0) {
  input.clear();
  game.reset();
  events.length = 0;
  const y = park.groundHeight(x, z);
  Object.assign(board, { x, z, y, ground: y, heading, yaw: heading, speed,
    vx: Math.cos(heading) * speed, vz: -Math.sin(heading) * speed });
  supportPose(park, board, heading, 0, 0, undefined, board.support);
}

function launch(fps: number, angle: number, stick: boolean) {
  start(center, Z(1), Math.PI / 2 + angle);
  if (stick) input.stick(0, -1);
  else input.set("up", true);
  const lens = new SkateCamera(park);
  const feed = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const rig = createDeskCamera();
  const world = new Matrix4();
  const point = new Vector3();
  const screens = [.46, 1, 21 / 9].map(aspect => new PerspectiveCamera(aspect < 1 ? 75 : 50, aspect, .01, 100));
  let fast = 0, top = 0, takeoff = 0, landed = false;
  for (let frame = 0; frame < 4 * fps; frame++) {
    game.update(1 / fps);
    assert(board.mode === "ride" || board.mode === "air");
    hull.update(board.support, board.steer);
    fast = Math.max(fast, board.speed);
    top = Math.max(top, board.support.y + hull.high);
    if (board.mode === "air") takeoff = Math.max(takeoff, board.vy);
    if (takeoff && board.mode === "ride" && board.z > Z(mega.foot)) landed = true;
    const { chase } = lens.update(board, 1 / fps);
    assert(chase.position.y < alcove.ceiling - SKATE.camera.clip && chase.position.z > alcove.back);
    feed.position.copy(chase.position);
    feed.lookAt(chase.target);
    feed.fov = chase.fov;
    feed.updateProjectionMatrix();
    feed.updateMatrixWorld();
    point.copy(board.support).project(feed);
    assert(Math.max(Math.abs(point.x), Math.abs(point.y)) < .83 && Math.abs(point.z) < 1);
    rig.update(board, 1 / fps);
    for (const screen of screens) for (const reduced of [false, true]) {
      rig.frame(screen, world, 1, 0, reduced);
      screen.updateMatrixWorld();
      point.copy(board.support).project(screen);
      assert(Math.abs(point.x) < .91 && Math.abs(point.y) < .86);
      if (board.support.y > H(mega.rise)) {
        const t = Math.max(0, (alcove.back + alcove.trim.depth - board.support.z) / (screen.position.z - board.support.z));
        assert(board.support.y + t * (screen.position.y - board.support.y) < alcove.ceiling - .01);
      }
    }
  }
  const required = Math.sqrt(2 * SKATE.ride.gravity * (alcove.ceiling - lip - BOARD_SHAPE.halfLength));
  assert(fast > nitro.speed * .98 && takeoff + SKATE.ride.gravity / fps >= required);
  assert(top <= alcove.ceiling && top > alcove.ceiling - .01);
  assert(landed && !board.nitro && board.vz > 0);
  assert.equal(events.filter(e => e.type === "trick" && e.name === "Ceiling Tap" && e.points === nitro.points).length, 1);
  assert(events.some(e => e.type === "land"));
  assert(!events.some(e => e.type === "pop" || e.type === "bail"));
  return [board.x, board.y, board.z, board.speed];
}

const run = launch(120, 0, false);
assert.deepEqual(launch(30, 0, true), run);
assert.deepEqual(launch(60, 0, false), run);
launch(24, -.04, true);
launch(120, .04, false);

for (const [x, angle] of [[left + H(.32), -.28], [center, .21], [center, -.19], [right - H(.46), .32]]) {
  const heading = Math.PI / 2 + angle;
  start(x, front - .001, heading, SKATE.ride.cruise);
  input.set("up", true);
  while (board.z >= back) {
    game.update(tick);
    assert(board.nitro && board.vz < -SKATE.ride.cruise);
    assert(Math.abs(board.heading - heading) < 1e-8);
    assert(Math.abs(Math.atan2(Math.hypot(board.vz, board.vy), board.vx) - heading) < 1e-8);
  }
  assert(board.speed > nitro.speed * .98);
}

for (const fps of [24, 60, 120]) {
  start(center, front - .001, Math.PI / 2, SKATE.ride.cruise);
  for (let frame = 0; frame < 2 * fps; frame++) {
    const turn = frame < fps / 3;
    if (fps === 24) input.stick(turn ? -1 : 0, -1);
    else {
      input.set("up", true);
      input.set("left", turn);
    }
    game.update(1 / fps);
    if (!frame) assert(board.nitro && board.heading > Math.PI / 2);
  }
  assert(events.some(e => e.type === "trick" && e.name === "Gallery Transfer"));
  assert(!events.some(e => e.type === "trick" && e.name === "Ceiling Tap"));
}

for (const [heading, speed, braking] of [[-Math.PI / 2, .4, 0], [0, .35, 0], [Math.PI / 2, 0, 0], [Math.PI / 2, .42, 1]]) {
  start(center, pad.position.z, heading, speed);
  if (braking) input.set("brake", true);
  for (let i = 0; i < 50; i++) {
    game.update(tick);
    assert(!board.nitro && !board.boost);
  }
}
start(center, (back + Z(mega.foot)) / 2, Math.PI / 2, .68);
input.set("up", true);
for (let i = 0; i < 250; i++) {
  game.update(tick);
  assert(board.y < H(gallery.height) && !board.nitro);
}
assert(!events.some(e => e.type === "trick" && e.name === "Ceiling Tap"));

game.reset();
events.length = 0;
input.set("up", true);
input.set("crouch", true);
for (let i = 0; i < 690; i++) game.update(tick);
input.set("crouch", false);
input.set("up", false);
input.set("left", true);
for (let i = 0; i < 111; i++) game.update(tick);
input.set("left", false);
input.set("up", true);
for (let i = 0; i < 600; i++) game.update(tick);
assert(events.some(e => e.type === "trick" && e.name === "Ceiling Tap"));
assert(!events.some(e => e.type === "pop" || e.type === "bail"));
console.log("PASS: directional nitro, ceiling contacts, camera framing and a keyboard run from spawn.");
