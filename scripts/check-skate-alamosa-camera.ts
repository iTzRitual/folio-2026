import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { bowlStart } from "@/lib/skate/bowl";
import { bowlField } from "@/lib/skate/bowlField";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame } from "@/lib/skate/game";
import { boundary, bowlBase, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera, createOverview } from "@/lib/skate/overview";
import { createPark } from "@/lib/skate/park";
import { parkFrame, pipeFrame, ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";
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

function worldPoint(u: number, height: number, w: number) {
  return new Vector3(parkFrame.x(u, w), height, parkFrame.z(u, w));
}

function clear(point: Vector3) {
  const x = pipeFrame.x(point.x, point.z);
  if (x < left || x > right) return true;
  const dy = point.y - centerY, dz = pipeFrame.z(point.x, point.z) - z;
  const r = Math.hypot(dy, dz);
  if (r < radius || r > extent) return true;
  return dy >= 0 && r > radius + shellThickness(Math.atan2(dz, dy));
}

function checkLens(view: PerspectiveCamera, approach: boolean, height: typeof field.height) {
  const previous = new Vector3(), orientation = new Quaternion();
  let ready = false;
  return (label: string, direction = 0) => {
    view.updateMatrixWorld();
    const p = sample.copy(anchor).project(view);
    assert(Math.abs(p.x) < .8 && Math.abs(p.y) < .8 && Math.abs(p.z) < 1, label + " framing");
    assert(up.set(0, 1, 0).applyQuaternion(view.quaternion).y > 0, label + " horizon");
    if (direction) assert(pipeFrame.dx(b.x - view.position.x, b.z - view.position.z) * direction > H(1), label + " leading camera");
    if (direction < 0 && Math.abs(pipeFrame.z(b.x, b.z) - z) < 1e-8 && pipeFrame.x(b.x, b.z) >= x + H(12)) {
      const rim = worldPoint(right, centerY + radius + shellThickness(0), z).project(view);
      assert(rim.y > 0 && rim.y < .96, label + " arch");
      for (const edge of [-radius, radius])
        assert(Math.abs(worldPoint(right, centerY, z + edge).project(view).x) < .96, label + " mouth");
    }
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      assert(clear(sample.lerpVectors(view.position, anchor, t)), label + " occlusion");
      if (i % 3 === 0) assert(sample.y >= height(sample.x, sample.z), label + " bank");
      if (ready && i % 12 === 0)
        assert(clear(sample.lerpVectors(previous, view.position, t)), label + " camera crossed shell");
    }
    if (ready) {
      const step = approach ? Math.max(H(.42), anchor.distanceTo(view.position) * .11) : H(.42);
      assert(previous.distanceTo(view.position) < step, label + " camera step");
      assert(orientation.angleTo(view.quaternion) < Math.PI / 30, label + " angular step");
    }
    previous.copy(view.position);
    orientation.copy(view.quaternion);
    ready = true;
  };
}

function monitorView(view: PerspectiveCamera) {
  const { MONITOR_POSITION, MONITOR_YAW } = CONFIG.workstation;
  const yaw = view.aspect < 1 ? 0 : MONITOR_YAW * Math.PI / 180;
  const corners = [-.176, .176].flatMap(x => [.149, .413].map(y =>
    new Vector3(MONITOR_POSITION.x + x * Math.cos(yaw), y, MONITOR_POSITION.z - x * Math.sin(yaw))));
  const previous = new Vector3(), last = new Quaternion();
  let ready = false;
  return (label: string) => {
    view.updateMatrixWorld();
    const p = sample.copy(anchor).project(view);
    assert(Math.abs(p.x) < .72 && Math.abs(p.y) < .63 && Math.abs(p.z) < 1, label + " board framing");
    for (const corner of corners) {
      const crt = sample.copy(corner).project(view);
      assert(Math.abs(crt.x) < .87 && Math.abs(crt.y) < .92 && Math.abs(crt.z) < 1, label + " monitor framing");
    }
    assert(view.getWorldDirection(sample).z < -.62, label + " facing the desk");
    if (ready) {
      assert(previous.distanceTo(view.position) < anchor.distanceTo(view.position) * .08, label + " camera step");
      assert(last.angleTo(view.quaternion) < .03, label + " steady desk direction");
    }
    previous.copy(view.position);
    last.copy(view.quaternion);
    ready = true;
  };
}

