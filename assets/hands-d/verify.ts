import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Box3, Euler, Group, Matrix4, Mesh, PerspectiveCamera, Triangle, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { handSet } from "@/components/Hands/d/index";
import { createPaperFlex } from "@/components/RecordContact/paper";
import { phonePose } from "@/lib/phoneReveal";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createLetterPose, createReadingGrip, edgeTilt, paperHeight, paperLift, paperWidth } from "@/components/RecordContact/letterPose";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { portraitDesk } from "@/lib/mobileComposition";
import { createWorkstationCameraPath, frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";

const { PAPER: paper, CABINET_SIZE: cabinet } = CONFIG.workstation;
const frame = { screenCenter: new Vector3(0, 0, -.0095), screenWidth: .352, screenFront: 0, supportY: -.2808662 };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function asset(url?: string) {
  assert.ok(url);
  const bytes = new Uint8Array(readFileSync("public" + url));
  return (await loader.parseAsync(bytes.buffer, "")).scene;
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
  const eye = new Vector3();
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
    eye.copy(camera.position);
    page.worldToLocal(eye).multiplyScalar(1000);
    return { matrix: page.matrix, clip, offset: hand.position, eye };
  };
}

const screens = [[320, 568], [390, 844], [820, 1180], [768, 800], [1024, 768], [1440, 900], [844, 390], [3840, 1080]];

function signature(mesh: Mesh) {
  mesh.updateMatrix();
  return [Number(mesh.visible), ...mesh.matrix.elements, ...mesh.morphTargetInfluences!];
}

function checkNormals(mesh: Mesh, t: number) {
  const { attributes, morphAttributes, index } = mesh.geometry;
  const tri = index!.array;
  const points = new Float32Array(attributes.position.count * 3);
  const normals = new Float32Array(points.length);
  const v = new Vector3(), face = new Triangle(), n = new Vector3();
  for (let k = 0; k < attributes.position.count; k++) {
    if (attributes.color.getW(k) < .49) continue;
    mesh.getVertexPosition(k, v).toArray(points, k*3);
    n.fromBufferAttribute(attributes.normal, k);
    for (let i = 0; i < morphAttributes.normal!.length; i++) {
      n.addScaledVector(v.fromBufferAttribute(morphAttributes.normal![i], k), mesh.morphTargetInfluences![i]);
    }
    n.normalize().toArray(normals, k*3);
  }
  let minimum = Infinity;
  for (let k = 0; k < tri.length; k += 3) {
    if (attributes.color.getW(tri[k]) < .49) continue;
    face.a.fromArray(points, tri[k]*3);
    face.b.fromArray(points, tri[k+1]*3);
    face.c.fromArray(points, tri[k+2]*3);
    face.getNormal(n);
    for (let j = k; j < k+3; j++) minimum = Math.min(minimum, n.dot(v.fromArray(normals, tri[j]*3)));
  }
  assert.ok(minimum > 0, `Glove face folded over at ${t}`);
}

function hem(mesh: Mesh) {
  const attr = mesh.geometry.attributes.position;
  const ids = [];
  const v = new Vector3();
  for (let i = 0; i < attr.count; i++) {
    if (v.fromBufferAttribute(attr, i).length() > 640) ids.push(i);
  }
  assert.ok(ids.length);
  return ids;
}

function rise(d: number, curvature: number) {
  return Math.abs(curvature) < 1e-8 ? 0 : (1 - Math.cos(d * curvature)) / curvature;
}

function surface(x: number, y: number, bend: number, curl: number, peel: number) {
  const offset = y - paper.SUPPORT_Y * 1000;
  const slope = paper.BEND_SLOPE;
  const r = Math.max(0, x - paper.SUPPORT_WIDTH*1000 + slope*offset) / Math.hypot(1, slope);
  const u = Math.max(0, x - paper.EDGE_SUPPORT*1000);
  const pitch = paperHeight * 1000 / 32;
  const line = Math.floor(y/pitch) * pitch;
  const b = line - paper.SUPPORT_Y * 1000;
  const twist = curl / (paperHeight * 1000);
  const mix = (y-line) / pitch;
  return rise(r, bend / ((paperWidth-paper.SUPPORT_WIDTH)*1000)) +
    rise(u, peel / ((paperWidth-paper.EDGE_SUPPORT)*1000)) +
    rise(b, twist)*(1-mix) + rise(b+pitch, twist)*mix;
}

