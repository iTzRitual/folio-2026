import assert from "node:assert/strict";
import { Group, Matrix4, Mesh, PerspectiveCamera, Vector3, Vector4 } from "three";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { LoopView } from "@/components/Workstation/LoopView";
import { DRIFT_VARIANTS, LOOP_VARIANTS, LOOP_VIEWPORTS, loopFamily, loopFromId, loopProgress, loopScrollDelta, scrollTimeline, wrapScroll } from "@/lib/scrollLoop";
import { driftInkMask, driftPhase, setDriftFront } from "@/components/RecordContact/drift";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { createLetterPose, paperLift, paperEdgeX, paperWidth } from "@/components/RecordContact/letterPose";
import { DEFAULT_RECORD_FRAME } from "@/config/recordFrame";
import { fingerClosure, shapeGrip } from "@/components/RecordContact/letterGrip";
import { frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";
import { createPaperFlex } from "@/components/RecordContact/paper";
import { createActionMotion } from "@/components/RecordContact/actions";

assert.equal(new Set(LOOP_VARIANTS).size, 7);
assert.equal(CONFIG.scrollLoop.DEFAULT, "drift");
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, `${x} ≠ ${y}`);

const peaks = [30, 60, 120].map(fps => {
  const flex = createPaperFlex();
  const sample = (progress: number) => ({ ...flex(paperLift(progress), 1 / fps, false) });
  const raise = Array.from({ length: fps / 2 + 1 }, (_, i) => sample(.65 + .7 * i / fps));
  const rest = Array.from({ length: fps }, () => sample(1));
  const peak = Math.min(...raise.map(frame => frame.bend));
  assert.ok(peak < -.5 && peak >= -CONFIG.workstation.PAPER.MAX_BEND);
  assert.ok(raise.some(frame => frame.curl > .1));
  assert.ok(rest.some(frame => frame.bend > 0), "The free edge follows through as the grip stops");
  assert.ok(rest.every((frame, i) => !i || frame.flat >= rest[i - 1].flat), "The sharp print comes back once");
  close(rest.at(-1)!.flat, 1);
  close(rest.at(-1)!.bend, 0);
  for (const p of [.9, .8, .91, .71, .66, 0]) {
    const frame = sample(p);
    assert.ok(Math.abs(frame.bend) <= CONFIG.workstation.PAPER.MAX_BEND);
  }
  close(sample(0).bend, 0);
  close(flex(.5, 1 / fps, true).bend, 0);
  close(flex(1, 1 / fps, true).flat, 1);
  return peak;
});
assert.ok(Math.max(...peaks) - Math.min(...peaks) < .02, "Bending stays consistent across refresh rates");
console.log("PASS: the sheet flexes, rebounds, settles, reverses and respects reduced motion.");

for (const fps of [30, 60, 120]) {
  const step = createActionMotion();
  const dt = 1 / fps;
  for (const t of [.72, .93, .97, .983, .978]) close(step(t, 0, dt, false).presence, 0);
  const frames = Array.from({ length: fps }, () => ({ ...step(1, 0, dt, false) }));
  assert.ok(frames.every(({ presence }, i) => !i || presence >= frames[i - 1].presence));
  assert.ok(frames.every(({ offset }, i) => !i || Math.abs(offset - frames[i - 1].offset) < .1));
  close(frames.at(-1)!.presence, 1);
  close(step(1, .5, dt, false).presence, 0);
  close(step(1, 0, dt, true).presence, 1);
  close(step(1, 0, dt, true).offset, 0);
}
console.log("PASS: CV controls fade in once after the lift and float together on the scene clock.");

