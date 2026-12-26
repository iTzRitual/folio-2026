import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Group, MathUtils, Matrix4, Mesh, PerspectiveCamera, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createPaper, createPhone } from "@/components/Hands/grip";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createLetterPose, createReadingGrip, paperLift, paperWidth } from "@/components/RecordContact/letterPose";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { portraitDesk } from "@/lib/mobileComposition";
import { createWorkstationCameraPath, frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";

const { PAPER: paper, CABINET_SIZE: cabinet } = CONFIG.workstation;
const frame = { screenCenter: new Vector3(0, 0, -.0095), screenWidth: .352, screenFront: 0, supportY: -.2808662 };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function asset(url: string) {
  const bytes = new Uint8Array(readFileSync("public" + url));
  return (await loader.parseAsync(bytes.buffer, "")).scene;
}

function sample(model: Object3D) {
  const meshes: Mesh[] = [];
  model.traverse(part => {
    if ((part as Mesh).isMesh) meshes.push(part as Mesh);
  });
  assert.ok(meshes.length);
  const position = new Vector3();
  return (inspect: (v: Vector3) => void) => {
    model.updateMatrixWorld(true);
    for (const mesh of meshes) {
      const count = mesh.geometry.attributes.position.count;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(i, position).applyMatrix4(mesh.matrixWorld);
        inspect(position);
      }
    }
  };
}

function cabinetPose(aspect: number, height = 900) {
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  const width = aspect * height;
  const portrait = portraitDesk(width, height);
  const span = 2 * CONFIG.scene.CAMERA_REST_Z * Math.tan(camera.fov * Math.PI / 360);
  const size = span * Math.max(aspect, (1 + CONFIG.workstation.BROWSER_CHROME_HEIGHT_MULT) * CONFIG.workstation.PLANE_ASPECT);
  const scale = size / frame.screenWidth;
  const room = new Group(), page = new Group(), hand = new Group(), shadow = new Mesh();
  const pose = createLetterPose();
  const path = createWorkstationCameraPath(frame, DEBUG_DEFAULTS, size, aspect);
  const journey = createRecordJourney(false);
  const contact = journey.contact!;
  const w = DEBUG_DEFAULTS.workstation;
  const box = w.cabinetPosition;
  const target = new Vector3();
  room.matrixAutoUpdate = false;
  room.matrix.makeTranslation(0, 0, CONFIG.workstation.PLANE_Z)
    .multiply(new Matrix4().makeScale(scale, scale, scale))
    .multiply(workstationToScreen(frame, portrait ? { ...w, monitorYaw: 0 } : w))
    .multiply(new Matrix4().makeTranslation(box.x, box.y + frame.supportY + w.deskPosition.y, box.z));
  room.add(page);
  page.add(hand);
  room.updateMatrixWorld(true);
  const clip = new Matrix4();
  const grip = createReadingGrip();
  return (t: number, cameraProgress = t, index = 0) => {
    if (portrait) frameMobileMonitor(camera, target, size, 1);
    else path.sample(DEBUG_DEFAULTS.sceneFraming.maxZoomOut, camera.position, target);
    camera.lookAt(target);
    contact.progress = cameraProgress;
    contact.seek(cameraProgress);
    journey.frame(camera, frame, DEBUG_DEFAULTS, size, portrait, 0);
    camera.updateMatrixWorld();
    pose(page, hand, shadow, camera, width, height, t, paperLift(t), contact.getFraming());
    grip(hand.position, aspect, paperLift(t), index, 0, true);
    page.updateWorldMatrix(true, false);
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(page.matrixWorld);
    return { matrix: page.matrix, clip, offset: hand.position };
  };
}

function testReadingGrip() {
  const position = new Vector3();
  for (const aspect of [390 / 844, 16 / 9]) {
    const { pages, x } = aspect < 1 ? paper.READING_GRIP.PORTRAIT : paper.READING_GRIP.LANDSCAPE;
    const sample = (fps: number) => {
      const grip = createReadingGrip();
      const path: number[] = [];
      grip(position, aspect, 0, 0, 0, false);
      assert.equal(position.length(), 0);
      for (const index of [0, 1, 2, 1, 0]) {
        for (let frame = 0; frame < fps; frame++) {
          const previous = position.y;
          grip(position, aspect, 1, index, 1 / fps, false);
          assert.equal(position.x, x);
          assert.ok(Math.abs(position.y - pages[index]) <= Math.abs(previous - pages[index]));
          if ((frame + 1) % (fps / 30) === 0) path.push(position.y);
        }
        assert.ok(Math.abs(position.y - pages[index]) < 1e-9);
      }
      grip(position, aspect, 1, 2, 0, true);
      assert.equal(position.y, pages[2]);
      return path;
    };
    const reference = sample(30);
    for (const fps of [60, 120]) {
      sample(fps).forEach((value, i) => assert.ok(Math.abs(reference[i] - value) < 1e-12));
    }
  }
}