async function checkPaper() {
  const source = await asset(handSet.paperUrl);
  const hand = handSet.createPaper(source);
  const mesh = hand.model as Mesh;
  assert.notEqual(source.getObjectByName(mesh.name), mesh);
  const edge = hem(mesh);
  const count = mesh.geometry.attributes.position.count;
  const local = new Float64Array(count*3);
  const room = new Float64Array(count*3);
  const tri = mesh.geometry.index!.array;
  const v = new Vector3(), q = new Vector3();
  const box = new Box3(new Vector3(-cabinet.x/2, -1, -cabinet.z/2), new Vector3(cabinet.x/2, 0, cabinet.z/2));
  const triangle = new Triangle();
  let clearance = Infinity, above = 0, below = 0, print = 0, samples = 0;
  for (const [width, height] of screens) {
    const aspect = width / height;
    const frame = cabinetPose(aspect, height);
    const flex = createPaperFlex();
    const times = [0, paper.REACH_START, .334, .368, .4, paper.TOUCH, .489, .509];
    for (let i = 510; i <= 656; i += 2) times.push(i/1000);
    for (let i = 660; i <= 1000; i += 5) times.push(i/1000);
    const stored = times.map(t => {
      hand.pose(t, aspect);
      assert.equal(mesh.visible, t > paper.REACH_START);
      return signature(mesh);
    });
    let last = 0;
    for (let j = 0; j < times.length*2; j++) {
      const returning = j >= times.length;
      const i = returning ? 2*times.length-j-1 : j;
      const t = times[i];
      hand.pose(t, aspect);
      assert.deepEqual(signature(mesh), stored[i]);
      if (!mesh.visible) continue;
      if (!returning && (width === 390 || width === 1440)) checkNormals(mesh, t);
      const lift = paperLift(t);
      const { bend, curl } = flex(lift, Math.abs(t-last) / paper.MAX_SPEED, false);
      const peel = edgeTilt(t, lift);
      last = t;
      const { matrix, offset, clip } = frame(t, returning ? 1 : t);
      for (const index of edge) {
        mesh.getVertexPosition(index, v).applyMatrix4(mesh.matrix).add(offset).applyMatrix4(clip);
        assert.ok(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 1, `Hem visible at ${t}, ${width}`);
      }
      let top = Infinity, support = Infinity, nearest = Infinity;
      for (let k = 0; k < count; k++) {
        mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrix).add(offset);
        q.copy(v).applyMatrix4(matrix).toArray(room, 3*k);
        nearest = Math.min(nearest, Math.max(Math.abs(q.x)-cabinet.x/2, q.y, Math.abs(q.z)-cabinet.z/2));
        const x = (v.x + paperWidth/2)*1000, y = v.y*1000;
        let z = v.z*1000;
        if (x > -4 && Math.abs(y) < 152 && Math.abs(z) < 36) z -= surface(x, y, bend, curl, peel);
        local[k*3] = x;
        local[k*3+1] = y;
        local[k*3+2] = z;
        if (x < 0 || x > 15 || Math.abs(y - paper.GRIP_Y*1000) > 15) continue;
        if (z > 0 && x < 6 && Math.abs(y - paper.GRIP_Y*1000) < 6) top = Math.min(top, z);
        if (z < 0) support = Math.min(support, -z);
      }
      if (t >= paper.TOUCH) above = Math.max(above, top);
      if (t >= paper.UNDER_EDGE) below = Math.max(below, support);
      clearance = Math.min(clearance, nearest*1000);
      for (let k = 0; k < tri.length; k += 3) {
        const a = tri[k]*3, b = tri[k+1]*3, c = tri[k+2]*3;
        if (nearest < .008 && Math.min(room[a+1],room[b+1],room[c+1]) <= 0 &&
          Math.max(room[a],room[b],room[c]) >= box.min.x) {
          triangle.a.fromArray(room, a);
          triangle.b.fromArray(room, b);
          triangle.c.fromArray(room, c);
          assert.ok(!box.intersectsTriangle(triangle), `Cabinet collision at ${width}, ${t}`);
        }
        if (local[a+2]*local[b+2] > 0 && local[a+2]*local[c+2] > 0) continue;
        for (let e = 0; e < 3; e++) {
          const u = tri[k+e]*3, z = tri[k+(e+1)%3]*3;
          if (local[u+2]*local[z+2] > 0) continue;
          const weight = local[u+2] / (local[u+2] - local[z+2]);
          const x = local[u] + weight*(local[z]-local[u]);
          const y = local[u+1] + weight*(local[z+1]-local[u+1]);
          assert.ok(x < 0 || x > paperWidth*1000 || Math.abs(y) > paperHeight*500, `Sheet collision at ${width}, ${t}`);
        }
      }
      samples++;
    }
    hand.pose(1, aspect);
    mesh.updateMatrix();
    for (const page of [0, 1, 2]) {
      const { eye, offset } = frame(1, 1, page);
      for (let k = 0; k < count; k++) {
        mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrix).add(offset).multiplyScalar(1000);
        if (v.z <= 0 || v.z >= eye.z) continue;
        const x = v.x + (v.x-eye.x)*v.z/(eye.z-v.z) + paperWidth*500;
        const y = v.y + (v.y-eye.y)*v.z/(eye.z-v.z);
        if (x < 0 || Math.abs(y) > paperHeight*500) continue;
        print = Math.max(print, Math.hypot(x - paper.GRIP_INSET*1000, y - paper.GRIP_Y*1000));
      }
    }
  }
  console.log("Paper glove (mm)", { samples, clearance, above, below, print });
  assert.ok(clearance > 0 && above < .65 && below < 1.6 && print < paper.GRIP_PRINT_RADIUS*1000);
  hand.dispose();
}

