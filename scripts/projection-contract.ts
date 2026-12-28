import assert from "node:assert/strict";
import { filmIntent } from "@/components/FolioStudies/Projection/intent";
import { PROJECTION } from "@/config/studyProjection";

export function verifyProjection() {
  for (const fps of [20, 30, 60, 120]) {
    const dt = 1 / fps;
    const choose = filmIntent();
    assert.equal(choose(1, .53, dt, false), 1);
    const frames = Math.round(fps * .23);
    for (let i = 1; i <= frames; i++) {
      assert.equal(choose(2, .53 + .09 * i / frames, dt, true), 1);
    }
    let active = choose(3, .64, dt, true);
    for (let i = 0; i < Math.ceil(PROJECTION.pointer.settle * fps); i++) {
      active = choose(3, .64, dt, true);
    }
    assert.equal(active, 3);
    assert.equal(choose(0, .24, dt, false), 0);
    assert.equal(choose(4, .71, dt, false), 4);
    assert.equal(choose(2, .58, dt, true), 4);
    for (let i = 0; i <= Math.ceil(PROJECTION.pointer.deadline * fps); i++) {
      active = choose(2, i % 2 ? .54 : .61, dt, true);
    }
    assert.equal(active, 2);
  }
  console.log("PASS: pointer sweeps skip intermediate films, a settled choice plays and navigation takes priority.");
}
