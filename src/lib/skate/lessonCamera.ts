import { Euler, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_LESSON } from "@/config/skateLesson";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { X, Z, H } from "./klodzkoPlan";
import type { SkateLesson } from "./lesson";

const { camera } = SKATE_LESSON;
const { halfLength, tip } = BOARD_SHAPE;
const { clamp, lerp, smootherstep, degToRad } = MathUtils;
const up = new Vector3(0, 1, 0);

export function createLessonCamera() {
  const axes = new Matrix4(), euler = new Euler();
  const eye = new Vector3(), focus = new Vector3(), pivot = new Vector3();
  const tail = new Vector3(), delta = new Vector3(), direction = new Vector3();
  const offset = new Vector3(), target = new Vector3();
  const rotation = new Quaternion(), inverse = new Quaternion(), shot = new Quaternion();
  const placement = new Quaternion(), anchor = new Vector3();
  let active: PerspectiveCamera | undefined;
  let originalNear = 0, amount = 0, step = 0;

  function matchPhoto(lesson: SkateLesson, view: PerspectiveCamera, t: number) {
    const { pose, current: { nose, tail: end, depth, width, height } } = lesson;
    const aspect = width / height;
    const k = Math.tan(degToRad(view.getEffectiveFOV()) / 2) * Math.min(1, view.aspect / aspect);
    tail.set((2 * end[0] - 1) * k * aspect, (1 - 2 * end[1]) * k, -1);
    delta.set((2 * nose[0] - 1) * k * aspect, (1 - 2 * nose[1]) * k, -1).multiplyScalar(depth).sub(tail);
    const distance = 2 * halfLength / delta.length();
    euler.set(pose.roll, pose.yaw, pose.pitch, "YZX");
    direction.set(1, 0, 0).applyEuler(euler);
    pivot.set(0, tip.y, 0).applyEuler(euler).add(pose);

    const elevation = Math.atan2(-delta.z, delta.y);
    const ratio = direction.y * delta.length() / Math.hypot(delta.y, delta.z);
    const pitch = elevation - Math.sign(elevation) * Math.acos(clamp(ratio, -1, 1));
    const z = delta.y * Math.sin(pitch) + delta.z * Math.cos(pitch);
    const yaw = Math.atan2(direction.x, direction.z) - Math.atan2(delta.x, z);
    shot.setFromEuler(euler.set(pitch, yaw, 0, "YXZ"));

    offset.subVectors(pivot, eye).applyQuaternion(inverse.copy(rotation).invert());
    target.copy(tail).addScaledVector(delta, .5).multiplyScalar(distance);
    rotation.slerp(shot, t);
    eye.copy(pivot).sub(offset.lerp(target, t).applyQuaternion(rotation));
  }

  function update(dt: number) {
    step = dt;
  }

  function release() {
    if (active) {
      active.near = originalNear;
      active.updateProjectionMatrix();
      active = undefined;
    }
    amount = 0;
  }

  function frame(view: PerspectiveCamera, world: Matrix4, lesson: SkateLesson | undefined, ready: boolean, reduced: boolean) {
    const enabled = !!lesson && ready;
    const duration = enabled ? camera.enter : camera.leave;
    amount = reduced ? Number(enabled) : clamp(amount + (enabled ? step : -step) / duration, 0, 1);
    if (!amount) return release();
    if (!active) {
      active = view;
      originalNear = view.near;
      view.near = Math.min(originalNear, world.getMaxScaleOnAxis() * SKATE.camera.clip);
      view.updateProjectionMatrix();
    }
    if (enabled) {
      const { eye: from, focus: to, position } = lesson.current;
      const wide = smootherstep(view.aspect, camera.portrait, camera.landscape);
      focus.set(X(to[0]), H(to[1]), Z(to[2]));
      eye.set(X(from[0]), H(from[1]), Z(from[2])).lerp(focus, 1 - lerp(camera.narrowDistance, 1, wide));
      offset.set(lesson.pose.x - X(position[0]), 0, lesson.pose.z - Z(position[1]));
      offset.multiplyScalar(lerp(camera.narrowFollow, camera.follow, wide));
      eye.add(offset);
      focus.add(offset);
      rotation.setFromRotationMatrix(axes.lookAt(eye, focus, up));
      if (!reduced && lesson.zoom > 0) matchPhoto(lesson, view, smootherstep(lesson.zoom, 0, 1));
      anchor.copy(lesson.pose).applyMatrix4(world);
      eye.applyMatrix4(world);
      rotation.premultiply(placement.setFromRotationMatrix(axes.extractRotation(world)));
    }
    if (amount === 1) {
      view.position.copy(eye);
      view.quaternion.copy(rotation);
      return;
    }
    const blend = smootherstep(amount, 0, 1);
    offset.subVectors(anchor, view.position).applyQuaternion(inverse.copy(view.quaternion).invert());
    target.subVectors(anchor, eye).applyQuaternion(inverse.copy(rotation).invert());
    view.quaternion.slerp(rotation, blend);
    const from = -offset.z, to = -target.z;
    if (from <= 0 || to <= 0) {
      view.position.lerp(eye, blend);
      return;
    }
    const distance = from * (to / from) ** blend;
    offset.divideScalar(from).lerp(target.divideScalar(to), blend);
    view.position.copy(anchor).addScaledVector(offset.applyQuaternion(view.quaternion), -distance);
  }

  return { frame, update, release };
}
