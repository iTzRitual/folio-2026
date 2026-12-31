import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { TrickBook } from "@/lib/skate/book";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { FlickPointer } from "@/lib/skate/gesture";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { createPark } from "@/lib/skate/park";
import { SkateScore } from "@/lib/skate/score";
import { supportPose } from "@/lib/skate/support";

const park = createPark(false);
const { tick } = SKATE.ride;

function ride() {
  const events: SkateEvent[] = [];
  const book = new TrickBook();
  const score = new SkateScore({ score: 0, line: "" }, (_, tricks) => book.bank(tricks));
  const game = new SkateGame(park, event => {
    events.push(event);
    score.accept(event);
  });
  const { board, input, balance } = game;
  const step = (count = 1) => {
    for (let i = 0; i < count; i++) {
      score.update(tick);
      game.update(tick);
    }
  };
  function roll() {
    input.set("up", true);
    step(65);
    input.set("up", false);
    step(4);
  }
  return { game, board, input, balance, roll, step, book, events, score };
}

for (const nose of [false, true]) {
  const name = nose ? "Nose Manual" : "Manual";
  const sign = nose ? -1 : 1;
  for (const device of ["keyboard", "touch", "stick", "dpad"]) {
    const { board, input, balance, roll, step, book, events, score } = ride();
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const sample = new PadSample();
    const original = { window: globalThis.window, document: globalThis.document };
    const keyboard = new EventTarget();
    Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
    const dispose = input.bind();
    function key(code: string, down: boolean, shiftKey = false) {
      const event = new Event(down ? "keydown" : "keyup", { cancelable: true });
      keyboard.dispatchEvent(Object.assign(event, { code, shiftKey }));
      assert.equal(event.defaultPrevented, code !== "ShiftLeft");
    }
    function press(z: number, down: boolean) {
      if (device === "keyboard") {
        key(z > 0 ? "KeyS" : "KeyW", down);
      } else if (device === "touch") input.stick(0, down ? z : 0);
      else {
        if (device === "stick") sample.leftY = down ? z : 0;
        else sample.mask = down ? 1 << (z < 0 ? 12 : 13) : 0;
        pad.apply(sample, false);
      }
    }
    try {
      roll();
      if (device === "keyboard") {
        if (nose) key("ShiftLeft", true, true);
        key("KeyG", true, nose);
        if (nose) key("ShiftLeft", false);
        assert(!input.pressed("swap"));
      } else if (device === "touch") {
        for (const z of [-sign, sign]) {
          press(z, true);
          step(6);
          press(z, false);
          step(4);
        }
      } else {
        sample.leftY = sign;
        pad.apply(sample, false);
        step();
        pad.apply(sample, false);
        assert.equal(input.correction, 0);
        sample.leftY = 0;
        pad.apply(sample, false);
      }
      step();
      assert.equal(board.mode, "manual", device);
      assert.equal(Math.sign(board.pitch), sign);
      assert.deepEqual(score.tricks, [name]);
      assert.equal(score.base, nose ? 120 : 90);
      step(54);
      const drift = Math.abs(balance.position);
      assert(drift > .15);
      press(-sign, true);
      step(14);
      press(-sign, false);
      step(10);
      assert(Math.abs(balance.position) < drift);
      assert.equal(board.mode, "manual");
      assert(!board.braking);
      assert(events.some(e => e.type === "hold" && e.points === (nose ? 15 : 12)));
      if (device === "touch") input.set("manual", true);
      else if (device === "keyboard") key("KeyG", false);
      else {
        sample.mask = 1 << 4;
        pad.apply(sample, false);
      }
      step();
      assert.equal(board.mode, "ride");
      assert.equal(score.status, "landing");
      step(75);
      assert.equal(score.total, score.points);
      assert(book.landed.has(name));
      assert.equal(events.filter(e => e.type === "land").length, 1);
    } finally {
      dispose();
      Object.assign(globalThis, original);
    }
  }

  {
    const { board, input, step, score, roll } = ride();
    const mouse = new FlickPointer(input, nose);
    roll();
    mouse.sample(2, 100, 100);
    assert.equal(input.manualEnd, sign);
    assert(!input.wants("lip"));
    step();
    assert.equal(board.mode, "manual");
    assert.equal(Math.sign(board.pitch), sign);
    mouse.sample(2, 100, 100 - 50 * sign);
    assert.equal(input.correction, -sign);
    assert.equal(input.manualEnd, sign);
    mouse.sample(0, 100, 100 - 50 * sign);
    assert.equal(input.manualEnd, 0);
    assert.equal(input.correction, 0);
    step();
    assert.equal(board.mode, "ride");
    assert.deepEqual(score.tricks, [name]);
  }

  {
    const { board, input, step, score, events } = ride();
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const sample = new PadSample();
    function stick(x: number, y: number, count: number, mask = 1) {
      sample.mask = mask;
      sample.leftX = x;
      sample.leftY = y;
      for (let i = 0; i < count; i++) {
        sample.at += tick * 1000;
        pad.apply(sample, false);
        step();
      }
    }
    stick(.81, sign * .57, 8);
    assert(input.x > .7 && input.spinX === input.x && !input.manualEnd);
    stick(0, sign * .69, 50);
    assert.equal(board.mode, "ride");
    assert(!input.manualEnd && !input.correction && input.z === -1);
    input.flick("ollie");
    stick(0, 0, 16);
    assert.equal(board.mode, "air");
    stick(0, sign * .89, 2);
    assert.equal(input.manualEnd, sign);
    stick(0, sign * .55, 40);
    assert.equal(board.mode, "manual");
    assert.deepEqual(score.tricks, ["Ollie", name]);
    assert(!input.correction && !events.some(event => event.type === "land"));
    stick(.65, sign * .8, 4);
    assert(input.x > .5 && !input.correction);
    stick(0, 0, 2);
    stick(0, -sign * .7, 5);
    assert(input.correction * sign < -.5 && !input.brake);
    stick(0, sign * .96, 4, 1 << 4);
    assert.equal(board.mode, "ride");
    stick(0, sign * .8, 25);
    assert(!input.manualEnd && !input.correction);
    assert.equal(events.filter(event => event.type === "manual").length, 1);
    stick(0, sign * .2, 2);
    stick(0, sign * .8, 2);
    assert.equal(board.mode, "manual");
    assert.equal(events.filter(event => event.type === "manual").length, 2);
  }

  {
    const { board, input, step, score, roll, events } = ride();
    roll();
    input.flick("ollie");
    step(20);
    for (const z of [-sign, sign]) {
      input.stick(0, z);
      step(6);
      input.stick(0, 0);
      step(3);
    }
    assert.equal(board.mode, "air");
    step(22);
    assert.equal(board.mode, "manual");
    assert.deepEqual(score.tricks, ["Ollie", name]);
    assert(!events.some(e => e.type === "land"));
    input.flick("kickflip");
    step(145);
    assert.equal(score.best.line, "Ollie + " + name + " + Kickflip");
    assert.equal(score.multiplier, 3);
    assert.equal(events.filter(e => e.type === "land").length, 1);
  }
}

