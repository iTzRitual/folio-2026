import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { Park } from "./park";
import { axle, ride, type SkateBoard } from "./ride";
import { BOARD_SHAPE, surfacePose, type SupportPose } from "./support";

const up = new Vector3(0, 1, 0), normal = new Vector3();
const euler = new Euler(0, 0, 0, "YZX");
const level = new Quaternion(), tilt = new Quaternion(), target = new Quaternion(), turn = new Quaternion();

export function landingTime(b: SkateBoard, height: number) {
  const fall = Math.max(0, b.y - height);
  return (b.vy + Math.sqrt(b.vy ** 2 + 2 * ride.gravity * fall)) / ride.gravity;
}

function frame({ roll, yaw, pitch }: SupportPose, heading: number, out: Quaternion) {
  return out.setFromEuler(euler.set(roll, yaw, pitch)).multiply(turn.setFromAxisAngle(up, -heading));
}

export function takeoffPose(b: SkateBoard, heading: number) {
  return frame(b.support, heading, new Quaternion());
}

export function flightPose(park: Park, b: SkateBoard, start: Quaternion, rise: number, time: number,
  spin: number, pitch: number, roll: number, rimWeight = 0) {
  const { gravity } = ride;
  const { smoothstep } = MathUtils;
  const { support, yaw } = b;
  const apex = Math.max(0, rise / gravity);
  const height = gravity * apex * apex / 2;
  const flatten = apex ? smoothstep(time, 0, apex) * smoothstep(height, 0, 2 * axle) : 0;
  tilt.copy(start).slerp(level, flatten);
  const fall = Math.max(0, time - apex);
  let approach = 0;
  if (fall && b.vy < 0) {
    const remaining = landingTime(b, b.ground);
    approach = smoothstep(fall / (fall + remaining), 0, 1);
    const ground = surfacePose(park, b, yaw, support);
    tilt.slerp(frame(ground, yaw, target), approach);
    if (rimWeight > 0) tilt.slerp(level, rimWeight);
  }
  normal.copy(up).applyQuaternion(tilt).multiplyScalar(BOARD_SHAPE.clearance);
  support.x = b.x + normal.x;
  support.y = b.y + normal.y;
  support.z = b.z + normal.z;
  tilt.multiply(turn.setFromEuler(euler.set(roll, yaw + spin, pitch * (1 - approach))));
  euler.setFromQuaternion(tilt);
  b.yaw = support.yaw = euler.y;
  b.pitch = support.pitch = euler.z;
  b.roll = support.roll = euler.x;
}