const cabinet = CONFIG.workstation.CABINET_SIZE;
assert.ok(paperEdgeX - paperWidth / 2 < -cabinet.x / 2 && paperEdgeX > -cabinet.x / 2);
const paper = CONFIG.workstation.PAPER;
const gripSamples = [
  [46.66, 33.74, -7.86], [46.41, 32.54, -7.38], [44.07, 31.38, -6.68],
  [-27.32, 3.68, 20.25], [-22.44, 4.35, 11.34],
  [43, 27, -37.5], [37, 23, -42], [30, -4, -45], [-79, -156, -49],
].map(([x, y, z]) => [0, 1].map(state => shapeGrip(new Vector3(x, y, z), state).multiplyScalar(.001)));
for (const aspect of [.46, 1, 1.33, 1.78, 2.4]) {
  const pose = createLetterPose();
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  camera.position.set(-.42, .41, .4);
  camera.lookAt(-.15, .06, .06);
  camera.updateMatrixWorld();
  const page = new Group(), hand = new Group(), shadow = new Mesh();
  new Group().add(page);
  page.add(hand);
  const wrist = hand.quaternion.clone();
  for (let i = 295; i <= 1000; i++) {
    const t = i / 1000;
    pose(page, hand, shadow, camera, 900 * aspect, 900, t, paperLift(t), DEFAULT_RECORD_FRAME);
    if (t <= paper.TOUCH) close(page.position.x, paper.REST_X);
    if (t <= paper.UNDER_EDGE) close(page.position.y, paper.REST_HEIGHT);
    if (t >= paper.DRAG_END && t <= paper.UNDER_EDGE) close(page.position.x, paperEdgeX);
    if (!hand.visible) continue;
    page.updateMatrixWorld();
    const points = gripSamples.map(([from, to]) => from.clone().lerp(to, fingerClosure(t)));
    if (t === paper.TOUCH) wrist.copy(hand.quaternion);
    if (t >= paper.TOUCH) {
      assert.ok(wrist.angleTo(hand.quaternion) < .75, "The wrist cannot turn over between contact and lift");
      const pads = points.slice(0, 3).map(point => point.clone().applyMatrix4(hand.matrix));
      assert.ok(pads.some(pad => Math.abs(pad.z) < .0006 && pad.x > -paperWidth / 2 &&
        Math.abs(pad.y - paper.GRIP_Y) < .004), `Index finger slips off the page at ${t}`);
    }
    if (t >= paper.UNDER_EDGE) {
      const thumb = points[4].clone().applyMatrix4(hand.matrix);
      assert.ok(thumb.z < 0 && thumb.x > -paperWidth / 2, "The thumb must catch the underside before the lift");
    }
    for (const point of points) {
      const { x, y, z } = point.applyMatrix4(hand.matrixWorld);
      assert.ok(Math.max(Math.abs(x) - cabinet.x / 2, Math.abs(z) - cabinet.z / 2, y) > .0019,
        `Grip enters the cabinet at ${t} with aspect ${aspect}`);
    }
  }
}
console.log("PASS: the index finger tracks the sheet, the thumb catches the edge and the wrist clears the cabinet.");

for (const height of [375, 722, 844, 1440]) {
  for (const overflow of [0, 0.3, 5.231, 15]) {
    const timeline = scrollTimeline(height, overflow, true);
    const finite = scrollTimeline(height, overflow, false);
    const { transition, revealStart, desk, contact, loopStart, limit } = timeline;
    close(transition, height * (CONFIG.scrollTimeline.VIEWPORTS - 1));
    close(revealStart, transition + height * overflow);
    close(desk, finite.desk);
    close(contact, desk + height * CONFIG.workstation.CONTACT_VH / 100);
    close(limit, Math.round(contact + height * LOOP_VIEWPORTS));
    assert.ok(desk < contact && contact < loopStart && loopStart < limit);
    for (const y of [0, revealStart, desk, contact, loopStart, limit]) {
      assert.equal(loopProgress(y, loopStart, limit), 0);
    }
    for (let i = 1; i < 100; i++) {
      const t = i / 100;
      const y = loopStart + (limit - loopStart) * t;
      close(loopProgress(y, loopStart, limit), t);
      close(loopProgress(limit - (limit - loopStart) * (1 - t), loopStart, limit), t);
    }
    close(wrapScroll(-4, limit), limit - 4);
    close(wrapScroll(limit * 3 + 16, limit), 16);
    close(wrapScroll(limit, limit), 0);
    close(wrapScroll(125, 0), 125);
    close(loopScrollDelta(limit - 4, 6, limit), 10);
    close(loopScrollDelta(6, limit - 4, limit), -10);
    close(loopScrollDelta(60, 72, limit), 12);
    close(loopScrollDelta(0, desk, 0), desk);
  }
}

