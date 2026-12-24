import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Group, Matrix4, Mesh, PerspectiveCamera, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { handSet as a } from "@/components/Hands/a/index";
import { handSet as b } from "@/components/Hands/b/index";
import { handSet as c } from "@/components/Hands/c/index";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createLetterPose, paperLift, paperWidth } from "@/components/RecordContact/letterPose";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { DEFAULT_RECORD_FRAME } from "@/config/recordFrame";
import { createWorkstationCameraPath, workstationToScreen } from "@/lib/workstationFrame";

const { PAPER: paper, CABINET_SIZE: cabinet } = CONFIG.workstation;
const frame = { screenCenter: new Vector3(0, .17, .15), screenWidth: .18, screenFront: .16, supportY: 0 };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function asset(url?: string) {
  if (!url) return;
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

function cabinetPose(aspect: number) {
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  const room = new Group(), page = new Group(), hand = new Group(), shadow = new Mesh();
  const pose = createLetterPose();
  const path = createWorkstationCameraPath(frame, DEBUG_DEFAULTS, frame.screenWidth, aspect);
  const journey = createRecordJourney(false);
  const w = DEBUG_DEFAULTS.workstation;
  const box = w.cabinetPosition;
  const target = new Vector3();
  room.matrixAutoUpdate = false;
  room.matrix.makeTranslation(0, 0, CONFIG.workstation.PLANE_Z)
    .multiply(workstationToScreen(frame, aspect < 1 ? { ...w, monitorYaw: 0 } : w))
    .multiply(new Matrix4().makeTranslation(box.x, box.y + w.deskPosition.y, box.z));
  room.add(page);
  room.updateMatrixWorld();
  return (t: number) => {
    path.sample(1, camera.position, target);
    camera.lookAt(target);
    journey.contact!.progress = t;
    journey.contact!.seek(t);
    journey.frame(camera, frame, DEBUG_DEFAULTS, frame.screenWidth, aspect < 1, 1 / 60);
    camera.updateMatrixWorld();
    pose(page, hand, shadow, camera, aspect * 900, 900, t, paperLift(t), DEFAULT_RECORD_FRAME);
    page.updateMatrix();
    return page.matrix;
  };
}

function testPaper(rig: ReturnType<typeof a.createPaper>, aspect: number) {
  const vertices = sample(rig.model);
  const cabinetMatrix = cabinetPose(aspect);
  const local = new Vector3();
  const samples = [.31, .36, .41, paper.TOUCH, .482, .495,
    ...Array.from({ length: 42 }, (_, i) => .5 + i * .004),
    paper.UNDER_EDGE, paper.LIFT_START, .71, .735, .768, .81, .842, .885, .93, .97, 1];
  samples.sort((x, y) => x - y);
  const witness = new Map<number, Vector3>();
  for (const t of [...samples, 1, .842, .71, .58, .54, .41, 1]) {
    const matrix = cabinetMatrix(t);
    rig.pose(t, aspect);
    let above = Infinity, below = Infinity, clearance = Infinity, extent = 0;
    const sum = new Vector3();
    vertices(v => {
      sum.add(v);
      local.copy(v).applyMatrix4(matrix);
      clearance = Math.min(clearance, Math.max(Math.abs(local.x) - cabinet.x / 2, local.y, Math.abs(local.z) - cabinet.z / 2));
      const x = v.x + paperWidth / 2;
      if (x < 0 || Math.abs(v.y - paper.GRIP_Y) > .035) return;
      if (v.z > 0) {
        extent = Math.max(extent, x);
        if (Math.abs(v.y - paper.GRIP_Y) < .012) above = Math.min(above, v.z);
      } else {
        below = Math.min(below, -v.z);
      }
    });
    const details = `p=${t} aspect=${aspect}`;
    assert.ok(clearance > 0, `Hand intersects the cabinet at ${details} by ${-1000 * clearance} mm`);
    if (t >= paper.TOUCH) assert.ok(above < .00065, `Thumb loses the page at ${details} by ${1000 * above} mm`);
    if (t >= paper.LIFT_START) assert.ok(below < .0016, `Missing support under the page at ${details} by ${1000 * below} mm`);
    if (t >= paper.LIFT_END) assert.ok(extent > .003 && extent < .014, `Thumb misses the margin at ${details}`);
    const previous = witness.get(t);
    if (previous) assert.ok(previous.distanceTo(sum) < 1e-7, `Non-reversible grip at ${details}`);
    witness.set(t, sum);
  }
}

function outside(a: number, b: number) {
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
}

function testPhone(rig: ReturnType<typeof a.createPhone>) {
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
  for (const [key, set] of Object.entries({ a, b, c })) {
    const left = set.createPaper(await asset(set.paperUrl));
    const right = set.createPhone(await asset(set.phoneUrl));
    try {
      for (const aspect of [390 / 844, 1, 16 / 9]) testPaper(left, aspect);
      testPhone(right);
      console.log(`PASS: hand set ${key.toUpperCase()} clears the cabinet, grips both objects and reverses.`);
    } finally {
      left.dispose();
      right.dispose();
    }
  }
}

void check();