function cameras(approach = false, height = field.height) {
  const rig = new SkateCamera(park), desk = createDeskCamera();
  const crt = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const check = checkLens(crt, approach, height);
  const views = [16 / 9, 390 / 844, 320 / 940].map(aspect => {
    const view = new PerspectiveCamera(aspect > 1 ? 50 : 75, aspect, .01, 100);
    return { view, verify: monitorView(view) };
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
      verify(label + " " + view.aspect);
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
      const pos = worldPoint(x + H(u), 0, z + offset);
      const y = field.sample(pos.x, pos.z).height;
      Object.assign(b, { mode: "ride", x: pos.x, y, z: pos.z, ground: y, speed: cruise,
        vx: parkFrame.dx(sign * cruise, 0), vy: 0, vz: parkFrame.dz(sign * cruise, 0),
        heading: parkFrame.yaw + (sign > 0 ? 0 : Math.PI) });
      anchor.set(b.x, y + BOARD_SHAPE.clearance, b.z);
      Object.assign(b.support, anchor);
      frame(`line ${sign} ${offset} ${i}`, sign);
    }
  }
  for (const rib of [ribs[0], ribs[Math.floor(ribs.length / 2)], ribs.at(-1)!]) {
    const frame = cameras();
    for (let i = 0; i <= 120; i++) {
      const angle = sign * i * Math.PI / 60;
      const s = Math.sin(angle), c = Math.cos(angle);
      const y = centerY - radius * c;
      const pos = worldPoint(rib.center, y, z + radius * s);
      const v = sign * c * cruise;
      Object.assign(b, { mode: "loop", x: pos.x, y, z: pos.z, ground: y, heading: parkFrame.yaw - sign * Math.PI / 2,
        vx: parkFrame.dx(0, v), vy: sign * s * cruise, vz: parkFrame.dz(0, v), speed: cruise });
      anchor.copy(worldPoint(rib.center, y + c * BOARD_SHAPE.clearance, z + s * (radius - BOARD_SHAPE.clearance)));
      Object.assign(b.support, anchor);
      frame(`loop ${sign} ${rib.center} ${i}`);
    }
  }
}

for (const line of ["flow", "loop", "west", "plaza"]) {
  const spawn = bowlStart(line);
  if (!spawn) continue;
  const run = new SkateGame({ ...park, spawn }, () => {});
  const rig = new SkateCamera(park);
  const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const verify = checkLens(lens, true, park.groundHeight);
  const standing = new SkateCamera(park);
  for (let frame = 0; frame < 60; frame++) {
    run.input.set("crouch", frame < 30);
    run.update(dt);
    const { chase } = rig.update(run.board, dt);
    const resting = standing.update({ ...run.board, crouch: 0 }, dt).chase.position;
    lens.position.copy(chase.position);
    lens.lookAt(chase.target);
    lens.fov = chase.fov;
    lens.updateProjectionMatrix();
    anchor.copy(run.board.support);
    verify(line + " crouch " + frame);
    if (frame === 28) {
      assert.equal(run.board.crouch, 1);
      assert(chase.position.y < resting.y - H(.5), line + " crouch lowers the chase camera");
      assert(chase.position.distanceTo(anchor) < resting.distanceTo(anchor) * .85, line + " crouch closes in");
    }
    if (frame === 59) {
      assert.equal(run.board.crouch, 0);
      assert(resting.distanceTo(chase.position) < H(.055), line + " neutral stance");
    }
  }
}

for (const speed of [0, cruise]) {
  const run = new SkateGame({ ...park, spawn: bowlStart("entry")! }, () => {});
  Object.assign(run.board, { speed, vx: parkFrame.dx(-speed, 0), vz: parkFrame.dz(-speed, 0) });
  run.input.set("up", true);
  const frame = cameras(true);
  for (let i = 0; i < 180 && pipeFrame.x(run.board.x, run.board.z) > x + H(14); i++) {
    Object.assign(b, run.board);
    anchor.copy(b.support);
    frame(`Kłodzko drop ${speed} ${i}`);
    run.update(dt);
  }
  assert(pipeFrame.x(run.board.x, run.board.z) <= x + H(14));
}

const plaza = bowlStart("plaza");
if (plaza) {
  const tunnel = bowlStart("tunnel")!;
  for (const spawn of [
    plaza,
    tunnel,
    { ...tunnel, x: X(18.5) },
    { x: X(19.5), z: 2 * z - tunnel.z, yaw: Math.PI / 2 },
    ...[[8.6, 93], [17.5, 82], [17.8, 80], [18.2, 90], [19, 96]].map(([x, degrees]) =>
      ({ x: X(x), z: tunnel.z, yaw: -degrees * Math.PI / 180 })),
    ...[[15.4, 90], [16.4, 90], [2, 90], [7.5, 90], [3, 78], [4.5, 63], [6.7, 84], [19.5, 96], [23.8, 117]].map(([x, degrees]) =>
      ({ x: X(x), z: Z(12), yaw: -degrees * Math.PI / 180 })),
  ]) {
    const run = new SkateGame({ ...park, spawn }, () => {});
    const frame = cameras(true, park.groundHeight);
    const crouched = cameras(true, park.groundHeight);
    let crossed = false;
    run.input.set("up", true);
    for (let i = 0; i < 180; i++) {
      Object.assign(b, run.board);
      anchor.copy(b.support);
      assert(b.mode !== "bail" && b.mode !== "fall");
      crossed ||= spawn.z < z ? b.z >= z : b.z <= z;
      frame(`Front crossing ${spawn.x} at ${i}`);
      b.crouch = 1;
      crouched(`Crouched crossing ${spawn.x} at ${i}`);
      run.update(dt);
    }
    assert(crossed, `Front crossing ${spawn.x} never reached the pipe centerline`);
  }
}

for (const aspect of [320 / 940, 390 / 844, 16 / 9]) {
  const view = new PerspectiveCamera(aspect > 1 ? 50 : 75, aspect, .01, 100);
  createOverview()(view, world, 1);
  view.updateMatrixWorld();
  for (const [px, pz] of [...boundary, ...bowlBase]) {
    const p = sample.set(px, H(bowl.deck), pz).project(view);
    assert(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1);
  }
}
console.log("PASS: Alamosa CRT sightlines, stable desk framing, loops, horizon, continuity and overview.");