const frame = { screenCenter: new Vector3(0, 0.17, 0.15), screenWidth: 0.18, screenFront: 0.16, supportY: 0 };
for (const aspect of [360 / 915, 390 / 844, 320 / 568, 768 / 1024]) {
  const view = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  const journey = createRecordJourney(false);
  const contact = journey.contact!;
  const settings = { ...DEBUG_DEFAULTS.workstation, monitorYaw: 0 };
  const box = settings.cabinetPosition;
  const room = new Matrix4().makeTranslation(0, 0, CONFIG.workstation.PLANE_Z)
    .multiply(workstationToScreen(frame, settings)).multiply(new Matrix4()
      .makeTranslation(box.x, box.y + settings.deskPosition.y, box.z));
  const pose = createLetterPose();
  const page = new Group(), hand = new Group(), shadow = new Mesh();
  const target = new Vector3();
  const dt = 1 / 60;
  contact.seek(1);
  for (let i = 0; i < 120; i++) {
    frameMobileMonitor(view, target, frame.screenWidth);
    view.lookAt(target);
    const previous = contact.progress;
    journey.frame(view, frame, DEBUG_DEFAULTS, frame.screenWidth, true, dt);
    if (previous > paper.REACH_START) assert.ok(contact.progress - previous <= paper.MAX_SPEED * dt + 1e-6);
    if (contact.progress < paper.TOUCH || contact.progress > paper.UNDER_EDGE) continue;
    view.updateMatrixWorld();
    pose(page, hand, shadow, view, 844 * aspect, 844, contact.progress, 0, DEFAULT_RECORD_FRAME);
    page.updateMatrix();
    const pad = new Vector3(-paperWidth / 2 + paper.GRIP_INSET, paper.GRIP_Y, 0)
      .applyMatrix4(page.matrix).applyMatrix4(room).project(view);
    assert.ok(Math.abs(pad.x) < .85 && Math.abs(pad.y) < .8, `Grip out of frame at ${aspect}: ${pad.toArray()}`);
  }
  close(contact.progress, 1);
}
console.log("PASS: fast scrolling preserves the pickup and keeps it in the portrait frame.");

for (const aspect of [390 / 844, 1, 16 / 9, 21 / 9]) {
  for (const id of DRIFT_VARIANTS) {
    assert.equal(loopFromId(id), id);
    assert.equal(loopFamily(id), "drift");
    const front = new Vector4();
    const paper = new Matrix4().makeRotationZ(-0.04).scale(new Vector3(.5, .5, 1)).setPosition(40, 80, 0);
    const corners = [[0, 0], [0, 1], [aspect, 0], [aspect, 1]];
    let last = -Infinity;
    for (let i = 0; i <= 100; i++) {
      const t = driftPhase(i / 100);
      setDriftFront(front, id, t, aspect, aspect * .55, .4);
      const offsets = corners.map(([x, y]) => front.z - (front.w
        ? Math.hypot(x - front.x, y - front.y) : x * front.x + y * front.y));
      assert.ok(front.z > last);
      last = front.z;
      if (i === 0) {
        assert.ok(Math.max(...offsets) < -.16);
        assert.equal(driftInkMask(front, paper, 720), "");
      }
      if (i === 100) {
        assert.ok(Math.min(...offsets) > .16);
        assert.match(driftInkMask(front, paper, 720), front.w ? /^radial-gradient/ : /^linear-gradient/);
      }
    }
  }
  const view = new LoopView();
  const journey = createRecordJourney(false);
  view.camera.aspect = aspect;
  journey.contact!.exitView = view;
  journey.frame(view.camera, frame, DEBUG_DEFAULTS, 12, aspect < 1, 1 / 60);
  const initial = view.camera.clone();
  const start = initial.position;
  const scale = 12 / frame.screenWidth;
  const signatures = new Set<string>();
  const paths = [...new Set([...LOOP_VARIANTS, ...DRIFT_VARIANTS])];
  for (const variant of paths) {
    const pose = (t: number) => {
      view.camera.copy(initial);
      view.frame(variant, t, scale);
      return [...view.camera.position.toArray(), ...view.camera.quaternion.toArray()];
    };
    pose(0);
    close(1 - Math.abs(view.camera.quaternion.dot(initial.quaternion)), 0);
    const forward = Array.from({ length: 101 }, (_, i) => pose(i / 100));
    close(start.distanceTo(new Vector3().fromArray(forward[0])), 0);
    assert.ok(forward.flat().every(Number.isFinite));
    signatures.add(JSON.stringify(forward[50]));
    for (let i = 100; i >= 0; --i) assert.deepEqual(pose(i / 100), forward[i]);
  }
  assert.equal(signatures.size, paths.length);
  for (const t of [0, 1]) {
    view.camera.copy(initial);
    view.frame("return", t, scale);
    close(view.signal.heroMix.value, t);
    close(view.signal.heroFit.value, t);
  }
}
console.log("PASS: scroll stages, seamless velocity, seven reversible transitions, three drift paths with complete CV coverage and CRT handoff.");
