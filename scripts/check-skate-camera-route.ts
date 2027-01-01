import assert from "node:assert/strict";
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_PARK } from "@/config/skatePark";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame, type SkateBoard } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { rideKeys } from "@/lib/skate/keyboard";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera } from "@/lib/skate/overview";
import { createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";
import { contact, slopeAt } from "@/lib/skate/surface";

const park = createPark(false);
const { cruise, tick, push } = SKATE.ride;
const { PLANE_ASPECT, MONITOR_POSITION, MONITOR_YAW } = CONFIG.workstation;
const { halfWidth, height, nose } = SKATE_PARK.roof;
const world = new Matrix4();
const point = new Vector3();
const hull = new BoardHull();

function basin(u: number, w: number, yaw: number) {
  const [x, z] = bowlPoint(u, w);
  return { x, z, yaw: yaw + parkFrame.yaw };
}

const deep = basin(17, 0, 0);
const west = basin(-11, -4.2, Math.PI);
const north = basin(12, -10, Math.PI / 2);
const lines = [
  { name: "Kłodzko", spawn: { x: X(29), z: Z(6.65), yaw: 0 } },
  { name: "West", spawn: west },
  { name: "Deep", spawn: deep },
  { name: "North", spawn: north },
  { name: "Near", spawn: basin(6.8, 0, -Math.PI / 2) },
  { name: "Far", spawn: basin(6.8, 0, Math.PI / 2) },
  { name: "Pump", spawn: west, pump: true },
  { name: "Transfer", spawn: deep, hold: true },
  { name: "Kickflip", spawn: north, flip: true, speed: push.maxSpeed },
  { name: "Drop", spawn: bowlStart("entry")!, speed: 0 },
  { name: "Ollie in", spawn: bowlStart("entry")!, speed: 0, ollie: true },
];
type Line = typeof lines[number];

function ride({ spawn, speed = cruise, pump, hold, flip, ollie, name }: Line) {
  const run = new SkateGame({ ...park, spawn }, () => {});
  const { input, board } = run;
  Object.assign(board, { speed, vx: speed * Math.cos(spawn.yaw), vz: -speed * Math.sin(spawn.yaw) });
  input.set("up", true);
  let jumped = false, landed = 0, popped = false, compressed = false;
  const path: SkateBoard[] = [];
  for (let i = 0; i < 360; i++) {
    path.push({ ...board, support: { ...board.support } });
    jumped ||= board.mode === "air";
    compressed ||= board.crouch === 1;
    if (jumped && !landed && board.mode === "ride") landed = i;
    if (landed && i >= landed + 60) break;
    input.set(rideKeys.Space, !!hold || (!!pump && !jumped && board.vy < .025));
    if (ollie && i === 54) input.flick("ollie");
    if (flip && !popped && board.vy > 0 && Math.abs(slopeAt(contact(park, board), board)) >= 1) {
      input.flick("kickflip");
      popped = true;
    }
    run.update(tick);
  }
  assert(landed && (!flip || popped) && (!(hold || pump) || compressed), name);
  return { path, landing: path[landed].support };
}

function boardPixels(board: SkateBoard, view: PerspectiveCamera) {
  hull.update(board.support, board.steer);
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (let i = 0; i < hull.points.length; i += 3) {
    const { x, y } = point.fromArray(hull.points, i).add(board.support).project(view);
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  return SKATE.camera.screenWidth * Math.max(right - left, (top - bottom) / PLANE_ASPECT) / 2;
}

function deskView(aspect: number) {
  const yaw = aspect < 1 ? 0 : MONITOR_YAW * Math.PI / 180;
  const view = new PerspectiveCamera(aspect < 1 ? 75 : 50, aspect, .01, 100);
  const corners = [-halfWidth, halfWidth].flatMap(x => [0, height].map(y =>
    new Vector3(x, y, nose).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(MONITOR_POSITION)));
  return (desk: ReturnType<typeof createDeskCamera>) => {
    desk.frame(view, world, 1, 0, false);
    view.updateMatrixWorld();
    for (const corner of corners) {
      const { x, y, z } = point.copy(corner).project(view);
      assert(Math.abs(x) < .9 && Math.abs(y) < .95 && Math.abs(z) < 1, "CRT bezel " + aspect);
    }
  };
}

function measure(line: Line, { path, landing }: ReturnType<typeof ride>, fps: number) {
  const frames = path.filter((_, i) => i % Math.round(1 / tick / fps) === 0);
  const start = frames.findIndex(b => b.mode === "air");
  const end = frames.findIndex((b, i) => i > start && b.mode === "ride");
  assert(start > 0 && end > start);
  let apex = start;
  for (let i = start; i < end; i++) if (frames[i].y > frames[apex].y) apex = i;
  const rig = new SkateCamera(park), desk = createDeskCamera();
  const views = [16 / 9, 390 / 844].map(deskView);
  const crt = new PerspectiveCamera(55, PLANE_ASPECT, SKATE.camera.clip, 100);
  const previous = new Vector3(), last = new Quaternion(), rotation = new Euler(0, 0, 0, "YZX");
  let previousFov = 0, outside = 0, apexY = 0, size = 0, turn = 0, step = 0, blocked = false;
  const label = line.name + " " + fps;
  for (const [i, board] of frames.entries()) {
    const { position, target, fov } = rig.update(board, 1 / fps).chase;
    crt.position.copy(position);
    crt.lookAt(target);
    crt.fov = fov;
    crt.updateProjectionMatrix();
    crt.updateMatrixWorld();
    desk.update(board, 1 / fps);
    for (const check of views) check(desk);
    const p = board.support;
    if (i) {
      turn = Math.max(turn, last.angleTo(crt.quaternion) * fps);
      step = Math.max(step, previous.distanceTo(position) * fps / H(1));
      assert(Math.abs(fov - previousFov) * fps < 60, label + " zoom");
    }
    previousFov = fov;
    previous.copy(position);
    last.copy(crt.quaternion);
    rotation.set(p.roll, p.yaw, p.pitch);
    for (const tip of [-BOARD_SHAPE.halfLength, BOARD_SHAPE.halfLength]) {
      point.set(tip, 0, 0).applyEuler(rotation).add(p).project(crt);
      assert(Math.abs(point.x) < .85 && Math.abs(point.y) < .85 && Math.abs(point.z) < 1, label + " deck");
    }
    if (line.hold && i === Math.round(fps * .25)) {
      assert(board.crouch === 1 && position.y - board.y < H(.6) && position.distanceTo(p) < H(2), "Space lowers and closes in");
    }
    if (i >= start && i < end && line.name !== "Kłodzko") {
      const aim = Math.atan2(position.z - target.z, target.x - position.x);
      assert(Math.cos(aim - line.spawn.yaw) > .98, label + " takeoff heading");
    }
    if (i < apex || i > end) continue;
    point.copy(landing).project(crt);
    if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) >= 1) outside++;
    if (i === apex) {
      apexY = point.y;
      size = boardPixels(board, crt);
    }
    for (let j = 1; j <= 24; j++) {
      point.lerpVectors(position, landing, j / 24);
      if (point.y < park.groundHeight(point.x, point.z)) blocked = true;
    }
  }
  return { name: line.name, fps, outside, apexY, turn, step, size, blocked };
}

const results = lines.flatMap(line => {
  const run = ride(line);
  return [30, 60, 120].map(fps => measure(line, run, fps));
});
console.table(results.filter(r => r.fps === 60).map(r => ({
  route: r.name, outside: r.outside, apexY: r.apexY.toFixed(3), boardPx: Math.round(r.size),
  maxStep: (r.step / r.fps).toFixed(2), maxDegrees: (r.turn * 180 / Math.PI / r.fps).toFixed(2),
})));
for (const r of results) {
  const label = r.name + " " + r.fps;
  assert.equal(r.outside, 0, label + " landing outside frame");
  assert(!r.blocked, label + " landing behind bank");
  assert(Math.abs(r.apexY) < .8 && r.size > 20, label + " apex framing");
  assert(r.turn < 2 * Math.PI && r.step < 28, label + " camera cut");
}
console.log("PASS: Alamosa and Kłodzko landing visibility, continuous chase and desk framing.");
