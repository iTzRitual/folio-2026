import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Group, MathUtils, Matrix4, Mesh, PerspectiveCamera, Texture, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createLandscapePhone, createPaper, createPhone } from "@/components/Hands/grip";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createFingerContact } from "@/components/RecordContact/fingerContact";
import { createPaperSurface } from "@/components/RecordContact/paper";
import { turnPreviews } from "@/app/lab/messages/paperTurn";
import { createLetterPose, createReadingGrip, paperHeight, paperLift, paperProgress, paperWidth } from "@/components/RecordContact/letterPose";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { portraitDesk } from "@/lib/mobileComposition";
import { createWorkstationCameraPath, frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";

const { PAPER: paper, CABINET_SIZE: cabinet } = CONFIG.workstation;
const frame = { screenCenter: new Vector3(0, 0, -.0095), screenWidth: .352, screenFront: 0, supportY: -.2808662 };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function asset(url: string) {
  const bytes = new Uint8Array(readFileSync("public" + url.split("?")[0]));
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

function testPageTurns() {
  const stock = new Texture(), ink = new Texture();
  const surface = createPaperSurface(stock, ink);
  const stack = new Group();
  const page = (index: number) => ({ dataset: { cvPage: String(index) } as DOMStringMap }) as HTMLImageElement;
  const second = page(1), third = page(2);
  for (const create of Object.values(turnPreviews)) {
    const turn = create(stock, ink);
    const advance = (target: HTMLImageElement | null, ready = true, height = 900) =>
      turn.advance(stack, surface, target, 1 / 60, ready, height);
    const atRest = () => {
      assert.equal(stack.position.lengthSq(), 0);
      assert.equal(stack.quaternion.w, 1);
      assert.ok(!turn.leaf?.visible);
    };
    assert.equal(advance(null), false);
    for (const height of [360, 900]) {
      let forward: number[][] | undefined;
      for (const target of [second, third, null]) {
        const path: number[][] = [];
        assert.ok(advance(target, true, height));
        let travel = 0, frames = 1;
        while (advance(target, true, height)) {
          path.push([...stack.position.toArray(), ...stack.quaternion.toArray(), turn.grip]);
          travel = Math.max(travel, Math.abs(stack.rotation.z));
          assert.ok(turn.grip >= paper.HAND.SUPPORT && turn.grip <= 1);
          assert.ok(++frames <= 36);
        }
        if (create === turnPreviews.flick) {
          forward ??= path;
          assert.deepEqual(path, forward);
        }
        assert.ok(travel > .03 && frames >= 20);
        atRest();
      }
    }
    for (let i = 0; i < 8; i++) advance(second);
    if (create === turnPreviews.flick) {
      const prep = stack.rotation.z;
      assert.ok(advance(null));
      assert.ok(stack.rotation.z < prep);
      for (let i = 0; i < 18; i++) advance(null);
    }
    for (let i = 0; i < 12; i++) advance(null);
    atRest();
    for (const target of [second, third, null, third, second]) advance(target);
    for (let i = 0; i < 60; i++) advance(second);
    atRest();
    assert.equal(advance(page(1)), false);
    assert.ok(advance(third));
    assert.equal(advance(third, false), false);
    assert.equal(advance(third), false);
    atRest();
    turn.dispose();
  }
  surface.dispose();
  stock.dispose();
  ink.dispose();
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
  const positions = new Float64Array(rig.model.geometry.attributes.position.count * 3);
  const triangles = rig.model.geometry.index!.array;
  const samples = [.31, .36, .41, paper.TOUCH, .482, .495, paper.DRAG_END,
    ...Array.from({ length: 30 }, (_, i) => .35 + i * .005),
    ...Array.from({ length: 54 }, (_, i) => .5 + i * .004),
    paper.UNDER_EDGE, paper.LIFT_START, .71, .735, .768, .81, .842, .885, .93, .97, 1];
  samples.sort((x, y) => x - y);
  const witness = new Map<number, Vector3>();
  const sequence = [...samples, 1, .842, .71, .58, .54, .41, 1];
  for (const [t, index] of [...sequence.map(t => [t, 0]), [1, 1], [1, 2]]) {
    const { matrix, offset } = cabinetMatrix(t, t, index);
    rig.pose(t, aspect);
    let above = Infinity, below = Infinity, clearance = Infinity, extent = 0;
    const sum = new Vector3();
    let cursor = 0;
    vertices(v => {
      sum.add(v);
      v.add(offset);
      v.toArray(positions, cursor);
      cursor += 3;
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
    for (let i = 0; i < triangles.length; i++) {
      const a = triangles[i] * 3;
      const b = triangles[i % 3 === 2 ? i - 2 : i + 1] * 3;
      const za = positions[a + 2], zb = positions[b + 2];
      if ((za < 0) === (zb < 0)) continue;
      const ratio = za / (za - zb);
      const x = MathUtils.lerp(positions[a], positions[b], ratio);
      const y = MathUtils.lerp(positions[a + 1], positions[b + 1], ratio);
      assert.ok(Math.abs(x) > paperWidth / 2 || Math.abs(y) > paperHeight / 2, `Mesh edge cuts through the sheet at ${details}`);
    }
    assert.ok(clearance > 0, `Hand intersects the cabinet at ${details} by ${-1000 * clearance} mm`);
    if (t >= paper.TOUCH) assert.ok(above < .00065, `Thumb loses the page at ${details} by ${1000 * above} mm`);
    if (t >= paper.LIFT_START) assert.ok(below < .0016, `Missing support under the page at ${details} by ${1000 * below} mm`);
    if (t >= paper.LIFT_END) assert.ok(extent > .003 && extent < .014, `Thumb misses the margin at ${details}`);
    const previous = witness.get(t);
    if (previous) assert.ok(previous.distanceTo(sum) < 1e-7, `Non-reversible grip at ${details}`);
    witness.set(t, sum);
  }
}

const cuffRim = [23950, 23910, 23870, 23830];
const forearm = [26510, 26470, 26430, 26390];

function centerOf(mesh: Mesh, indices: number[]) {
  const point = new Vector3();
  const sum = new Vector3();
  for (const index of indices) sum.add(mesh.getVertexPosition(index, point));
  return sum.divideScalar(indices.length);
}

function testPickupFraming(rig: ReturnType<typeof createPaper>) {
  const corner = new Vector3();
  for (const [width, height] of [[320, 960], [360, 915], [390, 844], [768, 1024], [1024, 1024], [1280, 960], [1440, 900], [1920, 1080], [2560, 1080], [3840, 1080]]) {
    const aspect = width / height;
    const pose = cabinetPose(aspect, height);
    for (let frame = 0; frame <= 60; frame++) {
      const t = MathUtils.lerp(paper.TOUCH, paper.LIFT_START, frame / 60);
      const { clip } = pose(t);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        corner.set(x * paperWidth / 2, y * paperHeight / 2, 0).applyMatrix4(clip);
        assert.ok(Math.max(Math.abs(corner.x), Math.abs(corner.y)) < .93, `Paper clipped at ${width}×${height}, t=${t}`);
      }
      rig.pose(t, aspect);
      rig.model.updateMatrix();
      const wrist = centerOf(rig.model, cuffRim).applyMatrix4(rig.model.matrix).applyMatrix4(clip);
      assert.ok(Math.abs(wrist.x) < 1 && Math.abs(wrist.y) < 1, `Wrist clipped at ${width}×${height}, t=${t}`);
    }
  }
}

function testPhoneHandoff(rig: ReturnType<typeof createPaper>) {
  const { PAPER_DOWN, REACH_SECONDS } = CONFIG.workstation.MESSAGES.MOBILE;
  const vertices = sample(rig.model);
  const tip = new Vector3();
  const previous = new Vector3();
  assert.equal(paperProgress(1, 0), 1);
  assert.equal(paperProgress(1, 1), paper.REACH_START);
  assert.equal(paperProgress(0, 1), 0);
  for (const [width, height] of [[320, 960], [390, 844], [375, 667], [768, 1024], [768, 790], [930, 800], [667, 375], [844, 390], [930, 360]]) {
    const aspect = width / height;
    const pose = cabinetPose(aspect, height);
    for (let frame = 0; frame <= Math.ceil(PAPER_DOWN * REACH_SECONDS * 30); frame++) {
      const time = Math.max(0, PAPER_DOWN - frame / (30 * REACH_SECONDS));
      const t = paperProgress(1, time);
      const { clip, offset } = pose(t, 1);
      rig.pose(t, aspect, 1);
      rig.model.updateMatrix();
      rig.model.getVertexPosition(11302, tip).applyMatrix4(rig.model.matrix).add(offset).applyMatrix4(clip);
      if (!frame) {
        vertices(point => {
          point.add(offset).applyMatrix4(clip);
          assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1, `Hand pops into view at ${width}×${height}`);
        });
      } else {
        const distance = Math.hypot((tip.x - previous.x) * aspect, tip.y - previous.y) / 2;
        assert.ok(distance < (aspect < .6 ? .16 : .21), `Finger jumps ${distance} screen heights at ${width}×${height}, t=${t}`);
      }
      previous.copy(tip);
    }
  }
}

function testArticulation(rig: ReturnType<typeof createPaper>) {
  const mesh = rig.model;
  const joints = [
    [[18279, 9680], [14674, 20242], [21591, 21041]],
    [[17386, 13756], [19945, 15745], [18707, 19146]],
    [[13209, 6967], [12939, 10341], [11369, 13855]],
    [[5126, 4145], [6846, 8146], [7521, 8615]],
    [[1733, 1994], [983, 1070], [408, 667]],
  ];
  function bends(t: number) {
    rig.pose(t, 16 / 9);
    return joints.map(([base, middle, end]) => {
      const pivot = centerOf(mesh, middle);
      const incoming = pivot.clone().sub(centerOf(mesh, base));
      return MathUtils.radToDeg(incoming.angleTo(centerOf(mesh, end).sub(pivot)));
    });
  }
  const spread = bends(paper.HAND.SPREAD);
  const press = bends(paper.TOUCH);
  const load = bends(paper.HAND.LOAD);
  const draw = bends(paper.DRAG_END);
  const sweep = bends(paper.HAND.SWEEP);
  const hook = bends(paper.HAND.HOOK);
  const pinch = bends(paper.UNDER_EDGE);
  const support = bends(paper.HAND.SUPPORT);
  assert.ok(spread[1] < 14 && spread.slice(2).every(angle => angle < 30), "Fingers curl too early during reach");
  assert.ok(load[1] - press[1] > 16 && Math.abs(load[2] - press[2]) < 2, "Index should load before middle");
  assert.ok(draw[2] - load[2] > 16, "Middle finger stays rigid during the pull");
  assert.ok(draw[0] - hook[0] > 18, "Thumb fails to oppose the index at the edge");
  assert.ok(sweep[2] - sweep[1] > 20 && sweep[3] - sweep[2] > 12, "Fingers must tuck in sequence as the index releases");
  assert.ok(pinch[3] - support[3] > 4 && pinch[4] - support[4] > 12, "Ring and little finger stay rigid during lift");
  for (let i = 1; i < joints.length; i++) {
    assert.ok(hook[i] - spread[i] > 25, `Finger ${i} fails to curl under the page`);
  }
}

function testFingertips(rig: ReturnType<typeof createPaper>) {
  const mesh = rig.model;
  const pads = [22624, 18929, 11302, 7257, 252];
  const shadow = createFingerContact();
  const anchor = new Vector3();
  const middleKnuckle = [13209, 6967];
  const previous = new Vector3();
  for (const aspect of [390 / 844, 16 / 9]) {
    const pose = cabinetPose(aspect, aspect < 1 ? 844 : 720);
    for (const swap of [false, true]) {
      const points = pads.map(() => new Vector3());
      const contacts = pads.map(() => new Vector3());
      for (let frame = Math.round(paper.HAND.RELAXED * 1000); frame <= paper.SETTLE_AT * 1000; frame++) {
        const t = frame / 1000;
        rig.pose(t, aspect, swap ? 1 : t);
        shadow.project(mesh, t);
        if (t >= paper.TOUCH && t <= paper.DRAG_END) assert.equal(shadow.uniforms.contact.value, 1);
        if (t >= paper.UNDER_EDGE) assert.equal(shadow.uniforms.contact.value, 0);
        mesh.updateMatrix();
        const wrist = centerOf(mesh, cuffRim);
        const arm = centerOf(mesh, forearm);
        const palm = centerOf(mesh, middleKnuckle);
        const angle = MathUtils.radToDeg(palm.sub(wrist).angleTo(wrist.clone().sub(arm)));
        assert.ok(angle < 25, `Wrist bends ${angle} degrees at ${t}`);
        if (aspect < 1 && t >= paper.TOUCH && t <= .81) {
          const { clip, offset } = pose(t, swap ? 1 : t);
          arm.applyMatrix4(mesh.matrix).add(offset).applyMatrix4(clip);
          wrist.applyMatrix4(mesh.matrix).add(offset).applyMatrix4(clip);
          assert.ok(arm.y < wrist.y - .1 && arm.x < -.45, `Mobile forearm enters from the center at ${t} swap=${swap}`);
        }
        for (const [i, id] of pads.entries()) {
          previous.copy(points[i]);
          const p = mesh.getVertexPosition(id, points[i]).applyMatrix4(mesh.matrix);
          if (shadow.uniforms.contact.value > 0) assert.ok(p.equals(shadow.uniforms.fingertips.value[i]), `Detached fingertip shadow ${i} at ${t}`);
          if (t > paper.TOUCH) assert.ok(previous.distanceTo(p) < .006, `Jump at fingertip ${i}, t=${t}`);
          if (t === paper.TOUCH) {
            contacts[i].copy(p);
            if (i === 1 || i === 2) assert.ok(p.x + paperWidth / 2 > (swap ? .015 : .03), "Fingertips barely reach the left margin");
          }
          if (t < paper.TOUCH || t > paper.DRAG_END || i > 2) continue;
          assert.ok(p.x > -paperWidth / 2 && p.z > 0 && p.z < .0006, `Pad ${i} loses contact at ${t}`);
          assert.ok(p.distanceTo(contacts[i]) < .002, `Pad ${i} slips at ${t}`);
        }
        if (t === paper.UNDER_EDGE) {
          mesh.getVertexPosition(18899, anchor).applyMatrix4(mesh.matrix);
          assert.ok(anchor.x > -paperWidth / 2 && anchor.z < 0 && anchor.z > -.001, "Index must support the edge before lift");
        }
      }
    }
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
  const samples = [
    ...Array.from({ length: 28 }, (_, i) => MathUtils.lerp(paper.HAND.RELAXED, paper.PINCH_START, i / 28)),
    ...Array.from({ length: 49 }, (_, i) => MathUtils.lerp(paper.PINCH_START, paper.SETTLE_AT, i / 48)),
  ];
  for (const t of samples) {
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
        rig.pose(t, aspect, swap ? 1 : t);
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

function testPhone(rig: ReturnType<typeof createPhone | typeof createLandscapePhone>, wide = false) {
  assert.ok(rig.model.isMesh && !rig.model.children.length);
  const vertices = sample(rig.model);
  const { DISPLAY_WIDTH, DISPLAY_HEIGHT } = CONFIG.mobile.PHONE;
  const buttons = [[1, 22, 18], [-1, 27, 11], [-1, 12, 11], [-1, 44, 6]];
  const settled = CONFIG.workstation.MESSAGES.GRIP;
  const witness = new Map<number, Vector3>();
  for (const t of [0, .18, settled, .58, settled + .32, .9, 1, .58, .18, 1, settled]) {
    rig.hold(t);
    let right = Infinity, left = Infinity, gap = Infinity, overlap = 0;
    let under = Infinity, back = Infinity, wrist = false;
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
      if (wide) {
        assert.ok(y > -74, "No second hand on the left edge");
        if (z > -9.4 && y > 74 && Math.abs(x) < 34) right = Math.min(right, d);
        if (y < 55 && x > 37.67 && z > -9.42) under = Math.min(under, d);
        if (y < 50 && Math.abs(x) < 34 && z < -9.42) back = Math.min(back, d);
        if (x > 85 && y > 95) wrist = true;
      } else if (z > -9.4 && Math.abs(y) < 65) {
        if (x > 34) right = Math.min(right, d);
        if (x < -34) left = Math.min(left, d);
      }
    });
    assert.ok(gap > 0, `Phone collision at ${t} by ${-gap} mm`);
    assert.equal(overlap, 0, `Hand obscures the display at ${t}`);
    if (wide) {
      assert.ok(wrist, "The wrist enters from the lower right");
      assert.ok(Math.max(right, under, back) < 1, `Missing thumb, bottom or back support at ${t}: ${right}, ${under}, ${back}`);
    } else assert.ok(Math.max(left, right) < 1, `Hand loses contact with the phone at ${t}`);
    const previous = witness.get(t);
    if (previous) assert.ok(previous.distanceTo(sum) < 1e-7, `Non-reversible phone pose at ${t}`);
    witness.set(t, sum);
  }
}

async function check() {
  testReadingGrip();
  testPageTurns();
  const left = createPaper(await asset(paper.HAND_URL));
  const source = await asset(CONFIG.mobile.PHONE.MODEL_URL);
  const right = createPhone(source);
  const wide = createLandscapePhone(source);
  try {
    assert.deepEqual(left.model.morphTargetDictionary, {
      Reach: 0, Spread: 1, Press: 2, Load: 3, Draw: 4, Release: 5, Sweep: 6,
      Turn: 7, Hook: 8, Insert: 9, Pinch: 10, Support: 11, Read: 12,
    });
    assert.equal(right.model.morphTargetInfluences?.length, 1);
    for (const aspect of [390 / 844, 1, 16 / 9]) testPaper(left, aspect);
    testArticulation(left);
    testPickupFraming(left);
    testPhoneHandoff(left);
    testFingertips(left);
    testCuff(left);
    testSleeve(left);
    testPhone(wide, true);
    testPhone(right);
    console.log("PASS: articulated fingertips slide and regrip the sheet, the right hand supports both phone orientations and reverses without clipping.");
  } finally {
    left.dispose();
    wide.dispose();
    right.dispose();
  }
}

void check();
