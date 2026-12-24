import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Box3, Euler, Group, Matrix4, Mesh, PerspectiveCamera, Triangle, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { handSet } from "@/components/Hands/c/index";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createLetterPose, createReadingGrip, edgeTilt, paperLift, paperWidth } from "@/components/RecordContact/letterPose";
import { createPaperFlex } from "@/components/RecordContact/paper";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { portraitDesk } from "@/lib/mobileComposition";
import { phonePose } from "@/lib/phoneReveal";
import { createWorkstationCameraPath, frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";

const W = CONFIG.workstation;
const P = W.PAPER;
const frames = [[1440, 900], [390, 844], [820, 1180], [1024, 768], [2560, 1080], [844, 390]];
const crt = { screenCenter: new Vector3(0, 0, -.0095), screenWidth: .352, screenFront: 0, supportY: -.2808662 };

async function load(url: string) {
  const data = readFileSync("public" + url);
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "")).scene;
}

function view(width: number, height: number) {
  const aspect = width / height;
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  const portrait = portraitDesk(width, height);
  const span = 2 * CONFIG.scene.CAMERA_REST_Z * Math.tan(camera.fov * Math.PI / 360);
  const size = span * Math.max(aspect, (1 + W.BROWSER_CHROME_HEIGHT_MULT) * W.PLANE_ASPECT);
  const scale = size / crt.screenWidth;
  const path = createWorkstationCameraPath(crt, DEBUG_DEFAULTS, size, aspect);
  const w = DEBUG_DEFAULTS.workstation;
  const cabinet = w.cabinetPosition;
  const room = new Group();
  room.matrixAutoUpdate = false;
  room.matrix.makeTranslation(0, 0, W.PLANE_Z)
    .multiply(new Matrix4().makeScale(scale, scale, scale))
    .multiply(workstationToScreen(crt, portrait ? { ...w, monitorYaw: 0 } : w))
    .multiply(new Matrix4().makeTranslation(cabinet.x, cabinet.y + crt.supportY + w.deskPosition.y, cabinet.z));
  const page = new Group(), holder = new Group(), shadow = new Mesh();
  room.add(page);
  page.add(holder);
  room.updateMatrixWorld(true);
  const journey = createRecordJourney(false);
  const contact = journey.contact!;
  const place = createLetterPose();
  const focus = new Vector3();
  return (progress: number) => {
    if (portrait) frameMobileMonitor(camera, focus, size, 1);
    else path.sample(DEBUG_DEFAULTS.sceneFraming.maxZoomOut, camera.position, focus);
    camera.lookAt(focus);
    contact.progress = progress;
    contact.seek(progress);
    journey.frame(camera, crt, DEBUG_DEFAULTS, size, portrait, 0);
    camera.updateMatrixWorld();
    place(page, holder, shadow, camera, width, height, progress, paperLift(progress), contact.getFraming());
    page.updateMatrixWorld(true);
    return { camera, page };
  };
}

function snapshot(model: Object3D) {
  model.updateMatrix();
  const mesh = model.getObjectByName("Skin") as Mesh;
  return [Number(model.visible), ...model.matrix.elements, ...mesh.morphTargetInfluences!];
}

function arc(length: number, curvature: number) {
  return Math.abs(curvature) < 1e-8 ? 0 : (1 - Math.cos(length * curvature)) / curvature;
}

function bends(y: number, curl: number) {
  if (!curl) return 0;
  const gap = 297 / 32;
  const y0 = gap * Math.floor(y / gap);
  const f = curl / 297;
  return ((1 - Math.cos(f * (y0 - P.SUPPORT_Y * 1000))) * (1 - (y - y0) / gap) +
    (1 - Math.cos(f * (y0 + gap - P.SUPPORT_Y * 1000))) * ((y - y0) / gap)) / f;
}

