import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE_BOWL } from "@/config/skateBowl";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { H, X, Z } from "./klodzkoPlan";
import type { SkateBoard } from "./ride";
import { BowlCamera } from "./pipeCamera";
import { parkFrame, shellThickness, skylight } from "./pipePlan";

const { bounds, overview, end, depth } = KLODZKO;
const up = new Vector3(0, 1, 0);
const centerX = (bounds.left + bounds.right) / 2;
const sin = Math.sin(overview.angle), cos = Math.cos(overview.angle);
const yaw = Math.sin(overview.yaw), forward = Math.cos(overview.yaw);
const right = new Vector3(forward, 0, yaw);
const above = new Vector3(yaw * sin, cos, -forward * sin);
const back = new Vector3(-yaw * cos, sin, forward * cos);
const center = new Vector3(centerX, 0, overview.center);
const wall = new Vector3(bounds.left, overview.wallTop, bounds.back).sub(center);

const limits = [
  ...[X(SKATE_BOWL.left), X(SKATE_BOWL.apron.side)].flatMap(x =>
    [0, SKATE_BOWL.front].flatMap(z => [
      new Vector3(x, H(SKATE_BOWL.deck), Z(z)),
      new Vector3(x, -SKATE_PARK.desk.thickness, Z(z)),
    ])),
  ...[skylight.left, skylight.right].map(x =>
    new Vector3(parkFrame.x(x, skylight.z), skylight.centerY + skylight.radius + shellThickness(0), parkFrame.z(x, skylight.z))),
  new Vector3(bounds.right, -SKATE_PARK.desk.thickness, Z(depth)),
  new Vector3(bounds.right, H(end.bank.height), Z(depth)),
  new Vector3(bounds.right, H(end.height), Z(end.width)),
  new Vector3(bounds.right, H(end.height), Z(0)),
  new Vector3(X(end.toe + end.vertRun + end.platform), H(end.vertHeight), Z(end.vert[1])),
  new Vector3(bounds.left, 0, bounds.back),
  new Vector3(bounds.right, H(end.height), bounds.back),
  new Vector3(X(KLODZKO.mega.right), KLODZKO.alcove.ceiling, bounds.back),
  new Vector3(0, SKATE_PARK.roof.height, SKATE_PARK.roof.back),
].map(point => {
  point.sub(center);
  return { x: right.dot(point), y: above.dot(point), z: back.dot(point) };
});

export function createOverview() {
  const eye = new Vector3(), target = new Vector3();
  const axes = new Matrix4(), rotation = new Quaternion();
  return (view: PerspectiveCamera, world: Matrix4, time: number, handheldFocus = 0) => {
    const t = MathUtils.smootherstep(time, 0, overview.end) * (1 - MathUtils.smootherstep(handheldFocus, 0, 1));
    if (!t) return;
    const lens = Math.tan(view.getEffectiveFOV() * Math.PI / 360);
    const horizontal = lens * view.aspect * overview.width;
    const vertical = lens * overview.height;
    let left = 0, rightmost = 0, top = 0, bottom = 0;
    for (const { x, y, z } of limits) {
      left = Math.max(left, z * horizontal - x);
      rightmost = Math.max(rightmost, z * horizontal + x);
      top = Math.max(top, z * vertical + y);
      bottom = Math.max(bottom, z * vertical - y);
    }
    const distance = Math.max((left + rightmost) / (2 * horizontal), (top + bottom) / (2 * vertical));
    const ceiling = above.dot(wall) - lens * (distance - back.dot(wall));
    const upperMargin = distance * lens * overview.width;
    const dy = MathUtils.clamp(Math.min(0, ceiling), top - upperMargin, distance * vertical - bottom);
    target.copy(center).addScaledVector(right, (rightmost - left) / 2).addScaledVector(above, dy);
    eye.copy(target).addScaledVector(back, distance).applyMatrix4(world);
    target.applyMatrix4(world);
    rotation.setFromRotationMatrix(axes.lookAt(eye, target, up));
    const lead = MathUtils.clamp(-dy * overview.tiltLead / distance, 0, 1);
    view.position.lerp(eye, t);
    view.quaternion.slerp(rotation, t + lead * t * (1 - t) * (2 - t));
  };
}

const { follow } = KLODZKO;
const { damp, lerp, clamp, smootherstep, smoothstep } = MathUtils;