function testPaper(rig: ReturnType<typeof createPaper>, aspect: number) {
  const vertices = sample(rig.model);
  const cabinetMatrix = cabinetPose(aspect);
  const local = new Vector3();
  const samples = [.31, .36, .41, paper.TOUCH, .482, .495,
    ...Array.from({ length: 42 }, (_, i) => .5 + i * .004),
    paper.UNDER_EDGE, paper.LIFT_START, .71, .735, .768, .81, .842, .885, .93, .97, 1];
  samples.sort((x, y) => x - y);
  const witness = new Map<number, Vector3>();
  const sequence = [...samples, 1, .842, .71, .58, .54, .41, 1];
  for (const [t, index] of [...sequence.map(t => [t, 0]), [1, 1], [1, 2]]) {
    const { matrix, offset } = cabinetMatrix(t, t, index);
    rig.pose(t, aspect);
    let above = Infinity, below = Infinity, clearance = Infinity, extent = 0;
    const sum = new Vector3();
    vertices(v => {
      sum.add(v);
      v.add(offset);
      local.copy(v).applyMatrix4(matrix);
      clearance = Math.min(clearance, Math.max(Math.abs(local.x) - cabinet.x / 2, local.y, Math.abs(local.z) - cabinet.z / 2));
      const x = v.x + paperWidth / 2;
      if (x < 0 || Math.abs(v.y - paper.GRIP_Y) > .035) return;
      if (v.z > 0) {
        extent = Math.max(extent, x);
        if (Math.abs(v.y - paper.GRIP_Y) < .012) above = Math.min(above, v.z);
      } else if (x < .015 && Math.abs(v.y - paper.GRIP_Y) < .016) {
        below = Math.min(below, -v.z);
      }
    });
    const details = `p=${t} aspect=${aspect} page=${index + 1}`;
    assert.ok(clearance > 0, `Hand intersects the cabinet at ${details} by ${-1000 * clearance} mm`);
    if (t >= paper.TOUCH) assert.ok(above < .00065, `Thumb loses the page at ${details} by ${1000 * above} mm`);
    if (t >= paper.LIFT_START) assert.ok(below < .0016, `Missing support under the page at ${details} by ${1000 * below} mm`);
    if (t >= paper.LIFT_END) assert.ok(extent > .003 && extent < .014, `Thumb misses the margin at ${details}`);
    const previous = witness.get(t);
    if (previous) assert.ok(previous.distanceTo(sum) < 1e-7, `Non-reversible grip at ${details}`);
    witness.set(t, sum);
  }
}

function testCuff(rig: ReturnType<typeof createPaper>) {
  const mesh = rig.model;
  const colors = mesh.geometry.getAttribute("color");
  const sleeve: Vector3[] = [];
  const wrist: Vector3[] = [];
  const points = Array.from({ length: colors.count }, (_, i) => {
    const point = new Vector3();
    (colors.getW(i) < .25 ? sleeve : wrist).push(point);
    return point;
  });
  const ringSize = 160;
  const center = (vertices: Vector3[]) => vertices.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(vertices.length);
  const local = new Vector3();
  for (let frame = 0; frame <= 48; frame++) {
    const t = MathUtils.lerp(paper.PINCH_START, paper.SETTLE_AT, frame / 48);
    rig.pose(t, 16 / 9);
    points.forEach((point, index) => mesh.getVertexPosition(index, point));
    const middle = center(sleeve);
    sleeve.sort((a, b) => b.distanceToSquared(middle) - a.distanceToSquared(middle));
    const axis = middle.sub(center(sleeve.slice(0, ringSize))).normalize();
    sleeve.sort((a, b) => b.dot(axis) - a.dot(axis));
    const rim = sleeve.slice(0, ringSize);
    const origin = center(rim);
    const edge = rim.map(p => p.clone().sub(origin));
    for (const point of wrist) {
      local.subVectors(point, origin);
      const depth = -local.dot(axis);
      if (depth < 0 || depth > 30) continue;
      local.addScaledVector(axis, depth);
      const limit = local.lengthSq() / MathUtils.lerp(.98, 1.075, Math.min(1, depth / 8));
      assert.ok(edge.some(p => p.dot(local) > limit), `Wrist protrudes through the cuff at ${t}`);
    }
  }
}