async function checkPaper() {
  const source = await load(handSet.paperUrl!);
  const hand = handSet.createPaper(source);
  const { model } = hand;
  const parts = model.children as Mesh[];
  assert.equal(parts.length, 2);
  assert.notEqual(parts[0].material, (source.children[0] as Mesh).material);
  const q = new Vector3();
  const offset = new Vector3();
  const readingGrip = createReadingGrip();
  const positions = new Float64Array(3 * Math.max(...parts.map(m => m.geometry.attributes.position.count)));
  const checks = [0, .295, .37, .435, .495, .55, .609, .656, .689, .845, .99, 1];
  let cross = 0, clearance = Infinity, contact = 0, back = 0, print = 0, samples = 0;
  for (const [w, h] of frames) {
    const aspect = w / h;
    const frame = view(w, h);
    const flex = createPaperFlex();
    const poses = checks.map(t => {
      hand.pose(t, aspect);
      assert.equal(model.visible, t > P.REACH_START);
      return snapshot(model);
    });
    for (const i of [1, 8, 3, 5, 2, 10, 4, 11, 0, 6, 9, 7]) {
      hand.pose(checks[i], aspect);
      assert.deepEqual(snapshot(model), poses[i]);
    }
    const route: number[] = [];
    for (let j = 296; j <= 1000; j += 2) {
      route.push(j / 1000);
      if (j >= 532 && j < 554 && (w === 390 || w === 1440)) {
        for (let k = 1; k < 40; k++) route.push((20*j + k) / 20000);
      }
    }
    route.push(...Array.from({ length: 61 }, (_, i) => 1 - .0115 * i));
    let previous = route[0];
    for (const t of route) {
      const { camera, page } = frame(t);
      const lift = paperLift(t);
      const { curl, bend } = flex(lift, Math.abs(t - previous) / P.MAX_SPEED, false);
      previous = t;
      const peel = edgeTilt(t, lift);
      hand.pose(t, aspect);
      readingGrip(offset, aspect, lift, 0, 0, true);
      model.updateMatrix();
      const eye = page.worldToLocal(camera.position.clone()).multiplyScalar(1000);
      const m = page.matrix.elements;
      let gap = Infinity, support = Infinity;
      for (const mesh of parts) {
        const a = mesh.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          mesh.getVertexPosition(i, q).applyMatrix4(model.matrix).add(offset).multiplyScalar(1000);
          const { x, y, z } = q;
          const rx = x*m[0] + y*m[4] + z*m[8] + m[12]*1000;
          const ry = x*m[1] + y*m[5] + z*m[9] + m[13]*1000;
          const rz = x*m[2] + y*m[6] + z*m[10] + m[14]*1000;
          const distance = Math.max(Math.abs(rx) - W.CABINET_SIZE.x*500, ry, Math.abs(rz) - W.CABINET_SIZE.z*500);
          clearance = Math.min(clearance, distance);
          const inset = x + paperWidth * 500;
          let surface = z;
          if (inset > -4 && Math.abs(y) < 149 && Math.abs(z) < 30) {
            const free = Math.max(0, inset - P.EDGE_SUPPORT * 1000);
            const reach = Math.max(0, inset - P.SUPPORT_WIDTH*1000 + P.BEND_SLOPE*(y-P.SUPPORT_Y*1000)) / Math.hypot(1, P.BEND_SLOPE);
            surface -= bends(y, curl) + arc(free, peel / (1000 * (paperWidth - P.EDGE_SUPPORT)))
              + arc(reach, bend / (1000 * (paperWidth - P.SUPPORT_WIDTH)));
          }
          positions[3*i] = inset;
          positions[3*i+1] = y;
          positions[3*i+2] = surface;
          if (inset >= 0 && inset < 6 && Math.abs(y - P.GRIP_Y * 1000) < 6 && surface >= 0) gap = Math.min(gap, surface);
          if (inset >= 0 && Math.abs(y - P.GRIP_Y * 1000) < 14 && surface < 0) support = Math.min(support, -surface);
          if (t >= P.LIFT_END && z >= 0) {
            const u = x + (x-eye.x)*z/(eye.z-z) + 105;
            const v = y + (y-eye.y)*z/(eye.z-z);
            if (u >= 0 && Math.abs(v) < 148.5) print = Math.max(print, Math.hypot(u - P.GRIP_INSET*1000, v - P.GRIP_Y*1000));
          }
        }
        const idx = mesh.geometry.index!.array;
        for (let i = 0; i < idx.length; i += 3) {
          const a = idx[i]*3, b = idx[i+1]*3, c = idx[i+2]*3;
          const za = positions[a+2], zb = positions[b+2], zc = positions[c+2];
          if (za * zb > 0 && za * zc > 0) continue;
          for (const [u, v] of [[a, b], [a, c], [b, c]]) {
            if (positions[u+2]*positions[v+2] >= 0) continue;
            const f = positions[u+2]/(positions[u+2]-positions[v+2]);
            const x = positions[u] + (positions[v]-positions[u])*f;
            const y = positions[u+1]+(positions[v+1]-positions[u+1])*f;
            if (x >= 0 && x < 210 && Math.abs(y) < 148.5) {
              if (cross++ < 3) console.log("paper", w, t, x, y, mesh.name, curl);
            }
          }
        }
      }
      if (t >= P.TOUCH) contact = Math.max(contact, gap);
      if (t >= P.UNDER_EDGE) back = Math.max(back, support);
      samples++;
    }
  }
  hand.dispose();
  console.log("paper", { samples, cross, clearance, contact, back, print });
  assert.equal(cross, 0);
  assert(clearance > 0);
  assert(back < 1.5);
  assert(contact < .6);
  assert(print < P.GRIP_PRINT_RADIUS * 1000);
}

