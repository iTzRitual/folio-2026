import assert from "node:assert/strict";
import { PASSAGE } from "@/config/studyPassage";
import { sequence, studioEntry, type Stop } from "@/components/FolioStudies/Passage/sequence";

export function verifyPassage() {
  for (const fps of [20, 30, 60, 120]) {
    const dt = 1 / fps;
    for (const ready of [true, false]) {
      const entry = studioEntry();
      const flow = sequence("studio", PASSAGE.openingSeconds.eject);
      let visits = 0;
      entry.begin(flow, ready);
      assert.equal(flow.phase, "rest");
      entry.play(() => { visits++; });
      entry.begin(flow, ready);
      assert.equal(flow.automatic, ready);
      assert.equal(visits, ready ? 0 : 1);
      for (let i = 0; i < fps * 3; i++) {
        entry.begin(flow, ready);
        flow.step(dt, false, entry.playing, visits === 1, entry.arrive);
      }
      assert.equal(visits, 1);
      assert.equal(entry.pending, false);
      assert.equal(flow.phase, "rest");
      flow.begin();
      for (let i = 0; i < Math.ceil(PASSAGE.reveal.automatic.hold * fps); i++) flow.step(dt, false, true, false, () => false);
      assert.equal(flow.phase, "charge");
      assert.equal(flow.automatic, false);
      entry.dispose();
    }
    for (const duration of Object.values(PASSAGE.openingSeconds)) {
      const flow = sequence("studio", duration);
      let jumps = 0;
      const progress = () => flow.step(dt, false, true, false, () => { jumps++; return true; });
      flow.begin(true);
      for (let i = 1; i < Math.ceil(duration * fps); i++) progress();
      assert.equal(jumps, 0);
      flow.cancel();
      for (let i = 0; i < fps; i++) progress();
      assert.deepEqual([flow.phase, flow.amount, flow.charge], ["rest", 0, 0]);
      flow.begin(true);
      for (let i = 0; i <= Math.ceil(duration * fps); i++) progress();
      assert.deepEqual([flow.phase, flow.amount, jumps], ["joining", 1, 1]);
    }
    const run = (to: Stop) => {
      const flow = sequence(to);
      const visits = { desk: 0, ride: 0 };
      const tick = (reduced = false, enabled = true, joined = true, ok = true) => {
        flow.step(dt, reduced, enabled, joined && visits.desk > 0, () => {
          visits.desk++;
          return ok;
        });
        if (flow.enterRide()) visits.ride++;
        assert.ok(flow.amount >= 0 && flow.amount <= 1);
        assert.ok(flow.charge >= 0 && flow.charge <= 1);
      };
      return { flow, visits, tick };
    };

    for (const to of ["studio", "ride"] as const) {
      for (const partial of [true, false]) {
        const { flow, visits, tick } = run(to);
        const hold = Math.ceil(PASSAGE.reveal.hold * fps);
        flow.begin();
        for (let i = 0; i < (partial ? hold - 1 : hold + 2); i++) tick();
        if (partial) flow.release();
        else flow.cancel();
        tick();
        const remaining = flow.tension;
        assert.ok(remaining > 0 && remaining < 1);
        flow.begin();
        assert.equal(flow.charge, 0);
        assert.equal(flow.tension, remaining);
        assert.equal(flow.amount, 0);
        for (let i = 0; i < hold - 1; i++) tick();
        assert.equal(flow.phase, "charge");
        assert.ok(flow.tension >= flow.charge && flow.tension < 1);
        flow.release();
        for (let i = 0; i < 2 * fps; i++) tick();
        assert.equal(flow.tension, 0);
        assert.deepEqual(visits, { desk: 0, ride: 0 });
      }

      for (const reduced of [true, false]) {
        const { flow, visits, tick } = run(to);
        flow.begin();
        for (let i = 0; i < Math.floor(PASSAGE.reveal.hold * fps * .77); i++) tick(reduced);
        flow.release();
        for (let i = 0; i < fps; i++) tick(reduced);
        assert.deepEqual(visits, { desk: 0, ride: 0 });
        assert.equal(flow.charge, 0);
        flow.begin();
        for (let i = 0; i < 3 * fps; i++) tick(reduced);
        assert.deepEqual(visits, { desk: 1, ride: Number(to === "ride") });
        assert.equal(flow.phase, "rest");
        assert.equal(flow.amount, 0);
        flow.begin(true);
        for (let i = 0; i < 3 * fps; i++) tick(reduced);
        assert.deepEqual(visits, { desk: 2, ride: 2 * Number(to === "ride") });
      }
    }

    for (const failure of ["cancel", "scroll", "timeout", "locked", "escape-at-desk"]) {
      const { flow, visits, tick } = run("ride");
      flow.begin(true);
      for (let i = 0; i < fps * 5; i++) {
        if (failure === "cancel" && i === 1) flow.cancel();
        if (failure === "escape-at-desk" && flow.covered) flow.cancel();
        tick(false, failure !== "scroll", failure !== "timeout", failure !== "locked");
      }
      assert.equal(visits.desk, Number(!["cancel", "scroll"].includes(failure)));
      assert.equal(visits.ride, 0);
      assert.equal(flow.phase, "rest");
      assert.equal(flow.amount, 0);
    }
  }
  console.log("PASS: voluntary desk and fingerboard entry, release, interruption and timeout at 20–120 Hz.");
}
