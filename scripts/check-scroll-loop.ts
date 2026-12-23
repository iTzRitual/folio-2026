import assert from "node:assert/strict";
import { Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import { LoopView } from "@/components/Workstation/LoopView";
import { LOOP_VARIANTS, LOOP_VIEWPORTS, loopProgress, loopScrollDelta, scrollTimeline, wrapScroll } from "@/lib/scrollLoop";
import { createRecordJourney } from "@/components/RecordContact/camera";

assert.equal(new Set(LOOP_VARIANTS).size, 7);
assert.ok(LOOP_VARIANTS.includes(CONFIG.scrollLoop.DEFAULT));
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, `${x} ≠ ${y}`);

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
for (const aspect of [390 / 844, 1, 16 / 9, 21 / 9]) {
  const view = new LoopView();
  const journey = createRecordJourney(false);
  view.camera.aspect = aspect;
  journey.contact!.exitCamera = view.camera;
  journey.frame(view.camera, frame, DEBUG_DEFAULTS, 12, aspect < 1, 1 / 60);
  const initial = view.camera.clone();
  const start = initial.position;
  const scale = 12 / frame.screenWidth;
  const signatures = new Set<string>();
  for (const variant of LOOP_VARIANTS) {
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
  assert.equal(signatures.size, LOOP_VARIANTS.length);
  for (const t of [0, 1]) {
    view.camera.copy(initial);
    view.frame("return", t, scale);
    close(view.signal.heroMix.value, t);
    close(view.signal.heroFit.value, t);
  }
}
console.log("PASS: scroll stages, seamless velocity, seven distinct reversible camera paths and CRT handoff.");
