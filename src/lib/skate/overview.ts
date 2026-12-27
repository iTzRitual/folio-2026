import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { H, westRim, X, Z } from "./klodzkoPlan";

const { bounds, overview, end, depth, length, hip } = KLODZKO;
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
  ...westRim.map(([x, z]) => new Vector3(x, H(hip.height), z)),
  new Vector3(X(0), -SKATE_PARK.desk.thickness, Z(depth)),
  new Vector3(X(length), -SKATE_PARK.desk.thickness, Z(depth)),
  new Vector3(X(length), H(end.bank), Z(depth)),
  new Vector3(X(length), H(end.height), Z(end.width)),
  new Vector3(X(length), H(end.height), Z(0)),
  new Vector3(X(end.toe + end.vertRun + end.platform), H(end.vertHeight), Z(end.vert[1])),
  new Vector3(bounds.left, 0, bounds.back),
  new Vector3(bounds.right, 0, bounds.back),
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
    const dy = MathUtils.clamp(Math.min(0, ceiling), top - distance * vertical, distance * vertical - bottom);
    target.copy(center).addScaledVector(right, (rightmost - left) / 2).addScaledVector(above, dy);
    eye.copy(target).addScaledVector(back, distance).applyMatrix4(world);
    target.applyMatrix4(world);
    rotation.setFromRotationMatrix(axes.lookAt(eye, target, up));
    const lead = MathUtils.clamp(-dy * overview.tiltLead / distance, 0, 1);
    view.position.lerp(eye, t);
    view.quaternion.slerp(rotation, t + lead * t * (1 - t));
  };
}