for (const motion of ["push", "reverse", "quick reverse", "brake", "slow", "reset", "early"]) {
  const { game, events, input, roll, step } = ride();
  roll();
  if (motion === "early") input.flick("kickflip");
  input.set("up", true);
  step(motion === "reverse" ? 30 : 4);
  if (motion === "brake") input.set("down", true);
  input.set("up", false);
  if (motion === "reset") game.reset();
  step(motion === "slow" ? 44 : 2);
  const next = motion === "push" ? "up" : "down";
  input.set(next, true);
  step(4);
  input.set(next, false);
  step(65);
  assert(!events.some(e => e.type === "manual"), motion);
}

for (const rail of [false, true]) for (const correct of [false, true]) {
  const { game, board, input, roll, step, balance, score, events } = ride();
  if (rail) {
    const bar = park.rails[0];
    Object.assign(board, { x: bar.x1 - .042, z: bar.z1, speed: .215, vx: .215 });
    supportPose(park, board, 0, 0, 0, undefined, board.support);
    input.set("up", true);
    input.flick("ollie");
    step(42);
    assert.equal(board.mode, "grind");
  } else {
    roll();
    input.set("manual", true);
    step();
  }
  step(40);
  assert(balance.position > 0 && balance.position < .3);
  input.set("up", false);
  for (let i = 0; i < 145 && game.balancing; i++) {
    if (correct) input.set("up", balance.position > .23);
    step();
  }
  if (correct) {
    assert.equal(board.mode, rail ? "grind" : "manual");
    assert(Math.abs(balance.position) < .35);
    assert(!events.some(e => e.type === "bail"));
  } else {
    assert.equal(board.mode, "bail");
    assert.equal(score.status, "bail");
    step(90);
    assert.equal(board.mode, "ride");
    assert.equal(score.total, 0);
    assert.equal(events.filter(e => e.type === "bail").length, 1);
  }
  game.reset();
  assert.equal(balance.position, 0);
  assert(!game.balancing && !input.manualEnd && !input.correction);
}

console.log("PASS: manual and nose manual controls, landing buffer, linked tricks, balance corrections, bails and resets.");
