import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_PARK } from "@/config/skatePark";
import { makeGrindLines } from "@/lib/skate/edges";
import { BOARD_LENGTH, createPark, profileSegment, rampHeight, rampSlope, type Ramp } from "@/lib/skate/park";
import { BOARD_SHAPE as shape, supportPose, surfacePose, type SupportPose } from "@/lib/skate/support";

const near = (a: number, b: number, tolerance = 1e-6) =>
  assert(Math.abs(a - b) < tolerance, `Expected ${b} ± ${tolerance}, received ${a}`);
const points: Vector3[] = [];
const wheels: Vector3[][] = [];
const rotation = new Euler(0, 0, 0, "YZX");
const matrix = (pose: SupportPose) =>
  new Matrix4().makeRotationFromEuler(rotation.set(pose.roll, pose.yaw, pose.pitch)).setPosition(pose.x, pose.y, pose.z);

{
  const { SKATEBOARD_MODEL_URL, SKATEBOARD_SIZE } = CONFIG.workstation;
  const file = readFileSync("public" + SKATEBOARD_MODEL_URL.split("?")[0]);
  const end = 20 + file.readUInt32LE(12);
  const model = JSON.parse(file.toString("utf8", 20, end));
  const scale = BOARD_LENGTH / SKATEBOARD_SIZE.length;
  const base = new Matrix4().makeRotationFromEuler(new Euler(Math.PI / 2, Math.PI / 2, 0, "YXZ"))
    .scale(new Vector3(scale, scale, scale));
  function visit(index: number, parent: Matrix4) {
    const node = model.nodes[index];
    const transform = parent.clone().multiply(new Matrix4().compose(
      new Vector3(...node.translation ?? []), new Quaternion(...node.rotation ?? []), new Vector3(...node.scale ?? [1, 1, 1])));
    const wheel = node.name.startsWith("Wheel_") ? [] as Vector3[] : undefined;
    if (wheel) wheels.push(wheel);
    for (const part of model.meshes[node.mesh]?.primitives ?? []) {
      const a = model.accessors[part.attributes.POSITION], v = model.bufferViews[a.bufferView];
      assert.equal(a.componentType, 5126);
      const offset = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
      for (let i = 0; i < a.count; i++) {
        const p = offset + i * (v.byteStride ?? 12);
        const point = new Vector3(file.readFloatLE(p), file.readFloatLE(p + 4), file.readFloatLE(p + 8)).applyMatrix4(transform);
        points.push(point);
        wheel?.push(point);
      }
    }
    for (const child of node.children ?? []) visit(child, transform);
  }
  for (const root of model.scenes[model.scene ?? 0].nodes) visit(root, base);
  const box = new Box3().setFromPoints(points);
  near(box.max.x, shape.halfLength);
  near(box.min.x, -shape.halfLength);
  near(box.max.z, shape.halfWidth);
  near(box.min.z, -shape.halfWidth);
  near(box.max.y, shape.top);
  near(box.min.y, shape.bottom);
  assert.equal(wheels.length, 4);
  for (const wheel of wheels) {
    const bounds = new Box3().setFromPoints(wheel);
    const center = bounds.getCenter(new Vector3());
    near(center.x, center.x > 0 ? shape.front : shape.rear);
    near(center.y, center.x > 0 ? shape.frontY : shape.rearY);
    near(Math.abs(center.z), shape.track);
    near(bounds.max.z - bounds.min.z, shape.wheelWidth);
    near(bounds.max.x - center.x, shape.radius);
  }
}

