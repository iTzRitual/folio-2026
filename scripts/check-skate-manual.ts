import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { MANUAL_TRICKS } from "@/config/skateGrind";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { FlickPointer } from "@/lib/skate/gesture";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { createPark } from "@/lib/skate/park";
import { SkateScore } from "@/lib/skate/score";
import { supportPose } from "@/lib/skate/support";
import { contact, slopeAt } from "@/lib/skate/surface";

const park = createPark(false);
const normal = park.spawn;
const { tick, manualSpeed } = SKATE.ride;
const host = new EventTarget();

function key(code: string, down = true, shiftKey = false) {
  const event = new Event(down ? "keydown" : "keyup", { cancelable: true });
  host.dispatchEvent(Object.assign(event, { code, shiftKey }));
  assert.equal(event.defaultPrevented, code !== "ShiftLeft");
}

function ride(line: string, run: (state: ReturnType<typeof setup>) => void) {
  park.spawn = line === "normal" ? normal : bowlStart(line)!;
  assert(park.spawn, "The manual course uses the front bowl");
  const state = setup();
  const close = state.input.bind();
  try {
    key("KeyR");
    key("KeyR", false);
    state.step();
    assert.equal(state.count("reset"), 1);
    run(state);
  } finally { close(); }
}

function setup() {
  const events: SkateEvent[] = [];
  const score = new SkateScore({ score: 0, line: "" }, () => {});
  const game = new SkateGame(park, event => {
    events.push(event);
    score.accept(event);
  });
  const { board, input, balance } = game;
  const count = (type: SkateEvent["type"]) => events.filter(event => event.type === type).length;
  const step = (ticks = 1) => {
    for (let i = 0; i < ticks; i++) {
      score.update(tick);
      game.update(tick);
      if (board.mode === "manual") assert(Math.abs(board.y - board.ground) < 1e-6);
    }
  };
  const drive = (ticks = 54) => {
    key("KeyW");
    step(ticks);
  };
  function checkScore(nose: boolean) {
    const trick = nose ? MANUAL_TRICKS.noseManual : MANUAL_TRICKS.manual;
    const hold = nose ? SKATE.balance.hold.noseManual : SKATE.balance.hold.manual;
    assert.equal(count("manual"), 1);
    assert.equal(count("bail"), 0);
    assert.equal(score.multiplier, 1);
    assert.deepEqual(score.tricks, [trick.name]);
    score.finish();
    assert.equal(score.total, trick.points + hold * count("hold"));
  }
  return { board, input, balance, score, count, checkScore, drive, step };
}

