import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { bowlStart } from "@/lib/skate/bowl";
import { bowlField } from "@/lib/skate/bowlField";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame } from "@/lib/skate/game";
import { boundary, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera, createOverview } from "@/lib/skate/overview";
import { createPark } from "@/lib/skate/park";
import { ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";
import { spawnBoard } from "@/lib/skate/ride";

const { x, z, centerY, left, right, radius } = skylight;
const { length, camera } = SKATE_PIPE;
const { cruise } = SKATE.ride;
const dt = 1 / 60;
const world = new Matrix4();
const park = createPark(false);
const field = bowlField();
const b = spawnBoard(park);
const anchor = new Vector3(), sample = new Vector3(), up = new Vector3();
const extent = radius + shellThickness(Math.PI / 2);

function clear(point: Vector3) {
  if (point.x < left || point.x > right) return true;
  const dy = point.y - centerY, dz = point.z - z;
  const r = Math.hypot(dy, dz);
  if (r < radius || r > extent) return true;
  return dy >= 0 && r > radius + shellThickness(Math.atan2(dz, dy));
}

function checkLens(view: PerspectiveCamera, approach: boolean) {
  const previous = new Vector3(), orientation = new Quaternion();
  let ready = false;
  return (label: string, direction = 0) => {
    view.updateMatrixWorld();
    const p = sample.copy(anchor).project(view);
    assert(Math.abs(p.x) < .8 && Math.abs(p.y) < .8 && Math.abs(p.z) < 1, label + " framing");
    assert(up.set(0, 1, 0).applyQuaternion(view.quaternion).y > 0, label + " horizon");
    if (direction) assert((b.x - view.position.x) * direction > H(1), label + " leading camera");
    if (direction < 0 && b.z === z && b.x >= x + H(12)) {
      const rim = sample.set(right, centerY + radius + shellThickness(0), z).project(view);
      assert(rim.y > 0 && rim.y < .96, label + " arch");
      for (const edge of [-radius, radius])
        assert(Math.abs(sample.set(right, centerY, z + edge).project(view).x) < .96, label + " mouth");
    }
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      assert(clear(sample.lerpVectors(view.position, anchor, t)), label + " occlusion");
      if (i % 3 === 0) assert(sample.y >= field.sample(sample.x, sample.z).height, label + " bank");
      if (ready && i % 12 === 0)
        assert(clear(sample.lerpVectors(previous, view.position, t)), label + " camera crossed shell");
    }
    if (ready) {
      const step = approach ? Math.max(H(.42), anchor.distanceTo(view.position) * .11) : H(.42);
      assert(previous.distanceTo(view.position) < step, label + " camera step");
      assert(orientation.angleTo(view.quaternion) < .105, label + " angular step");
    }
    previous.copy(view.position);
    orientation.copy(view.quaternion);
    ready = true;
  };
}

function cameras(approach = false) {
  const rig = new SkateCamera(park), desk = createDeskCamera();
  const crt = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const check = checkLens(crt, approach);
  const views = [16 / 9, 390 / 844, 320 / 940].map(aspect => {
    const view = new PerspectiveCamera(aspect > 1 ? 50 : 75, aspect, .01, 100);
    return { view, verify: checkLens(view, approach) };
  });
  return (label: string, direction = 0) => {
    const { chase } = rig.update(b, dt);
    crt.position.copy(chase.position);
    crt.lookAt(chase.target);
    crt.fov = chase.fov;
    crt.updateProjectionMatrix();
    check(label + " CRT", direction);
    desk.update(b, dt);
    for (const { view, verify } of views) {
      desk.frame(view, world, 1, 0, false);
      verify(label + " " + view.aspect, direction);
    }
  };
}

for (const sign of [-1, 1]) {
  for (const offset of [0, extent + H(.5), -extent - H(.5)]) {
    const frame = cameras();
    const distance = length / 2 + (offset ? 1 : camera.lead);
    const start = sign < 0 && !offset ? 17.09 : -sign * distance;
    const count = Math.ceil(H(Math.abs(start) + distance) / (dt * cruise));
    for (let i = 0; i <= count; i++) {
      const u = start + (sign * distance - start) * i / count;
      const y = field.sample(x + H(u), z + offset).height;
      Object.assign(b, { mode: "ride", x: x + H(u), y, z: z + offset, ground: y,
        speed: cruise, vx: sign * cruise, vy: 0, vz: 0, heading: sign > 0 ? 0 : Math.PI });
      anchor.set(b.x, y + BOARD_SHAPE.clearance, b.z);
      frame(`line ${sign} ${offset} ${i}`, sign);
    }
  }
  for (const rib of [ribs[0], ribs[Math.floor(ribs.length / 2)], ribs.at(-1)!]) {
    const frame = cameras();
    for (let i = 0; i <= 120; i++) {
      const angle = sign * i * Math.PI / 60;
      const s = Math.sin(angle), c = Math.cos(angle);
      const y = centerY - radius * c;
      Object.assign(b, { mode: "loop", x: rib.center, y, z: z + radius * s, ground: y, heading: -sign * Math.PI / 2,
        vx: 0, vy: sign * s * cruise, vz: sign * c * cruise, speed: cruise });
      anchor.set(b.x, y + c * BOARD_SHAPE.clearance, b.z - s * BOARD_SHAPE.clearance);
      frame(`loop ${sign} ${rib.center} ${i}`);
    }
  }
}

for (const speed of [0, cruise]) {
  const run = new SkateGame({ ...park, spawn: bowlStart("entry")! }, () => {});
  Object.assign(run.board, { speed, vx: -speed });
  run.input.set("up", true);
  const frame = cameras(true);
  for (let i = 0; i < 180 && run.board.x > x + H(14); i++) {
    Object.assign(b, run.board);
    anchor.copy(b.support);
    frame(`Kłodzko drop ${speed} ${i}`);
    run.update(dt);
  }
  assert(run.board.x <= x + H(14));
}

for (const aspect of [320 / 940, 390 / 844, 16 / 9]) {
  const view = new PerspectiveCamera(aspect > 1 ? 50 : 75, aspect, .01, 100);
  createOverview()(view, world, 1);
  view.updateMatrixWorld();
  for (const [px, pz] of [...boundary, [X(bowl.join), Z(bowl.front)], [X(bowl.left), Z(bowl.front)]]) {
    const p = sample.set(px, H(bowl.deck), pz).project(view);
    assert(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1);
  }
}
console.log("PASS: Alamosa camera sightlines, both directions, loops, horizon, continuity and overview.");
