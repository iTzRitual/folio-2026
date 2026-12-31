import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { galleryReveal } from "@/components/Skate/GalleryPark";
import { occludes } from "@/components/Skate/Sightline";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { gallery, galleryStrips, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { contains, insideSolid } from "@/lib/skate/park";
import { supportPose } from "@/lib/skate/support";

const { tick, cruise } = SKATE.ride;
const { lanes, width } = KLODZKO.transfers;
const { left, right, bottom, top, front, back } = gallery;
const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
const point = new Vector3();
const events: SkateEvent[] = [];
const game = new SkateGame(false, event => events.push(event));
const { park, board, input } = game;
const scored = (name: string) => events.filter(e => e.type === "trick" && e.name === name).length;

assert.equal(left, X(13.5));
assert.equal(front, Z(lanes[1].z + width / 2));
assert.equal(park.ramps.filter(r => r.base[0] === top).length, 2);
assert.equal(galleryStrips[1].front, front);
assert.equal(back, KLODZKO.alcove.back);
assert.equal(top, H(13.25));
assert.equal(right, X(KLODZKO.mega.left));
assert(!park.ramps.some(r => !r.bowl && r.back < Z(0) - 1e-8 && r.left < left - 1e-8));
for (const ramp of park.ramps) {
  if (!ramp.bowl || ramp.back >= Z(0)) continue;
  for (const [z] of ramp.profile) if (z < Z(0)) assert(ramp.bend!.rows(z).every(([x]) => x < park.cabinet.right));
}
assert.equal(galleryReveal(board), 0);
assert.equal(galleryReveal({ x: gallery.x, y: bottom - .001, z: gallery.z }), 0);
assert.equal(galleryReveal({ x: gallery.x, y: top, z: gallery.z }), 1);
const { sill, vinyl } = park;
assert(park.supported(sill.x, sill.back + .12, sill.top));
assert(!park.supported(sill.x, sill.back + .12, 0));
for (let i = 0; i < 32; i++) {
  const theta = i * Math.PI / 16;
  for (const offset of [-.001, .001]) {
    const r = vinyl.halfX + offset;
    const x = vinyl.x + Math.cos(theta) * r, z = vinyl.z + Math.sin(theta) * r;
    assert.equal(insideSolid(vinyl, x, z), offset < 0);
    assert.equal(park.groundHeight(x, z, vinyl.top) === vinyl.top, offset < 0);
  }
}

function start(x: number, z: number, heading: number, ceiling: number) {
  input.clear();
  game.reset();
  events.length = 0;
  const y = park.groundHeight(x, z, ceiling);
  Object.assign(board, { x, z, y, ground: y, heading, yaw: heading, speed: cruise,
    vx: Math.cos(heading) * cruise, vz: -Math.sin(heading) * cruise });
  supportPose(park, board, heading, 0, 0, undefined, board.support);
  input.set("up", true);
}

for (const strip of galleryStrips) {
  const x = (strip.left + strip.right) / 2, z = (strip.back + strip.front) / 2;
  assert.equal(park.groundHeight(x, z), top);
  for (const [heading, ceiling] of [[Math.PI, bottom], [0, top]]) {
    start(x, z, heading, ceiling);
    for (let i = 0; i < 12; i++) {
      game.update(tick);
      assert(!board.nitro);
    }
  }
}

function stopped(target: typeof lanes[number]["target"]) {
  const prop = park[target], offset = KLODZKO.transfers[target];
  assert.equal(board.mode, "ride");
  assert.equal(board.speed, 0);
  assert.equal(board.ground, prop.top);
  assert.equal(board.y, prop.top);
  assert(Math.hypot(board.x - prop.x - offset.x, board.z - prop.z - offset.z) < 1e-6);
  assert(insideSolid(prop, board.x, board.z));
  assert(!board.braking && !board.nitro);
  const eye = new Vector3(board.x, board.y + 1, board.z + 1);
  assert(!park.walls.some(w => occludes(w, board, eye)), "The landing surface cannot hide the direction arrow");
}

for (const strip of galleryStrips) {
  for (const [x, z, angle] of [[strip.right - .001, strip.front - .001, -.95], [strip.left + .001, strip.back + .001, .95]]) {
    start(x, z, Math.PI + angle, top);
    for (let i = 0; i < 245; i++) {
      if (i === 50) input.flick("kickflip");
      game.update(tick);
    }
    stopped(strip.target);
    assert(events.some(e => e.type === "trick" && e.name.includes("Kickflip")));
    assert(!events.some(e => e.type === "bail"));
  }
}

function run(index: number, stick: boolean) {
  const { target } = lanes[index];
  const landing = park[target];
  const camera = new SkateCamera(park);
  input.clear();
  game.reset();
  events.length = 0;
  const delay = index ? 32 : 0, duration = index ? 51 : 61;
  let arrived = -1, boosted = false, airborne = false, landed = false;
  for (let i = 0; i < 1500; i++) {
    const turn = i >= 690 && i < 822;
    input.set("crouch", i < 690);
    const steer = arrived >= 0 && i > arrived + delay && i <= arrived + delay + duration;
    if (stick) input.stick(turn ? -1 : Number(steer), turn || steer ? 0 : -1);
    else {
      input.set("left", turn);
      input.set("right", steer);
      input.set("up", !turn);
    }
    game.update(tick);
    assert(board.mode !== "fall" && board.mode !== "bail");
    if (arrived < 0 && board.mode === "ride" && contains(gallery, board.x, board.z) && board.y >= top) arrived = i;
    if (arrived < 0) continue;
    const { chase } = camera.update(board, tick);
    lens.position.copy(chase.position);
    lens.lookAt(chase.target);
    lens.fov = chase.fov;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    point.copy(board.support).project(lens);
    assert(Math.abs(point.x) < .88 && Math.abs(point.y) < .88 && Math.abs(point.z) < 1);
    if (board.nitro && contains(galleryStrips[index], board.x, board.z)) boosted = true;
    if (board.mode === "air" && !airborne) {
      assert(board.vy > 0 && board.vx < -cruise && board.y > top);
      airborne = true;
    }
    if (!airborne || board.mode === "air") continue;
    assert.equal(board.ground, landing.top);
    assert(insideSolid(landing, board.x, board.z));
    landed = true;
    break;
  }
  assert(boosted && airborne && landed, JSON.stringify({ target, stick, arrived, boosted, airborne, landed, events }));
  let speed = board.speed;
  for (let i = 0; i < 120; i++) {
    game.update(tick);
    assert(board.speed <= speed);
    speed = board.speed;
  }
  stopped(target);
  input.set("up", false);
  input.stick(0, 0);
  for (let i = 0; i < 30; i++) game.update(tick);
  stopped(target);
  if (stick) input.stick(0, -1);
  else input.set("up", true);
  for (let i = 0; i < 10; i++) game.update(tick);
  assert(board.speed > 0);
  assert.equal(scored("Gallery Transfer"), 1);
  assert.equal(scored("Needle Drop"), Number(target === "vinyl"));
  assert.equal(scored("Window Seat"), Number(target === "sill"));
  assert(!events.some(e => e.type === "pop" || e.type === "bail"));
}

for (const portrait of [false, true]) {
  park.setDesk(portrait, 0);
  for (const index of lanes.keys()) for (const stick of [false, true]) run(index, stick);
}
console.log("PASS: two hidden kickers, guided keyboard and stick transfers, precise braking on the sill and vinyl.");