const original = { window: globalThis.window, document: globalThis.document };
Object.assign(globalThis, { window: host, document: new EventTarget() });
try {
  for (const line of ["rail", "normal", "lane"]) for (const nose of [false, true]) {
    const ticks = line === "lane" ? [60] : [60, 156];
    for (const duration of ticks) ride(line, ({ board, input, step, drive, count, checkScore }) => {
      drive();
      const pointer = new FlickPointer(input);
      const ground = board.ground;
      if (nose) {
        key("ShiftLeft", true, true);
        key("KeyG", true, true);
      } else pointer.sample(2, 100, 100);
      step();
      const neutral = supportPose(park, board, board.heading);
      assert.equal(Math.sign(board.pitch - neutral.pitch), nose ? -1 : 1);
      assert(board.support.y > neutral.y);
      step(duration - 1);
      assert.equal(board.mode, "manual");
      assert.equal(count("land"), 0);
      if (line === "lane") assert(Math.abs(board.ground - ground) > .001);
      if (nose) {
        key("KeyG", false, true);
        key("ShiftLeft", false);
      } else pointer.sample(0, 100, 100);
      assert(!input.pressed("swap"));
      step();
      assert.equal(board.mode, "ride");
      assert.equal(count("land"), 1);
      checkScore(nose);
    });
  }

  for (const line of ["rail", "hip", "flow", "plaza", "lane"]) {
    ride(line, ({ board, input, balance, count, drive, step, checkScore }) => {
      drive();
      key("ShiftLeft", true, true);
      if (line === "rail") step(75);
      key("KeyG", true, true);
      let air = 0, sloped = false, setDown = false, recoveredSpeed = false;
      for (let i = 0; i < (line === "rail" ? 190 : 156); i++) {
        const before = board.mode, drift = balance.position;
        step();
        if (board.mode === "air") air++;
        if (board.mode === "manual" && Math.abs(slopeAt(contact(park, board), board)) > .01) sloped = true;
        if (before === "air" && board.mode === "manual") assert(balance.position < drift && drift < 0);
        if (before === "manual" && board.mode === "ride" && board.speed < manualSpeed) setDown = true;
        if (setDown && board.speed > manualSpeed) recoveredSpeed = true;
        assert(input.held("manual") && count("manual") === 1);
      }
      assert(sloped && setDown && recoveredSpeed, line);
      if (line === "rail") assert(air > 0);
      checkScore(true);
      key("KeyG", false, true);
      key("ShiftLeft", false);
      step();
      if (line === "flow") {
        key("KeyG");
        step();
        assert.equal(board.mode, "manual");
        assert.equal(count("manual"), 2);
      }
    });
  }

  ride("rail", ({ board, input, balance, step, drive, checkScore }) => {
    drive();
    const mouse = new FlickPointer(input);
    mouse.sample(2, 100, 100);
    let ramp = false;
    for (let i = 0; i < 170; i++) {
      mouse.sample(2, 100, balance.position > .18 ? 80 : 100);
      step();
      if (board.mode === "manual" && board.vy > .05) ramp = true;
      assert(Math.abs(balance.position) < .4);
    }
    assert(ramp && board.mode === "manual");
    mouse.sample(0, 100, 100);
    step();
    assert.equal(board.mode, "ride");
    checkScore(false);
  });

  ride("rail", ({ board, input, count, drive, step, checkScore }) => {
    drive(104);
    input.holdManual(true);
    for (let i = 0; i < 120 && board.mode !== "air"; i++) step();
    assert.equal(board.mode, "air");
    input.set("manual", false);
    step(8);
    assert.equal(board.mode, "ride");
    assert.equal(count("land"), 1);
    checkScore(true);
  });

  ride("normal", ({ input, board, score, count, drive, step }) => {
    drive();
    input.holdManual(true);
    step(12);
    input.flick("ollie");
    step(60);
    assert.equal(board.mode, "manual");
    assert.deepEqual(score.tricks, ["Nose Manual", "Ollie", "Nose Manual"]);
    assert.equal(count("land"), 0);
    input.set("manual", false);
    step();
    assert.equal(count("land"), 1);
  });

  ride("rail", ({ input, board, step, count, checkScore }) => {
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const sample = new PadSample();
    function poll(mask: number, y: number, ticks: number) {
      sample.mask = mask;
      sample.leftY = y;
      for (let i = 0; i < ticks; i++) {
        sample.at += tick * 1000;
        pad.apply(sample, false);
        step();
      }
    }
    poll(1, 0, 104);
    poll(1, -1, 6);
    poll(1, 0, 95);
    assert.equal(board.mode, "manual");
    assert.equal(count("land"), 0);
    poll(1 << 4, 0, 1);
    assert.equal(board.mode, "ride");
    checkScore(true);
  });

  for (const device of ["pointer", "pad"]) ride("normal", ({ input, board, balance, count, step }) => {
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const sample = new PadSample();
    const mouse = new FlickPointer(input);
    if (device === "pointer") key("KeyW");
    for (let i = 0; i < 325; i++) {
      if (device === "pad") {
        sample.mask = 1;
        sample.leftY = i < 54 ? 0 : 1;
        sample.at += tick * 1000;
        pad.apply(sample, false);
      } else if (i === 54) mouse.sample(2, 100, 100);
      step();
      if (board.mode === "bail") assert(Math.abs(balance.position) >= 1);
    }
    assert.equal(count("bail"), 1);
    assert.equal(count("manual"), 1, device + " must rearm before another manual after a bail");
    assert.equal(board.mode, "ride");
    assert(board.speed > manualSpeed);
    if (device === "pointer") mouse.sample(0, 100, 100);
    else {
      sample.leftY = 0;
      pad.apply(sample, false);
    }
    step();
    if (device === "pointer") mouse.sample(2, 100, 100);
    else {
      sample.leftY = 1;
      pad.apply(sample, false);
    }
    step();
    assert.equal(count("manual"), 2);
    mouse.cancel();
  });
} finally {
  Object.assign(globalThis, original);
}

console.log("PASS: one manual per hold on flat and banked lines, passive airtime, releases, corrective drag and linked pops.");
