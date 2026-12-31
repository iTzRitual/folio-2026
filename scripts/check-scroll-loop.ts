import assert from "node:assert/strict";
import { BoxGeometry, Group, Matrix4, Mesh, PerspectiveCamera, Vector3, Vector4 } from "three";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { LoopView } from "@/components/Workstation/LoopView";
import { DRIFT_VARIANTS, LOOP_VARIANTS, LOOP_VIEWPORTS, PickupGate, loopFamily, loopFromId, loopProgress, loopScrollDelta, scrollTimeline, wrapScroll } from "@/lib/scrollLoop";
import { IMPRINT } from "@/config/studyImprint";
import { driftInkMask, driftPhase, setDriftFront } from "@/components/RecordContact/drift";
import { contactTarget, createRecordJourney } from "@/components/RecordContact/camera";
import { restingScroll } from "@/components/RecordContact/settleScroll";
import { verifyPassage } from "./passage-contract";
import { verifyProjection } from "./projection-contract";
import { createLetterPose, paperLift, paperEdgeX, paperWidth } from "@/components/RecordContact/letterPose";
import { DEFAULT_RECORD_FRAME } from "@/config/recordFrame";
import { focusDesktopMonitor, frameMobileMonitor, workstationToScreen } from "@/lib/workstationFrame";
import { actionProjection, projectParts } from "@/components/Workstation/actionProjection";
import { createPaperFlex } from "@/components/RecordContact/paper";
import { createActionMotion } from "@/components/RecordContact/actions";

assert.equal(new Set(LOOP_VARIANTS).size, 7);
assert.equal(CONFIG.scrollLoop.DEFAULT, "drift");
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, `${x} ≠ ${y}`);

{
  const room = new Group();
  const shell = new Mesh(new BoxGeometry(1.3, 1.33, 1.3));
  shell.name = "Housing";
  room.add(shell);
  const hotspot = actionProjection(shell.name);
  for (const aspect of [1, 1.33, 1.6, 1.78, 2.4]) {
    const camera = new PerspectiveCamera(75, aspect, .01, 100);
    const height = 900, width = height * aspect;
    const z = CONFIG.workstation.PLANE_Z;
    shell.position.set(0, -.1, z - .56);
    let previous = 0;
    for (let frame = 0; frame <= 60; frame++) {
      camera.position.set(-.31, .49, 3.2);
      camera.lookAt(0, 0, z);
      focusDesktopMonitor(camera, 1, frame / 60);
      camera.updateMatrixWorld();
      const span = (new Vector3(.5, 0, z).project(camera).x - new Vector3(-.5, 0, z).project(camera).x) * aspect / 2;
      assert.ok(span > previous, "The TV approaches monotonically");
      previous = span;
      assert.ok(hotspot.project(room, camera, width, height));
      assert.ok(hotspot.contains(width / 2, height / 2));
      if (!frame) assert.ok(!hotspot.contains(0, 0));
    }
    const { TV_FOCUS, PLANE_ASPECT } = CONFIG.workstation;
    close(previous, Math.min(TV_FOCUS.SCREEN_HEIGHT * PLANE_ASPECT, aspect * TV_FOCUS.SCREEN_WIDTH));
    const corner = new Vector3(.5, .5 / PLANE_ASPECT, z).project(camera);
    assert.ok(corner.x <= TV_FOCUS.SCREEN_WIDTH + 1e-6 && corner.y <= TV_FOCUS.SCREEN_HEIGHT + 1e-6);
    focusDesktopMonitor(camera, 1, 1, TV_FOCUS.SCREEN_HEIGHT, 1);
    camera.updateMatrixWorld();
    for (const x of [-.54, .54]) {
      for (const y of [-.72, -.54]) {
        const edge = new Vector3(x, y, z + .12).project(camera);
        assert.ok(Math.abs(edge.y) < .6 && Math.abs(edge.x) < 1, "Both rows of CRT controls stay in reach");
      }
    }
    shell.position.z = 5;
    assert.equal(hotspot.project(room, camera, width, height), false);
    assert.equal(hotspot.contains(width / 2, height / 2), false);
  }
  shell.geometry.dispose();
}

