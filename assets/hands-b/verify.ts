import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Box3, Group, Mesh, PerspectiveCamera, Triangle, Vector3, type Object3D, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { handSet } from "@/components/Hands/b/index";
import { createLetterPose, paperHeight, paperWidth } from "@/components/RecordContact/letterPose";
import { CONFIG } from "@/config/constants";
import { DEFAULT_RECORD_FRAME } from "@/config/recordFrame";

const { PAPER, CABINET_SIZE } = CONFIG.workstation;
const halfWidth = paperWidth * 500;
const halfHeight = paperHeight * 500;
const gripY = PAPER.GRIP_Y * 1000;
const paper = new Box3(new Vector3(-halfWidth, -halfHeight, 0), new Vector3(halfWidth, halfHeight, 0));
const cabinet = new Box3(
  new Vector3(-CABINET_SIZE.x, -2 * CABINET_SIZE.y, -CABINET_SIZE.z).multiplyScalar(500),
  new Vector3(CABINET_SIZE.x, 0, CABINET_SIZE.z).multiplyScalar(500),
);
const phone = new Box3(new Vector3(-37.55, -77, -9.5), new Vector3(37.55, 77, 0));
const screen = new Box3(new Vector3(-34.5, -74.5, 0), new Vector3(34.5, 74.5, 100));
const controls = [[1, 22, 18], [-1, 27, 11], [-1, 12, 11], [-1, 44, 6]].map(([side, y, height]) =>
  new Box3().setFromCenterAndSize(new Vector3(37.6 * side, y, -4.5), new Vector3(1.15, height, 2.7)));

async function load(url: string) {
  const bytes = new Uint8Array(readFileSync("public" + url));
  return (await new GLTFLoader().parseAsync(bytes.buffer, "")).scene;
}

function inspect(model: Object3D, scale: number) {
  const mesh = model.getObjectByProperty("isSkinnedMesh", true) as SkinnedMesh;
  const vertices = Array.from({ length: mesh.geometry.attributes.position.count }, () => new Vector3());
  const indices = mesh.geometry.index!.array;
  const face = new Triangle();
  const lengths = mesh.skeleton.bones.map(b => b.position.length());

  function sample() {
    model.updateMatrixWorld(true);
    mesh.skeleton.bones.forEach((b, i) => {
      assert.equal(b.position.length(), lengths[i]);
      assert.equal(b.scale.lengthSq(), 3);
    });
    for (let i = 0; i < vertices.length; i++) {
      mesh.getVertexPosition(i, vertices[i]).applyMatrix4(mesh.matrixWorld).multiplyScalar(scale);
    }
    return vertices;
  }

  function excludes(box: Box3, phase: string) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = vertices[indices[i]];
      const b = vertices[indices[i + 1]];
      const c = vertices[indices[i + 2]];
      if (Math.max(a.z, b.z, c.z) < box.min.z || Math.min(a.z, b.z, c.z) > box.max.z) continue;
      if (box.intersectsTriangle(face.set(a, b, c))) assert.fail(`${phase} intersection on face ${i / 3}`);
    }
  }

  function replay(update: (value: number) => void, target: number) {
    update(target);
    const before = sample().map(p => p.clone());
    for (const jump of [1, .32, .93, .69, .657, 0, .74, .44, 1, target]) update(jump);
    assert.deepEqual(sample(), before);
  }

  function fingerShape() {
    const radial = new Vector3(0, 0, 1).applyQuaternion(model.quaternion);
    const { color, uv, skinIndex } = mesh.geometry.attributes;
    const { bones } = mesh.skeleton;
    const nails = bones.map(() => new Vector3());
    const normal = new Vector3();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i];
      if (color.getW(a) < .8 || Math.abs(uv.getX(a)) > .45 || Math.abs(uv.getY(a)) > .6) continue;
      face.set(vertices[a], vertices[indices[i + 1]], vertices[indices[i + 2]]);
      nails[skinIndex.getX(a)].add(face.getNormal(normal));
    }
    const pads = new Map<string, Vector3>();
    for (let i = 0; i < vertices.length; i++) {
      const p = vertices[i];
      if (p.z >= 0 || p.x < -halfWidth) continue;
      const name = bones[skinIndex.getX(i)].name;
      const previous = pads.get(name);
      if (!previous || p.z > previous.z) pads.set(name, p);
    }
    const support = pads.get("IndexDIP")!;
    const inset = support.x + halfWidth;
    assert(inset >= 6 && inset <= 10, `Index inset ${inset} mm`);
    assert(Math.abs(support.y - gripY) < 2 && support.z > -.4, "Index opposition");
    const bends = [];
    for (const finger of ["Little", "Ring", "Middle", "Index"]) {
      const distal = mesh.skeleton.getBoneByName(finger + "DIP")!;
      const pad = pads.get(distal.name)!;
      assert(pad.z > -25, `${finger} gap ${-pad.z} mm`);
      const pip = distal.parent!;
      const middle = pip.getWorldPosition(new Vector3());
      const from = middle.clone().sub(pip.parent!.getWorldPosition(new Vector3()));
      const to = distal.getWorldPosition(new Vector3()).sub(middle);
      bends.push(from.angleTo(to) * 180 / Math.PI);
      const dorsal = new Vector3().crossVectors(radial, to).normalize();
      assert(nails[bones.indexOf(distal)].normalize().dot(dorsal) > .5, finger + " nail orientation");
    }
    assert(Math.min(...bends) > 50 && Math.max(...bends) < 90, "Finger flexion");
    assert(Math.max(...bends) - Math.min(...bends) < 22, "Finger coordination");
    const thumb = mesh.skeleton.getBoneByName("ThumbIP")!;
    assert(nails[bones.indexOf(thumb)].normalize().z > .7, "Thumb nail orientation");
  }

  return { sample, excludes, replay, fingerShape };
}