async function checkPhone() {
  const source = await asset(handSet.phoneUrl);
  const hand = handSet.createPhone(source);
  const other = handSet.createPhone(source);
  const mesh = hand.model as Mesh, clone = other.model as Mesh;
  const initial = signature(clone);
  assert.notEqual(mesh.material, clone.material);
  assert.equal(mesh.geometry, clone.geometry);
  const tri = mesh.geometry.index!.array;
  const count = mesh.geometry.attributes.position.count;
  const positions = new Float64Array(3*count);
  const v = new Vector3();
  const face = new Triangle();
  const frame = new Box3(new Vector3(-37.55, -77, -9.5), new Vector3(37.55, 77, 0));
  const buttons = [[1,22,18], [-1,27,11], [-1,12,11], [-1,44,6]].map(([side,y,h]) =>
    new Box3().setFromCenterAndSize(new Vector3(side*37.6, y, -4.5), new Vector3(1.15,h,2.7)));
  const boxes = [frame, ...buttons];
  const { DISPLAY_HEIGHT, DISPLAY_WIDTH, HIDE_AT } = CONFIG.mobile.PHONE;
  const messages = CONFIG.workstation.MESSAGES;
  const contacts = new Float64Array(4);
  let margin = Infinity, projected = Infinity, samples = 0, contact = 0;
  function sample(t: number, eye?: Vector3, visible?: (x: number, y: number) => boolean) {
    hand.hold(t);
    contacts.fill(Infinity);
    for (let k = 0; k < count; k++) {
      mesh.getVertexPosition(k, v);
      const { x, y, z } = v;
      if (!eye) {
        v.toArray(positions, k*3);
        if (z > -9.4 && Math.abs(y) < 61 && Math.abs(x) > 34 && (x < 0 || y > -16)) {
          const digit = x > 0 ? 0 : y > 9 ? 1 : y > -20 ? 2 : 3;
          for (const box of boxes) contacts[digit] = Math.min(contacts[digit], box.distanceToPoint(v));
        }
      }
      if (z <= -.19) continue;
      if (Math.abs(y) < DISPLAY_HEIGHT/2) margin = Math.min(margin, Math.abs(x) - DISPLAY_WIDTH/2);
      if (eye && eye.z > z) {
        const sx = x + (x-eye.x)*z/(eye.z-z);
        const sy = y + (y-eye.y)*z/(eye.z-z);
        if (Math.abs(sy) < DISPLAY_HEIGHT/2 && (!visible || visible(sx, sy))) {
          projected = Math.min(projected, Math.abs(sx)-DISPLAY_WIDTH/2);
        }
      }
    }
    samples++;
    if (eye) return;
    checkNormals(mesh, t);
    contact = Math.max(contact, ...contacts);
    for (let k = 0; k < tri.length; k += 3) {
      const a = tri[k]*3, b = tri[k+1]*3, c = tri[k+2]*3;
      if (Math.max(positions[a+2], positions[b+2], positions[c+2]) < -9.5) continue;
      if (Math.min(positions[a], positions[b], positions[c]) > 38.2) continue;
      if (Math.max(positions[a], positions[b], positions[c]) < -38.2) continue;
      face.a.fromArray(positions, a);
      face.b.fromArray(positions, b);
      face.c.fromArray(positions, c);
      for (const box of boxes) assert.ok(!box.intersectsTriangle(face), `Phone collision at ${t}`);
    }
  }
  for (let i = 0; i <= 160; i++) sample(i/160);
  const slope = 2*Math.tan(CONFIG.scene.CAMERA_FOV*Math.PI/360);
  for (let i = 0; i <= 96; i++) {
    const t = i/96;
    for (const aspect of [390/844, 820/1180, .96]) {
      const p = phonePose(t*HIDE_AT, aspect, CONFIG.scene.CAMERA_FOV);
      const rotation = new Matrix4().makeRotationFromEuler(new Euler(p.pitch, p.yaw, p.roll, "ZXY"));
      const eye = new Vector3(-p.x, -p.y, p.distance).applyMatrix4(rotation.clone().invert());
      const point = new Vector3();
      sample(1 - .82*p.show, eye, (x, y) => {
        point.set(x,y,0).applyMatrix4(rotation);
        const half = .5*p.height*(1-point.z/p.distance);
        return Math.abs(point.x + p.x) <= half*aspect && Math.abs(point.y + p.y) <= half;
      });
    }
    for (const [view, height] of [
      [messages, messages.VIEWPORT_HEIGHT],
      [messages.MOBILE, messages.MOBILE.VIEWPORT_HEIGHT],
      [messages.MOBILE, messages.MOBILE.LANDSCAPE_HEIGHT],
    ] as const) {
      const angles = new Euler(view.PITCH - t*.48, view.YAW + t*.23, view.ROLL - t*.37, "ZXY");
      const eye = new Vector3(0, 0, DISPLAY_HEIGHT/(slope*height));
      sample(messages.GRIP + .32*t, eye.applyMatrix4(new Matrix4().makeRotationFromEuler(angles).invert()));
    }
  }
  for (const t of [.18, messages.GRIP, messages.GRIP + .32, 1]) {
    hand.hold(t);
    const expected = signature(mesh);
    hand.hold(1);
    hand.hold(0);
    hand.hold(t);
    assert.deepEqual(signature(mesh), expected);
  }
  assert.deepEqual(signature(clone), initial);
  console.log("Phone glove (mm)", { samples, margin, projected, contact });
  assert.ok(margin > 0 && projected > 0 && contact < 1.25);
  hand.dispose();
  other.dispose();
}

void Promise.all([checkPaper(), checkPhone()]);
