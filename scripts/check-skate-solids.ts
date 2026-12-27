import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Box3, Matrix4, Vector3 } from "three";
import { CONFIG } from "../src/config/constants";
import { SKATE_PARK } from "../src/config/skatePark";
import type { Solid } from "../src/lib/skate/course";
import { createSolids } from "../src/lib/skate/solids";

const w = CONFIG.workstation, mobile = CONFIG.mobile.DESK;
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-7, `Expected ${b}, measured ${a}`);
const pose = (p: { x: number; y: number; z: number }, yaw = 0) =>
  new Matrix4().makeRotationY(yaw * Math.PI / 180).setPosition(p.x, p.y, p.z);

function vertices(url: string, name?: string) {
  const file = readFileSync("public" + url.split("?")[0]);
  const end = 20 + file.readUInt32LE(12);
  const glb = JSON.parse(file.toString("utf8", 20, end));
  const points: Vector3[] = [];
  for (const node of glb.nodes) {
    if (node.mesh === undefined || (name && node.name !== name)) continue;
    assert(!node.rotation && !node.scale && !node.matrix);
    const origin = new Vector3().fromArray(node.translation ?? [0, 0, 0]);
    for (const part of glb.meshes[node.mesh].primitives) {
      const positions = glb.accessors[part.attributes.POSITION], view = glb.bufferViews[positions.bufferView];
      assert.equal(positions.componentType, 5126);
      assert(!view.byteStride || view.byteStride === 12);
      const start = file.byteOffset + end + 8 + (view.byteOffset ?? 0) + (positions.byteOffset ?? 0);
      const data = new Float32Array(file.buffer, start, positions.count * 3);
      for (let i = 0; i < data.length; i += 3) points.push(new Vector3().fromArray(data, i).add(origin));
    }
  }
  assert(points.length);
  return points;
}

function contains(s: Solid, { x, y, z }: Vector3, tolerance = 0) {
  const dx = x - s.x, dz = z - s.z;
  return y >= s.bottom - tolerance && y <= s.top + tolerance
    && Math.abs(dx * s.cos - dz * s.sin) <= s.halfX + tolerance
    && Math.abs(dx * s.sin + dz * s.cos) <= s.halfZ + tolerance;
}

const shell = vertices(w.CRT_MODEL_URL, "CRT_Housing");
const stand = vertices(w.CRT_MODEL_URL, "CRT_Stand");
const rear = vertices(w.CRT_MODEL_URL, "CRT_RearCasing");
const handles = vertices(w.CRT_MODEL_URL, "CRT_Handles");
const standBase = new Box3().setFromPoints(stand).min.y;
const chassis = vertices(w.KEYBOARD_MODEL_URL, "Keyboard_Chassis");
const speaker = vertices(w.SPEAKER_MODEL_URL, "Walnut veneer");
const mouse = vertices(w.MOUSE_MODEL_URL);
const controller = vertices(w.CONTROLLER_MODEL_URL);
const boardScale = SKATE_PARK.boardLength / w.SKATEBOARD_SIZE.length;
const halfWidth = boardScale * new Box3().setFromPoints(vertices(w.SKATEBOARD_MODEL_URL, "Truck_Nose_Rubber")).max.x;
const boardHeight = boardScale * (.083 - new Box3().setFromPoints(vertices(w.SKATEBOARD_MODEL_URL, "Skateboard_Deck")).min.z);