export function createDeskCamera() {
  const wide = createOverview();
  const bowl = new BowlCamera(true);
  const eye = new Vector3(), target = new Vector3(), rider = new Vector3();
  const axes = new Matrix4(), rotation = new Quaternion();
  const lead = new Vector3(), board = new Vector3(), offset = new Vector3();
  const across = new Vector3(), rise = new Vector3();
  const { MONITOR_POSITION } = CONFIG.workstation;
  const { halfWidth, height, nose } = SKATE_PARK.roof;
  const bezel = [-halfWidth, halfWidth].flatMap(x => [0, height].map(y =>
    new Vector3(MONITOR_POSITION.x + x, y, MONITOR_POSITION.z + nose)));
  let speed = 0, ready = false;

  function update(b: SkateBoard, dt: number, reset = false) {
    if (b.mode === "fall") return;
    bowl.update(b, dt, !ready || reset);
    board.set(b.x, b.y, b.z);
    const height = Math.min(follow.rise, follow.ground * b.ground + follow.air * Math.max(0, b.y - b.ground));
    const pace = Math.hypot(b.vx, b.vz);
    const ahead = pace ? Math.min(follow.lead, follow.reach / pace) : 0;
    if (!ready || reset) {
      rider.set(b.x, height, b.z);
      lead.set(0, 0, 0);
      speed = 0;
      ready = true;
    }
    rider.x = damp(rider.x, b.x, follow.tracking, dt);
    rider.z = damp(rider.z, b.z, follow.tracking, dt);
    rider.y = damp(rider.y, height, follow.lift, dt);
    lead.x = damp(lead.x, b.vx * ahead, follow.anticipation, dt);
    lead.z = damp(lead.z, b.vz * ahead, follow.anticipation, dt);
    speed = damp(speed, smoothstep(pace, 0, SKATE.ride.turbo), follow.framing, dt);
  }

  function frame(view: PerspectiveCamera, world: Matrix4, time: number, handheldFocus: number, reduced: boolean) {
    if (reduced) return wide(view, world, time, handheldFocus);
    const t = smootherstep(time, 0, follow.reveal) * (1 - smootherstep(handheldFocus, 0, 1));
    if (!t || !ready) return;
    const wall = smoothstep(rider.x, follow.wallStart, follow.wallEnd);
    const desk = smoothstep(-rider.z, -follow.deskStart, -follow.deskEnd);
    const narrow = 1 - smoothstep(view.aspect, follow.portrait, 1);
    const yaw = lerp(follow.yaw, lerp(follow.wallYaw, follow.portraitYaw, narrow), wall);
    const angle = lerp(lerp(follow.angle, follow.deskAngle, desk), follow.wallAngle, wall);
    across.set(Math.cos(yaw), 0, Math.sin(yaw));
    eye.set(-across.z * Math.cos(angle), Math.sin(angle), across.x * Math.cos(angle));
    rise.crossVectors(eye, across);

    const lens = Math.tan(view.getEffectiveFOV() * Math.PI / 360);
    const hx = lens * view.aspect * follow.screenX, hy = lens * follow.screenY;
    const bx = lens * view.aspect * follow.safeX, by = lens * follow.safeY;
    let left = -Infinity, right = -Infinity, top = -Infinity, bottom = -Infinity;
    for (const corner of bezel) {
      offset.subVectors(corner, rider);
      const x = offset.dot(across), y = offset.dot(rise), z = offset.dot(eye);
      left = Math.max(left, z * hx - x);
      right = Math.max(right, z * hx + x);
      top = Math.max(top, z * hy + y);
      bottom = Math.max(bottom, z * hy - y);
    }
    offset.subVectors(board, rider);
    const x = offset.dot(across), y = offset.dot(rise), z = offset.dot(eye);
    const span = Math.max(follow.height, follow.width / view.aspect) *
      (1 + follow.widen * speed + follow.intro * (1 - time));
    const distance = Math.max(span / (2 * lens), desk * follow.deskDistance,
      (right + left) / (2 * hx), (top + bottom) / (2 * hy),
      (right - x + z * bx) / (hx + bx), (left + x + z * bx) / (hx + bx),
      (top - y + z * by) / (hy + by), (bottom + y + z * by) / (hy + by));
    const dx = (distance - z) * bx, dy = (distance - z) * by;
    const pan = lead.dot(across) + (right - left) * .5 * follow.biasX;
    offset.set(Math.tan(angle) < lens ? bounds.right : bounds.left, overview.wallTop, bounds.back).sub(rider);
    const ceiling = offset.dot(rise) - lens * (distance - offset.dot(eye));
    const tilt = Math.min(lead.dot(rise) + distance * lens * follow.biasY, ceiling);
    target.copy(rider)
      .addScaledVector(across, clamp(pan, Math.max(right - distance * hx, x - dx), Math.min(distance * hx - left, x + dx)))
      .addScaledVector(rise, clamp(tilt, Math.max(top - distance * hy, y - dy), Math.min(distance * hy - bottom, y + dy)));
    eye.multiplyScalar(distance).add(target);
    bowl.frame(eye, target, view.aspect);
    eye.applyMatrix4(world);
    target.applyMatrix4(world);
    rotation.setFromRotationMatrix(axes.lookAt(eye, target, up));
    view.position.lerp(eye, t);
    view.quaternion.slerp(rotation, t);
  }
  return { update, frame };
}