async function checkPaper() {
  const hand = handSet.createPaper(await load(handSet.paperUrl!));
  const test = inspect(hand.model, 1000);
  const position = createLetterPose();
  const page = new Group();
  const carrier = new Group();
  const shadow = new Mesh();
  const camera = new PerspectiveCamera();
  hand.pose(0, 1);
  assert.equal(hand.model.visible, false);
  for (const aspect of [.46, 1.78]) {
    const pose = (t: number) => hand.pose(t, aspect);
    for (const progress of [.435, .598, .656, .689, .835, 1]) test.replay(pose, progress);
    for (let i = 296; i <= 1000; i += 4) {
      const t = i / 1000;
      pose(t);
      const points = test.sample();
      test.excludes(paper, `Paper at ${t}`);
      let front = Infinity;
      let back = Infinity;
      for (const p of points) {
        if (p.x < -halfWidth || Math.abs(p.y - gripY) > 14) continue;
        if (p.z > 0) front = Math.min(front, p.z);
        else back = Math.min(back, -p.z);
      }
      if (t >= PAPER.TOUCH) assert(front < .2, `Thumb gap ${front} mm at ${t}`);
      if (t >= PAPER.UNDER_EDGE) {
        assert(back < .4, `Index gap ${back} mm at ${t}`);
        test.fingerShape();
      }
      if (t > PAPER.LIFT_START) continue;
      position(page, carrier, shadow, camera, aspect * 900, 900, t, 0, DEFAULT_RECORD_FRAME);
      page.updateMatrix();
      for (const p of points) p.multiplyScalar(.001).applyMatrix4(page.matrix).multiplyScalar(1000);
      test.excludes(cabinet, `Cabinet at ${t}`);
    }
  }
  hand.dispose();
}

async function checkPhone() {
  const source = await load(handSet.phoneUrl!);
  const hand = handSet.createPhone(source);
  const other = handSet.createPhone(source);
  const test = inspect(hand.model, 1);
  const independent = inspect(other.model, 1);
  const initial = independent.sample().map(p => p.clone());
  for (const t of [.18, .405, .725, 1]) test.replay(hand.hold, t);
  assert.deepEqual(independent.sample(), initial);
  for (let i = 0; i <= 100; i++) {
    hand.hold(i / 100);
    const points = test.sample();
    let left = Infinity;
    let right = Infinity;
    let thumbBase = Infinity;
    let thumbPad = Infinity;
    for (const p of points) {
      if (p.y < -65 || p.y > 50) continue;
      const gap = phone.distanceToPoint(p);
      if (p.x > 0 && p.z > -5) {
        if (p.y > -35 && p.y < -28) thumbBase = Math.min(thumbBase, gap);
        if (p.y > -13 && p.y < 2) thumbPad = Math.min(thumbPad, gap);
      }
      if (p.x > 0) right = Math.min(right, gap);
      else left = Math.min(left, gap);
    }
    assert(thumbBase < 2.5 && thumbPad < .65, `Thumb gaps ${thumbBase} / ${thumbPad} mm at ${i}%`);
    assert(left < .65 && right < .65, `Phone gaps ${left} / ${right} mm at ${i}%`);
    for (const box of [phone, screen, ...controls]) test.excludes(box, `Phone at ${i}%`);
  }
  other.dispose();
  hand.dispose();
}

Promise.all([checkPaper(), checkPhone()]).then(() => console.log("Both hand rigs passed."));