async function checkPhone() {
  const source = await load(handSet.phoneUrl!);
  const hand = handSet.createPhone(source);
  const clone = handSet.createPhone(source);
  const initial = snapshot(clone.model);
  const meshes = hand.model.children as Mesh[];
  const p = new Vector3();
  const tri = new Triangle();
  const boxes = [new Box3(new Vector3(-37.55, -77, -9.5), new Vector3(37.55, 77, 0))];
  for (const [s, y, h] of [[1,22,18], [-1,27,11], [-1,12,11], [-1,44,6]]) {
    boxes.push(new Box3().setFromCenterAndSize(new Vector3(s*37.6, y, -4.5), new Vector3(1.15, h, 2.7)));
  }
  const positions = new Float64Array(3 * Math.max(...meshes.map(m => m.geometry.attributes.position.count)));
  let cross = 0, margin = Infinity, projected = Infinity, samples = 0, gap = 0;
  const pads = new Float64Array(5);
  function check(t: number, eye?: Vector3, visible?: (x: number, y: number) => boolean) {
    hand.hold(t);
    pads.fill(Infinity);
    for (const mesh of meshes) {
      const attr = mesh.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        mesh.getVertexPosition(i, p);
        p.toArray(positions, 3*i);
        const { x, y, z } = p;
        if (!eye && Math.abs(x) > 31 && z > -12) {
          const digit = x > 0 ? 0 : y > 9 ? 1 : y > -13 ? 2 : y > -34 ? 3 : 4;
          for (const box of boxes) pads[digit] = Math.min(pads[digit], box.distanceToPoint(p));
        }
        if (z >= 0 && Math.abs(y) < 74.5) {
          margin = Math.min(margin, Math.abs(x)-34.5);
          if (eye && eye.z > z) {
            const sx = x + (x-eye.x)*z/(eye.z-z);
            const sy = y + (y-eye.y)*z/(eye.z-z);
            if (Math.abs(sy) < 74.5 && (!visible || visible(sx, sy))) projected = Math.min(projected, Math.abs(sx)-34.5);
          }
        }
      }
      if (eye) continue;
      const idx = mesh.geometry.index!.array;
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i]*3, b = idx[i+1]*3, c = idx[i+2]*3;
        if (positions[a+2] < -9.5 && positions[b+2] < -9.5 && positions[c+2] < -9.5) continue;
        if (positions[a] > 38.2 && positions[b] > 38.2 && positions[c] > 38.2) continue;
        if (positions[a] < -38.2 && positions[b] < -38.2 && positions[c] < -38.2) continue;
        tri.a.fromArray(positions, a);
        tri.b.fromArray(positions, b);
        tri.c.fromArray(positions, c);
        for (const box of boxes) if (box.intersectsTriangle(tri)) {
          if (cross++ < 4) console.log("phone", t, box, tri);
        }
      }
    }
    if (!eye) gap = Math.max(gap, ...pads);
    samples++;
  }
  for (let i = 0; i <= 200; i++) check(i / 200);
  for (let i = 0; i <= 100; i++) {
    const u = i/100;
    for (const ratio of [.462, .76]) {
      const v = phonePose(u * CONFIG.mobile.PHONE.HIDE_AT, ratio, CONFIG.scene.CAMERA_FOV);
      const rotation = new Matrix4().makeRotationFromEuler(new Euler(v.pitch, v.yaw, v.roll, "ZXY"));
      const eye = new Vector3(-v.x, -v.y, v.distance).applyMatrix4(rotation.clone().invert());
      const point = new Vector3();
      check(1 - .82 * v.show, eye, (x, y) => {
        point.set(x, y, 0).applyMatrix4(rotation);
        const scale = v.height * (1 - point.z / v.distance) / 2;
        return Math.abs(point.x + v.x) <= scale * ratio && Math.abs(point.y + v.y) <= scale;
      });
    }
    for (const framing of [W.MESSAGES, W.MESSAGES.MOBILE]) {
      const rot = new Euler(framing.PITCH - u*.48, framing.YAW + u*.23, framing.ROLL - u*.37, "ZXY");
      const eye = new Vector3(0, 0, 149/(2*Math.tan(CONFIG.scene.CAMERA_FOV*Math.PI/360)*framing.VIEWPORT_HEIGHT));
      check(W.MESSAGES.GRIP + u*.32, eye.applyMatrix4(new Matrix4().makeRotationFromEuler(rot).invert()));
    }
  }
  for (const amount of [.405, .725, .18]) {
    hand.hold(amount);
    const pose = snapshot(hand.model);
    hand.hold(0);
    hand.hold(1);
    hand.hold(amount);
    assert.deepEqual(snapshot(hand.model), pose);
  }
  assert.deepEqual(snapshot(clone.model), initial);
  hand.dispose();
  clone.dispose();
  console.log("phone", { samples, cross, gap, margin, projected });
  assert(gap < 1.25);
  assert.equal(cross, 0);
  assert(margin > 0 && projected > 0);
}

Promise.all([checkPhone(), checkPaper()]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