{
  const keyboard = new Group();
  const base = new Mesh(new BoxGeometry(1, .1, .6));
  const keycaps = new Mesh(new BoxGeometry(.9, .1, .5));
  base.name = "Base";
  keycaps.name = "Keys";
  keycaps.position.y = .1;
  keyboard.add(base, keycaps);
  keyboard.rotation.z = .18;
  const camera = new PerspectiveCamera(65, 1, .01, 100);
  camera.position.z = 2;
  camera.updateMatrixWorld();
  const keys = actionProjection(base.name, keycaps.name);
  assert.ok(keys.project(keyboard, camera, 800, 800));
  const top = keycaps.localToWorld(new Vector3(0, .04, 0)).project(camera);
  assert.ok(keys.contains((top.x + 1) * 400, (1 - top.y) * 400));
  close(base.geometry.boundingBox!.max.y, Math.fround(.05));
  const button = { hidden: true, style: {} } as HTMLButtonElement;
  for (const direction of [-1, 1]) {
    keyboard.position.set(1.25 * direction, 0, 0);
    assert.ok(keys.project(keyboard, camera, 800, 800));
    keys.place(button, true);
    const [sx, , , sy, x, y] = button.style.transform.slice(7, -1).split(",").map(Number);
    assert.ok(!button.hidden && sx > 0 && sy > 0);
    assert.ok(x >= 0 && y >= 0 && x + 100 * sx <= 800.001 && y + 100 * sy <= 800.001);
    assert.ok(keys.contains(direction < 0 ? 1 : 799, 400));
    assert.ok(!keys.contains(400, 400));
  }
  base.geometry.dispose();
  keycaps.geometry.dispose();
}

{
  const shelf = new Group();
  const sleeve = new BoxGeometry(1, 1, .05);
  for (const x of [-.25, .25]) {
    const record = new Mesh(sleeve);
    record.name = String(x);
    record.rotation.y = Math.PI / 2;
    record.position.x = x;
    shelf.add(record);
  }
  const camera = new PerspectiveCamera(65, 1, .01, 100);
  camera.position.set(1.7, .8, 2);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const titles = shelf.children.map(record => record.name);
  const spines = projectParts(titles, "minX");
  const volume = actionProjection(titles[0], titles[1]);
  const sideCover = new Vector3(.25, 0, -.3).project(camera);
  const x = (1 + sideCover.x) * 400, y = (1 - sideCover.y) * 400;
  for (const target of [spines, volume]) {
    assert.ok(target.project(shelf, camera, 800, 800));
    const middle = new Vector3(0, 0, .5).project(camera);
    assert.ok(target.contains((1 + middle.x) * 400, (1 - middle.y) * 400));
  }
  assert.ok(volume.contains(x, y));
  assert.ok(!spines.contains(x, y), "The records' hidden depth must not intercept the side cover");
  sleeve.dispose();
}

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
for (const aspect of [.46, 1, 1.33, 1.78, 2.4]) {
  const pose = createLetterPose();
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, aspect);
  camera.position.set(-.42, .41, .4);
  camera.lookAt(-.15, .06, .06);
  camera.updateMatrixWorld();
  const page = new Group(), hand = new Group(), shadow = new Mesh();
  new Group().add(page);
  page.add(hand);
  for (let i = 295; i <= 1000; i++) {
    const t = i / 1000;
    pose(page, hand, shadow, camera, 900 * aspect, 900, t, paperLift(t), DEFAULT_RECORD_FRAME);
    if (t <= paper.TOUCH) close(page.position.x, paper.REST_X);
    if (t <= paper.UNDER_EDGE) close(page.position.y, paper.REST_HEIGHT);
    if (t >= paper.DRAG_END && t <= paper.UNDER_EDGE) close(page.position.x, paperEdgeX);
    assert.equal(hand.visible, t > paper.REACH_START);
  }
}
console.log("PASS: the sheet slides to the cabinet edge before lifting.");