function clearance(ramp: Ramp, pose: SupportPose) {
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

for (const portrait of [false, true]) {
  const park = createPark(portrait);
  const b = { x: 1.09, z: -.109, ground: 0, y: 0 };
  const out = supportPose(park, b, 0);
  for (const z of [-.109, -.176, -.205, -.27, -.38, -.46, -.49]) {
    const board = { ...b, z };
    near(park.groundHeight(b.x, z, .015), 0);
    const pose = supportPose(park, board, Math.PI / 2, 0, 0, undefined, out);
    assert.equal(pose, out);
    near(pose.x, board.x);
    near(pose.y, shape.clearance);
    near(pose.z, z);
    near(pose.roll, 0);
    near(surfacePose(park, board, Math.PI / 2).pitch, 0);
    assert(Math.abs(pose.pitch) < .005, "A nearby bridge cannot tilt the deck below it");
  }
  for (const [x, z] of [[park.spawn.x, park.spawn.z], [park.keyX, CONFIG.workstation.KEYBOARD_POSITION.z],
    [park.keyX + .125, .035], [park.keyX - .125, .045]]) {
    const ground = park.keyboardHeight(x, z);
    const body = { x, z, ground, y: ground };
    for (const heading of [0, Math.PI / 3, -Math.PI / 2, Math.PI]) {
      const frame = matrix(supportPose(park, body, heading));
      for (const wheel of wheels) {
        let minimum = Infinity;
        for (const p of wheel) {
          const v = p.clone().applyMatrix4(frame);
          minimum = Math.min(minimum, v.y - park.keyboardHeight(v.x, v.z));
        }
        near(minimum, 0, .000005);
      }
    }
  }
  const adjacent = { ...b, x: park.keyX, z: CONFIG.workstation.KEYBOARD_POSITION.z - SKATE_PARK.keyboard.depth / 2 - .012 };
  near(park.keyboardHeight(adjacent.x, adjacent.z), 0);
  near(supportPose(park, adjacent, -Math.PI / 2).y, shape.clearance);
  const neutral = supportPose(park, b, 0);
  const manual = supportPose(park, b, 0, SKATE.ride.manualAngle);
  const nose = supportPose(park, b, 0, -SKATE.ride.chargeAngle);
  near(manual.pitch - neutral.pitch, SKATE.ride.manualAngle);
  near(nose.pitch - neutral.pitch, -SKATE.ride.chargeAngle);
  assert(manual.y > neutral.y && nose.y > neutral.y);
  for (const end of [park.roof.left, park.roof.right]) {
    for (const z of [-.29, -.36]) {
      let prior = 0;
      for (let i = -7; i <= 7; i++) {
        const x = end + .004 * i;
        const y = park.groundHeight(x, z);
        const pose = supportPose(park, { x, z, y, ground: y }, 0);
        if (prior) assert(Math.abs(pose.y - prior) < .0015, "The trucks cross the CRT lip separately");
        prior = pose.y;
        const frame = matrix(pose);
        let gap = Infinity;
        for (const wheel of wheels) for (const p of wheel) {
          const v = p.clone().applyMatrix4(frame);
          gap = Math.min(gap, v.y - park.groundHeight(v.x, v.z));
        }
        assert(gap > -.00004 && gap < .00015, "Wheels stay in contact across the bridge and roof joint");
      }
    }
  }
  for (const part of park.ramps) {
    const center = (part.profile.length - 1) / 2;
    const samples = new Set([1, Math.floor(center * .55), Math.floor(center), Math.ceil(center),
      Math.floor(center * 1.5), part.profile.length - 3]);
    for (const i of samples) {
      const [u, ground] = part.profile[i];
      const x = part.axis === "x" ? u : (part.left + part.right) / 2;
      const z = part.axis === "z" ? u : (part.back + part.front) / 2;
      const board = { x, z, y: ground, ground };
      near(rampHeight(part, x, z), ground);
      const angle = part.axis === "x" ? 0 : -Math.PI / 2;
      for (const [heading, tilt, lean] of [[angle, 0, 0], [angle + Math.PI / 4, 0, 0],
        [angle + Math.PI / 2, 0, 0], [angle + Math.PI, SKATE.ride.manualAngle, .18]]) {
        const pose = supportPose(park, board, heading, tilt, lean);
        const gap = clearance(part, pose);
        assert(gap > -.00004, `${part.kind} clips the deck by ${-gap * 1000} mm at ${u}, heading ${heading}`);
        if (i === Math.floor(center) && !tilt && part.kind !== "bank") assert(gap < .00014);
      }
      if ((part.kind === "quarter" || part.kind === "wall") && i === Math.floor(center)) {
        const slope = rampSlope(part, x, z);
        const up = new Vector3(0, 1, 0).transformDirection(matrix(surfacePose(park, board, angle + Math.PI / 4)));
        const normal = new Vector3(part.axis === "x" ? -slope : 0, 1, part.axis === "z" ? -slope : 0).normalize();
        assert(up.dot(normal) > .999, "Diagonal travel preserves the surface normal");
      }
    }
  }
  for (const line of makeGrindLines(park)) {
    const axis = line.axis === "x" ? 0 : -Math.PI / 2;
    const along = line.positionAt(line.length / 2);
    const x = line.axis === "x" ? along : line.cross;
    const z = line.axis === "z" ? along : line.cross;
    const y = line.heightAt(along);
    const board = { x, z, y, ground: park.groundHeight(x, z) };
    const pose = supportPose(park, board, axis, 0, 0, line);
    if (line.kind === "edge") {
      assert(line.ramp);
      assert(clearance(line.ramp, pose) > -.00004);
    } else {
      const slide = supportPose(park, board, axis + Math.PI / 2, 0, 0, line);
      assert(pose.y - y < shape.clearance && pose.y - y >= shape.truck);
      near(slide.y - y, shape.maple, .00012);
    }
  }
}

console.log("PASS: GLB axle geometry, sloped keys, underpasses, curved support and grind contact.");
