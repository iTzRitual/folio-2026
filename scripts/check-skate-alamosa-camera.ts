import "./check-skate-camera-route";
import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { bowlStart } from "@/lib/skate/bowl";
import { bowlField } from "@/lib/skate/bowlField";
import { SkateCamera, type SkateShot } from "@/lib/skate/camera";
import { SkateGame } from "@/lib/skate/game";
import { boundary, bowlBase, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera, createOverview } from "@/lib/skate/overview";
import { createPark } from "@/lib/skate/park";
import { parkFrame, pipeFrame, ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";
import { angleTo, spawnBoard } from "@/lib/skate/ride";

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

function pose(lens: PerspectiveCamera, shot: SkateShot) {
  lens.position.copy(shot.position);
  lens.lookAt(shot.target);
  lens.fov = shot.fov;
  lens.updateProjectionMatrix();
}

function checkLens(view: PerspectiveCamera, approach: boolean, height: typeof field.height) {
  const previous = new Vector3(), orientation = new Quaternion();
  let ready = false;
  return (label: string, direction = 0) => {
    view.updateMatrixWorld();
    const p = sample.copy(anchor).project(view);
    assert(Math.abs(p.x) < .8 && Math.abs(p.y) < .8 && Math.abs(p.z) < 1, label + " framing");
    assert(up.set(0, 1, 0).applyQuaternion(view.quaternion).y > 0, label + " horizon");
    if (direction) {
      assert(pipeFrame.dx(b.x - view.position.x, b.z - view.position.z) * direction > H(1), label + " leading camera");
      for (const end of [-BOARD_SHAPE.halfLength, BOARD_SHAPE.halfLength]) {
        sample.copy(anchor);
        sample.x += parkFrame.dx(end, 0);
        sample.z += parkFrame.dz(end, 0);
        const tip = sample.project(view);
        assert(Math.abs(tip.x) < .94 && Math.abs(tip.y) < .94, label + " deck ends");
      }
    }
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
  return (label: string, direction = 0, heading?: number) => {
    const { chase } = rig.update(b, dt);
    if (heading !== undefined) {
      const { position, target } = chase;
      const dx = Math.cos(heading), dz = -Math.sin(heading);
      const yaw = Math.atan2(position.z - target.z, target.x - position.x);
      assert(Math.cos(yaw - heading) > .98, label + " follows the heading");
      assert((b.x - position.x) * dx + (b.z - position.z) * dz > H(.45), label + " trails the board");
    }
    pose(crt, chase);
    check(label + " CRT", direction);
    desk.update(b, dt);
    for (const { view, verify } of views) {
      desk.frame(view, world, 1, 0, false);
      verify(label + " " + view.aspect);
    }
  };
}

for (const sign of [-1, 1]) {
  for (const offset of [0, radius - H(.1), H(.1) - radius, extent + H(.5), -extent - H(.5)]) {
    const frame = cameras();
    const runout = Math.abs(offset) < radius ? 2 : 1;
    const distance = length / 2 + (offset ? runout : camera.lead);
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

for (const speed of [0, .64]) {
  const spawn = bowlStart("loop")!;
  const run = new SkateGame({ ...park, spawn }, () => {});
  const rig = new SkateCamera(park);
  const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const verify = checkLens(lens, true, park.groundHeight);
  Object.assign(run.board, { speed, vx: speed * Math.cos(spawn.yaw), vz: -speed * Math.sin(spawn.yaw) });
  run.input.set("up", !speed);
  let entered = false, exited = false;
  for (let frame = 0; frame < 150; frame++) {
    run.input.set("left", !speed && frame >= 30);
    const { board } = run;
    entered ||= board.mode === "loop";
    exited ||= entered && board.mode !== "loop";
    const { chase } = rig.update(board, dt);
    pose(lens, chase);
    anchor.copy(board.support);
    verify(`Loop handoff ${speed} at ${frame}`);
    run.update(dt);
  }
  assert(entered && exited);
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
    pose(lens, chase);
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

function compareShots(label: string, a: SkateShot, b: SkateShot, offset: Vector3) {
  assert(sample.copy(b.position).sub(a.position).distanceTo(offset) < 1e-8, label + " eye");
  assert(sample.copy(b.target).sub(a.target).distanceTo(offset) < 1e-8, label + " aim");
  assert(Math.abs(a.fov - b.fov) < 1e-8, label + " FOV");
}

function checkFollow() {
  const { follow, crouch } = SKATE.camera;
  const offset = new Vector3(), eye = new Vector3(), aim = new Vector3();
  for (const fps of [30, 60, 120]) {
    const step = 1 / fps;
    const runs = [11.6, 28.6].map(z => {
      const spawn = { x: X(14), z: Z(z), yaw: 0 };
      return { game: new SkateGame({ ...park, spawn }, () => {}), rig: new SkateCamera(park) };
    });
    const [street, bowl] = runs;
    let turning = false, compressed = false, airborne = false;
    for (let i = 0; i < fps * .84; i++) {
      const time = i * step;
      for (const { game, rig } of runs) {
        const { input, board } = game;
        input.set("up", true);
        input.set("left", time >= .1 && time < .32);
        input.set("right", time >= .34 && time < .7);
        input.set("crouch", time >= .12 && time <= .37);
        if (i === Math.floor(fps * .52)) input.flick("ollie");
        game.update(step);
        rig.update(board, step);
      }
      const label = `Kłodzko / Alamosa ${fps} fps frame ${i}`;
      const { board } = bowl.game, { chase } = bowl.rig;
      offset.subVectors(board, street.game.board);
      compareShots(label, street.rig.chase, chase, offset);
      eye.subVectors(chase.position, board);
      aim.subVectors(chase.target, board);
      assert(-eye.x * aim.x - eye.z * aim.z > crouch.distance * .95 * Math.hypot(aim.x, aim.z), label + " behind");
      turning ||= Math.abs(board.heading) > .25;
      airborne ||= board.mode === "air";
      if (board.crouch === 1) {
        compressed = true;
        assert(Math.abs(eye.y - crouch.height) < 1e-8 && chase.fov === crouch.fov, label + " full crouch");
      }
    }
    assert(turning && compressed && airborne);
  }

  const run = new SkateGame({ ...park, spawn: bowlStart("tunnel")! }, () => {});
  const roof = new SkateCamera(park), reference = new SkateCamera(park);
  run.input.set("up", true);
  const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const verify = checkLens(lens, true, park.groundHeight);
  let pumped = false;
  for (let frame = 0; frame < 260; frame++) {
    run.input.set("crouch", frame < 30 || frame >= 180);
    run.update(dt);
    const { board } = run;
    if (board.mode === "fall") break;
    pumped ||= board.pumpTime > 0;
    const { chase } = roof.update(board, dt);
    anchor.copy(board.support);
    pose(lens, chase);
    verify("Roof exit " + frame);
    if (frame >= 100) continue;
    const x = X(14), z = Z(11.6);
    offset.set(board.x - x, 0, board.z - z);
    const control = { ...board, x, z, support: { ...board.support, x, z } };
    compareShots("Roof pump " + frame, reference.update(control, dt).chase, chase, offset);
  }
  assert(pumped && run.board.mode === "fall");

  for (const sign of [-1, 1]) {
    const rig = new SkateCamera(park);
    const board = spawnBoard(park);
    for (let i = 0; i <= (sign > 0 ? 50 : 33); i++) {
      const x = X(14), z = Z(sign > 0 ? 11.2 + i * .1 : 14.5 - i * .1);
      const y = park.groundHeight(x, z);
      Object.assign(board, { x, y, z, ground: y, heading: -sign * Math.PI / 2, vz: sign * cruise, speed: cruise });
      Object.assign(board.support, { x, y: y + BOARD_SHAPE.clearance, z });
      const { chase } = rig.update(board, dt);
      assert(Math.abs(chase.position.x - x) < 1e-8);
      assert(Math.abs((z - chase.position.z) * sign - follow.distance) < 1e-8);
      assert(Math.abs(chase.position.y - y - follow.height) < 1e-8 && chase.fov === follow.fov);
    }
  }
}

function chaseCheck(height = park.groundHeight) {
  const rig = new SkateCamera(park);
  const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
  const verify = checkLens(lens, true, height);
  return (run: SkateGame, label: string) => {
    pose(lens, rig.update(run.board, dt).chase);
    anchor.copy(run.board.support);
    verify(label);
  };
}

function checkVerticalReturns() {
  const ground = (x: number, z: number) => park.groundHeight(x, z, park.gallery!.bottom);
  for (const [px, pz, yaw] of [[29, 6.65, 0], [29, 11.3, 0], [21.6, 6, -Math.PI / 2], [25, -5.5, 0]]) {
    const x = X(px), z = Z(pz), y = ground(x, z);
    const run = new SkateGame({ ...park, spawn: { x, z, yaw } }, () => {});
    const { board } = run;
    const frame = chaseCheck(ground);
    Object.assign(board, { y, ground: y, speed: cruise, vx: cruise * Math.cos(yaw), vz: -cruise * Math.sin(yaw) });
    board.support.y = y + BOARD_SHAPE.clearance;
    run.input.set("up", true);
    let returned = false;
    for (let i = 0; i < 120; i++) {
      frame(run, `Kłodzko vert ${px} ${pz} at ${i}`);
      returned ||= board.mode === "ride" && Math.cos(board.heading - yaw) < -.99;
      run.update(dt);
    }
    assert(returned, "Quarter reentry");
  }

  const spawn = { x: X(25), z: Z(-5.5), yaw: 0 };
  const above = new SkateGame({ ...park, spawn }, () => {});
  const frame = chaseCheck();
  assert.equal(above.board.y, park.gallery!.top);
  Object.assign(above.board, { speed: cruise, vx: cruise });
  above.input.set("up", true);
  for (let i = 0; i < 120; i++) {
    frame(above, "Gallery above quarter " + i);
    above.update(dt);
  }
  assert(above.board.mode === "ride" && above.board.y < park.gallery!.bottom);
}

const plaza = bowlStart("plaza");
if (plaza) {
  checkFollow();
  checkVerticalReturns();
  const outerBank = worldPoint(x - H(7), 0, z - H(4));
  const spawn = { x: outerBank.x, z: outerBank.z, yaw: parkFrame.yaw };
  const bank = new SkateGame({ ...park, spawn }, () => {});
  const checkBank = chaseCheck();
  Object.assign(bank.board, { speed: cruise, vx: parkFrame.dx(cruise, 0), vz: parkFrame.dz(cruise, 0) });
  bank.input.set("up", true);
  for (let i = 0; i < 180; i++) {
    checkBank(bank, `Outer bank recovery ${i}`);
    bank.update(dt);
  }

  for (const [u, direction, key, start, duration, exit] of [
    [-4.6, 1, "right", 99, 180, true],
    [-4.6, 1, "left", 99, 15, false],
    [4.6, 1, "left", 69, 30, true],
    [4.6, -1, "right", 99, 30, true],
  ] as const) {
    const point = worldPoint(x + H(u), 0, z);
    const yaw = parkFrame.yaw - direction * Math.PI / 2;
    const run = new SkateGame({ ...park, spawn: { x: point.x, z: point.z, yaw } }, () => {});
    const { board, input } = run;
    const frame = chaseCheck();
    Object.assign(board, { speed: cruise, vx: cruise * Math.cos(yaw), vz: -cruise * Math.sin(yaw) });
    input.set("up", true);
    let inverted = false, released = false;
    for (let tick = 0; tick < 300; tick++) {
      input.set(key, tick >= start && tick < start + duration);
      inverted ||= board.mode === "loop" && board.y > centerY + radius * .75;
      released ||= inverted && board.mode === "air";
      if (tick % 2 === 0) frame(run, `Steered loop ${u} ${key} ${start} at ${tick}`);
      run.update(SKATE.ride.tick);
    }
    assert(inverted && released === exit);
  }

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
    const straight = spawn.yaw === -Math.PI / 2 && (spawn.x === X(7.5) || spawn.x === tunnel.x);
    const vert = straight && spawn.x === X(7.5);
    let crossed = false, airborne = false, reversed = false;
    let heading = spawn.yaw;
    run.input.set("up", true);
    for (let i = 0; i < (vert ? 220 : 180); i++) {
      Object.assign(b, run.board);
      anchor.copy(b.support);
      assert(b.mode !== "bail" && b.mode !== "fall");
      crossed ||= spawn.z < z ? b.z >= z : b.z <= z;
      if (vert && !reversed && Math.cos(b.heading - spawn.yaw) < -.99) {
        assert(airborne && b.mode === "ride", "Vert reversal on reentry");
        reversed = true;
      }
      if (reversed) {
        const turn = angleTo(heading, b.heading);
        heading += Math.sign(turn) * Math.min(Math.abs(turn), camera.maxTurn * dt);
      } else heading = b.heading;
      airborne = b.mode === "air";
      frame(`Front crossing ${spawn.x} at ${i}`, 0, straight ? heading : undefined);
      b.crouch = 1;
      crouched(`Crouched crossing ${spawn.x} at ${i}`, 0, straight ? heading : undefined);
      run.update(dt);
    }
    if (vert) assert(reversed && Math.cos(heading - b.heading) > .999, "Turn completed after vert landing");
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
console.log("PASS: Alamosa CRT follow, sightlines, stable desk framing, loops, horizon, continuity and overview.");