for (const [portrait, tablet] of [[false, 0], [true, 0], [true, .5], [true, 1]] as const) {
  const solids = createSolids(portrait, tablet);
  const parts = (name: string) => solids.filter(s => s.name === name);
  const hit = (name: string, p: Vector3) => parts(name).some(s => contains(s, p));
  const fit = (name: string, points: Vector3[], matrix: Matrix4, tolerance = .00001) => {
    const shapes = parts(name), point = new Vector3();
    for (const vertex of points) {
      point.copy(vertex).applyMatrix4(matrix);
      if (!shapes.some(s => contains(s, point, tolerance))) assert.fail(`${name} clips at ${point.toArray()}`);
    }
  };
  for (const s of solids) {
    assert(s.halfX > 0 && s.halfZ > 0 && s.top > s.bottom);
    near(s.cos ** 2 + s.sin ** 2, 1);
    const bounds = new Box3();
    for (const x of [-s.halfX, s.halfX]) for (const z of [-s.halfZ, s.halfZ]) {
      bounds.expandByPoint(new Vector3(s.x + x * s.cos + z * s.sin, 0, s.z - x * s.sin + z * s.cos));
    }
    near(bounds.min.x, s.left);
    near(bounds.max.x, s.right);
    near(bounds.min.z, s.back);
    near(bounds.max.z, s.front);
  }
  const monitor = pose(w.MONITOR_POSITION, portrait ? 0 : w.MONITOR_YAW);
  const crt = monitor.clone().multiply(new Matrix4().makeTranslation(0, -standBase, 0));
  for (const part of [stand, shell, rear, handles]) fit("CRTMonitor", part, crt);
  const roof = solids.find(s => s.surface === "roof")!;
  near(roof.bottom, SKATE_PARK.tunnel.height);
  near(roof.top, SKATE_PARK.roof.height);
  for (const x of [-.175, .175]) for (const z of [-.368, -.03]) {
    assert(hit("CRTMonitor", new Vector3(x, .005, z).applyMatrix4(monitor)));
  }
  for (let distance = -.45; distance <= .25; distance += .005) {
    for (const side of [-halfWidth, halfWidth]) {
      assert(!hit("CRTMonitor", new Vector3(side, boardHeight + .001, distance).applyMatrix4(monitor)));
      assert(!hit("CRTMonitor", new Vector3(distance, boardHeight + .001, -.2 + side).applyMatrix4(monitor)));
    }
  }
  assert(!hit("CRTMonitor", new Vector3(0, boardHeight, -.44).applyMatrix4(monitor)));
  assert(hit("CRTMonitor", new Vector3(0, .025, -.44).applyMatrix4(monitor)));
  assert(!hit("CRTMonitor", new Vector3(0, .06, .06).applyMatrix4(monitor)));
  assert(hit("CRTMonitor", new Vector3(.217, .06, .06).applyMatrix4(monitor)));
  for (let x = portrait ? -.469 : -.266; x < .776; x += .002) {
    for (const side of [-halfWidth, 0, halfWidth]) {
      const p = new Vector3(x, boardHeight + .001, SKATE_PARK.tunnel.line + side);
      assert(!solids.some(s => contains(s, p)), `No rolling clearance at ${x}`);
    }
  }
  const keyX = w.KEYBOARD_POSITION.x + (portrait ? mobile.KEYBOARD_OFFSET_X : 0);
  fit("Keyboard", chassis, pose({ ...w.KEYBOARD_POSITION, x: keyX }, w.KEYBOARD_ROTATION.y));
  near(solids.find(s => s.surface === "keys")!.x, keyX);
  fit("Mouse", mouse, pose({
    x: w.MOUSE_POSITION.x + (portrait ? mobile.MOUSE_OFFSET.x : 0),
    y: w.MOUSE_PAD_THICKNESS, z: w.MOUSE_POSITION.z + (portrait ? mobile.MOUSE_OFFSET.z : 0),
  }, w.PROXY_YAW.mouse), .0025);
  for (const sign of [-1, 1]) {
    const { z, offset, tabletOffset } = mobile.SPEAKERS;
    const location = portrait ? { x: w.MONITOR_POSITION.x + sign * (offset + tablet * (tabletOffset - offset)), y: 0, z }
      : sign < 0 ? w.LEFT_SPEAKER_POSITION : w.RIGHT_SPEAKER_POSITION;
    const name = sign < 0 ? "LeftSpeaker" : "RightSpeaker";
    const transform = pose(location, -sign * w.SPEAKER_YAW);
    fit(name, speaker, transform);
    assert(!hit(name, new Vector3(sign * .08, .08, 0).applyMatrix4(transform)));
    assert(!hit(name, new Vector3(-sign * .08, .08, 0).applyMatrix4(transform)));
  }
  if (portrait) {
    assert(!parts("Controller").length && !parts("StudioHeadphones").length && !parts("SillBooks").length);
  } else {
    const box = new Box3().setFromPoints(controller), center = box.getCenter(new Vector3());
    const scale = w.CONTROLLER_WIDTH / (box.max.x - box.min.x);
    fit("Controller", controller, pose(w.CONTROLLER_POSITION, w.CONTROLLER_YAW)
      .multiply(new Matrix4().makeScale(scale, scale, scale))
      .multiply(new Matrix4().makeTranslation(-center.x, -box.min.y, -center.z)), .003);
    const headset = pose(w.HEADPHONES_POSITION, w.HEADPHONES_YAW);
    assert(hit("StudioHeadphones", new Vector3(0, .03, -.004).applyMatrix4(headset)));
    for (const side of [-.072, .072]) {
      assert(!hit("StudioHeadphones", new Vector3(side, boardHeight, 0).applyMatrix4(headset)));
      assert(hit("StudioHeadphones", new Vector3(side, .065, 0).applyMatrix4(headset)));
    }
  }
  const player = pose(w.CABINET_POSITION).multiply(pose(w.TURNTABLE_POSITION, w.TURNTABLE_ROTATION.y));
  assert(!hit("DustCover", new Vector3(.1, .1, -.08).applyMatrix4(player)));
  assert(hit("DustCover", new Vector3(.1, .33, -.08).applyMatrix4(player)));
  const sleeve = pose(w.FEATURED_RECORD_POSITION, w.FEATURED_RECORD_YAW);
  for (const h of [.005, .125, .245, .31]) {
    const z = -Math.tan(w.FEATURED_RECORD_LEAN * Math.PI / 180) * h;
    assert(hit("FeaturedRecord", new Vector3(0, h, z).applyMatrix4(sleeve)));
    assert(!hit("FeaturedRecord", new Vector3(0, h, z + .015).applyMatrix4(sleeve)));
  }
}
