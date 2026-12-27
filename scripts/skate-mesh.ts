import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Euler, Group, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { BOARD_LENGTH, profileSegment, type Ramp } from "@/lib/skate/park";
import type { SupportPose } from "@/lib/skate/support";

export const points: Vector3[] = [];
export const wheels: Vector3[][] = [];
export const boardModel = new Group();
const rotation = new Euler(0, 0, 0, "YZX");
export const matrix = (pose: SupportPose) =>
  new Matrix4().makeRotationFromEuler(rotation.set(pose.roll, pose.yaw, pose.pitch)).setPosition(pose.x, pose.y, pose.z);

export function rampClearance(ramp: Ramp, pose: SupportPose) {
  const { profile, axis } = ramp;
  const m = matrix(pose).elements, u = axis === "x" ? 0 : 2;
  let gap = Infinity;
  for (const v of points) {
    const t = pose[axis] + m[u] * v.x + m[u + 4] * v.y + m[u + 8] * v.z;
    if (t < profile[0][0] || t > profile[profile.length - 1][0]) continue;
    const i = profileSegment(profile, t), [a, h] = profile[i], [b, k] = profile[i + 1];
    const grade = (k - h) / (b - a);
    const y = pose.y + m[1] * v.x + m[5] * v.y + m[9] * v.z;
    gap = Math.min(gap, (y - h - grade * (t - a)) / Math.sqrt(1 + grade * grade));
  }
  return gap;
}

export function barClearance(pose: SupportPose, cross: "x" | "z", center: number, top: number, radius: number) {
  const m = matrix(pose).elements, axis = cross === "x" ? 0 : 2;
  let gap = Infinity;
  for (const v of points) {
    const d = pose[cross] + m[axis] * v.x + m[axis + 4] * v.y + m[axis + 8] * v.z - center;
    const h = pose.y + m[1] * v.x + m[5] * v.y + m[9] * v.z - top + radius;
    gap = Math.min(gap, d * d + h * h);
  }
  return Math.sqrt(gap) - radius;
}

{
  const { SKATEBOARD_MODEL_URL, SKATEBOARD_SIZE } = CONFIG.workstation;
  const file = readFileSync("public" + SKATEBOARD_MODEL_URL.split("?")[0]);
  const end = 20 + file.readUInt32LE(12);
  const model = JSON.parse(file.toString("utf8", 20, end));
  const scale = BOARD_LENGTH / SKATEBOARD_SIZE.length;
  const base = new Matrix4().makeRotationFromEuler(new Euler(Math.PI / 2, Math.PI / 2, 0, "YXZ"))
    .scale(new Vector3(scale, scale, scale));
  base.decompose(boardModel.position, boardModel.quaternion, boardModel.scale);
  function visit(index: number, parent: Matrix4, group: Object3D) {
    const node = model.nodes[index];
    const local = new Matrix4().compose(new Vector3(...node.translation ?? []),
      new Quaternion(...node.rotation ?? []), new Vector3(...node.scale ?? [1, 1, 1]));
    const transform = parent.clone().multiply(local);
    const object = node.mesh === undefined ? new Group() : new Mesh(new BufferGeometry());
    object.name = node.name;
    local.decompose(object.position, object.quaternion, object.scale);
    group.add(object);
    const wheel = node.name.startsWith("Wheel_") ? [] as Vector3[] : undefined;
    if (wheel) wheels.push(wheel);
    for (const part of model.meshes[node.mesh]?.primitives ?? []) {
      const a = model.accessors[part.attributes.POSITION], v = model.bufferViews[a.bufferView];
      assert.equal(a.componentType, 5126);
      const offset = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
      if (object instanceof Mesh) {
        const idx = model.accessors[part.indices];
        assert.equal(idx.componentType, 5123);
        const indices = end + 8 + (model.bufferViews[idx.bufferView].byteOffset ?? 0) + (idx.byteOffset ?? 0);
        const data = new Float32Array(file.buffer, file.byteOffset + offset, a.count * 3);
        object.geometry.setAttribute("position", new BufferAttribute(data, 3));
        object.geometry.setIndex(new BufferAttribute(new Uint16Array(file.buffer, file.byteOffset + indices, idx.count), 1));
      }
      for (let i = 0; i < a.count; i++) {
        const p = offset + i * (v.byteStride ?? 12);
        const point = new Vector3(file.readFloatLE(p), file.readFloatLE(p + 4), file.readFloatLE(p + 8)).applyMatrix4(transform);
        points.push(point);
        wheel?.push(point);
      }
    }
    for (const child of node.children ?? []) visit(child, transform, object);
  }
  for (const root of model.scenes[model.scene ?? 0].nodes) visit(root, base, boardModel);
}