for (const height of [375, 722, 844, 1440]) {
  for (const overflow of [0, 0.3, 5.231, 15]) {
    const timeline = scrollTimeline(height, overflow, true);
    const finite = scrollTimeline(height, overflow, false);
    const { transition, revealStart, desk, contact, loopStart, limit } = timeline;
    const imprint = scrollTimeline(height, overflow, true, IMPRINT.holdViewports);
    close(imprint.desk, desk);
    close(imprint.contact, contact);
    close(imprint.limit, limit);
    close(imprint.loopStart - contact, height * IMPRINT.holdViewports);
    assert.ok(contact < imprint.loopStart && imprint.loopStart < loopStart);
    assert.equal(loopProgress(contact, imprint.loopStart, limit), 0);
    assert.ok(loopProgress(loopStart, imprint.loopStart, limit) > IMPRINT.push[0]);
    close(transition, height * (CONFIG.scrollTimeline.VIEWPORTS - 1));
    close(revealStart, transition + height * overflow);
    close(desk, finite.desk);
    close(contact, desk + height * CONFIG.workstation.CONTACT_VH / 100);
    close(limit, Math.round(contact + height * LOOP_VIEWPORTS));
    assert.ok(desk < contact && contact < loopStart && loopStart < limit);
    for (const [a, b] of [[revealStart, desk], [desk, contact]]) {
      const rest = (t: number, direction: number) => restingScroll(a + (b - a) * t, direction, revealStart, desk, contact);
      assert.equal(rest(.12, 1), a);
      assert.equal(rest(.4, 1), b);
      assert.equal(rest(.6, -1), a);
      assert.equal(rest(.83, -1), b);
      assert.equal(rest(.49, 0), a);
      assert.equal(rest(.51, 0), b);
    }
    for (const y of [0, revealStart, desk, contact, loopStart, limit]) {
      assert.equal(loopProgress(y, loopStart, limit), 0);
      assert.equal(restingScroll(y, 1, revealStart, desk, contact), undefined);
    }
    for (const y of [revealStart + .4, desk - .25, desk + .5, contact - .6]) {
      assert.equal(restingScroll(y, -1, revealStart, desk, contact), undefined);
      assert.equal(restingScroll(y, 1, revealStart, desk, contact), undefined);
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

{
  const { desk, contact, loopStart, limit } = scrollTimeline(901, 1.37, true);
  const gate = new PickupGate();
  gate.setLoopStart(loopStart);
  const step = (progress: number, from: number, current: number, target = current) =>
    gate.advance({ progress, from, current, target, limit });
  const middle = Math.round((loopStart + limit) / 2);
  assert.equal(step(paper.TOUCH, desk, contact, middle), undefined);
  assert.equal(step(paper.DRAG_END, contact, desk), undefined);
  assert.equal(step(0, 0, -limit / 4), undefined);
  assert.equal(step(paper.LIFT_END, contact, middle), undefined);
  close(gate.reverseOffset(desk, contact - desk, paper.TOUCH), 0);
  close(gate.reverseOffset(desk, middle - desk, paper.TOUCH), middle - desk);
  close(gate.reverseOffset(contact, middle - contact, 1), 0);

  const hold = step(paper.TOUCH, contact, loopStart + 10, middle);
  assert.ok(hold?.immediate && hold.destination >= contact && hold.destination < loopStart);
  const edge = hold.destination;
  assert.equal(step(.999, edge + .2, edge + .2), undefined);
  const resume = step(1, edge + .2, edge + .2);
  assert.ok(resume && !resume.immediate);
  assert.equal(Math.round(resume.destination), middle);
  assert.equal(step(1, edge, middle), undefined, "The continuation runs once");
  for (const turn of [-1, 0, 3]) {
    assert.deepEqual(step(paper.TOUCH, turn * limit + desk, (turn + 2) * limit + 50), hold);
    assert.deepEqual(step(paper.UNDER_EDGE, edge + .2, edge + 20), hold);
    assert.deepEqual(step(1, edge, edge), { destination: limit, immediate: false });
  }
  assert.deepEqual(step(paper.TOUCH, contact, middle), hold);
  assert.equal(step(paper.DRAG_END, edge, contact), undefined);
  assert.equal(step(1, edge, edge), undefined, "Reversal clears the previous destination");
  assert.deepEqual(step(paper.TOUCH, contact, middle), hold);
  gate.cancel();
  assert.equal(step(1, edge, edge), undefined, "Interruption leaves no delayed navigation");
}
console.log("PASS: the pickup holds fast forward motion, resumes once and cancels on interruption.");

const frame = { screenCenter: new Vector3(0, 0.17, 0.15), screenWidth: 0.18, screenFront: 0.16, supportY: 0 };
{
  const journey = createRecordJourney(true);
  const view = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, 16 / 9);
  const contact = journey.contact!;
  for (const fraction of [0, .1, .25, .5, .5001, .75, 1, .5, .2, 0]) {
    contact.seek(fraction);
    const target = contactTarget(fraction, true);
    journey.frame(view, frame, DEBUG_DEFAULTS, frame.screenWidth, false, 1 / 60);
    assert.equal(target, Number(fraction > .5));
    assert.equal(contactTarget(fraction, false), fraction);
    assert.equal(contact.progress, target, "Reduced motion exposes the same view to the camera and desk controls");
  }
}
for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;
  const journey = createRecordJourney(false);
  const contact = journey.contact!;
  const view = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, 16 / 9);
  const tick = (to: number) => {
    const previous = contact.progress;
    contact.seek(to);
    view.position.set(0, 0, 5);
    view.quaternion.identity();
    journey.frame(view, frame, DEBUG_DEFAULTS, frame.screenWidth, false, dt);
    assert.ok(Math.abs(contact.progress - previous) <= paper.MAX_SPEED * dt + 1e-6,
      `Camera velocity jumped at ${previous} on the way to ${to} at ${fps} FPS`);
  };
  for (let i = 1; i <= fps; i++) {
    const target = .25 * i / fps;
    const expected = target + (contact.progress - target) * Math.exp(-12 * dt);
    tick(target);
    close(contact.progress, expected);
  }
  for (const to of [1, 0, 1]) {
    for (let i = 0; i < fps * 2; i++) tick(to);
    close(contact.progress, to);
  }
}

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
verifyPassage();
verifyProjection();