function testSleeve(rig: ReturnType<typeof createPaper>) {
  const hem: Array<{ mesh: Mesh; index: number }> = [];
  const point = new Vector3();
  rig.model.traverse(part => {
    const mesh = part as Mesh;
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.attributes.position;
    let farthest = 0;
    for (let i = 0; i < positions.count; i++) {
      farthest = Math.max(farthest, point.fromBufferAttribute(positions, i).length());
    }
    if (farthest < 300) return;
    for (let i = 0; i < positions.count; i++) {
      if (point.fromBufferAttribute(positions, i).length() > farthest - 35) hem.push({ mesh, index: i });
    }
  });
  assert.ok(hem.length, "Missing forearm");
  for (const [width, height] of [[320, 568], [390, 844], [820, 1180], [768, 800], [900, 900], [1280, 720], [3840, 1080]]) {
    const aspect = width / height;
    const portrait = portraitDesk(width, height);
    const pose = cabinetPose(aspect, height);
    for (const swap of [false, true]) {
      for (let i = 0; i <= 108; i++) {
        const t = paper.REACH_START + (1 - paper.REACH_START) * (i + 1) / 109;
        const { clip, offset } = pose(t, swap ? 1 : t);
        rig.pose(t, aspect);
        rig.model.updateMatrixWorld(true);
        const reaching = swap && portrait && t >= paper.TOUCH && t <= paper.PINCH_START;
        for (const { mesh, index } of hem) {
          mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld).add(offset).applyMatrix4(clip);
          if (Math.abs(point.z) >= 1) continue;
          if (reaching) assert.ok(point.y < -1, `Forearm enters sideways during mobile handoff at ${t} aspect=${aspect}`);
          assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y)) > 1,
            `Visible sleeve end at ${t} aspect=${aspect} swap=${swap}`);
        }
      }
    }
  }
}

function outside(a: number, b: number) {
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
}

function testPhone(rig: ReturnType<typeof createPhone>) {
  const vertices = sample(rig.model);
  const { DISPLAY_WIDTH, DISPLAY_HEIGHT } = CONFIG.mobile.PHONE;
  const buttons = [[1, 22, 18], [-1, 27, 11], [-1, 12, 11], [-1, 44, 6]];
  const settled = CONFIG.workstation.MESSAGES.GRIP;
  const witness = new Map<number, Vector3>();
  for (const t of [0, .18, settled, .58, settled + .32, .9, 1, .58, .18, 1, settled]) {
    rig.hold(t);
    let right = Infinity, left = Infinity, gap = Infinity, overlap = 0;
    const sum = new Vector3();
    vertices(v => {
      sum.add(v);
      const { x, y, z } = v;
      const rim = outside(Math.abs(x) - 25.35, Math.abs(y) - 65.35) - 11.4;
      const d = outside(rim, Math.abs(z + 4.85) - 3.65) - .92;
      gap = Math.min(gap, d);
      if (d < 1) {
        for (const [side, at, height] of buttons) {
          gap = Math.min(gap, Math.max(Math.abs(x - side * 37.6) - .575, Math.abs(y - at) - height / 2, Math.abs(z + 4.5) - 1.35));
        }
      }
      if (z > -.19 && Math.abs(y) < DISPLAY_HEIGHT / 2) overlap = Math.max(overlap, DISPLAY_WIDTH / 2 - Math.abs(x));
      if (z > -9.4 && Math.abs(y) < 65) {
        if (x > 34) right = Math.min(right, d);
        if (x < -34) left = Math.min(left, d);
      }
    });
    assert.ok(gap > 0, `Phone collision at ${t} by ${-gap} mm`);
    assert.equal(overlap, 0, `Hand obscures the display at ${t}`);
    assert.ok(Math.max(left, right) < 1, `Hand loses contact with the phone at ${t}`);
    const previous = witness.get(t);
    if (previous) assert.ok(previous.distanceTo(sum) < 1e-7, `Non-reversible phone pose at ${t}`);
    witness.set(t, sum);
  }
}

async function check() {
  testReadingGrip();
  const left = createPaper(await asset(paper.HAND_URL));
  const right = createPhone(await asset(CONFIG.mobile.PHONE.MODEL_URL));
  try {
    assert.deepEqual(left.model.morphTargetDictionary, {
      Roll1: 0, Roll2: 1, Roll3: 2, Roll4: 3, Roll5: 4, Roll6: 5, Roll7: 6, Pinch: 7, Support: 8, Read: 9,
    });
    assert.equal(right.model.morphTargetInfluences?.length, 1);
    for (const aspect of [390 / 844, 1, 16 / 9]) testPaper(left, aspect);
    testCuff(left);
    testSleeve(left);
    testPhone(right);
    console.log("PASS: the hands clear the cabinet, keep the sleeve continuous, grip both objects and reverse.");
  } finally {
    left.dispose();
    right.dispose();
  }
}

void check();
