import { testPark } from "./skate-test-park";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateCamera } from "@/lib/skate/camera";
import { SkateGame } from "@/lib/skate/game";
import { PadSample, SkatePad } from "@/lib/skate/pad";

const { ride, camera } = SKATE;
const { tick } = ride;
const noop = () => {};

for (const control of ["key", "face", "dpad"]) {
  for (const tap of [false, true]) {
    const game = new SkateGame(testPark(false), noop);
    const { board, input } = game;
    const pad = new SkatePad(input, noop, noop, noop);
    const sample = new PadSample();
    for (let i = 0; i < 160; i++) {
      const forward = !tap || i % 24 < 10;
      if (control === "key") {
        input.set("up", forward);
        input.set("crouch", true);
      } else {
        sample.at = i * tick * 1000;
        sample.mask = (1 << 5) | (forward ? control === "dpad" ? 1 << 12 : 1 : 0);
        pad.apply(sample, false);
      }
      const speed = board.speed;
      game.update(tick);
      assert.equal(board.mode, "ride");
      assert(board.speed - speed < .016);
      assert(board.speed <= (tap ? ride.push.maxSpeed : ride.cruise));
      if (tap && i === 83) assert(board.speed > ride.cruise && board.speed < .57);
      if (tap && i === 119) assert(board.speed > .6 && board.speed < .69);
    }
    assert.equal(board.crouch, 1);
    assert.equal(board.speed, tap ? ride.push.maxSpeed : ride.cruise);
    assert.equal(board.boost, 0);
  }
}

{
  const game = new SkateGame(testPark(false), event => assert.notEqual(event.type, "manual"));
  const { board, input } = game;
  const pad = new SkatePad(input, noop, noop, noop);
  const sample = new PadSample();
  const step = (mask: number, ticks: number) => {
    sample.mask = mask;
    for (let i = 0; i < ticks; i++) {
      sample.at += tick * 1000;
      pad.apply(sample, false);
      game.update(tick);
    }
  };
  step(1, 68);
  assert.equal(board.speed, ride.cruise);
  step(1 << 1, 8);
  assert(board.braking && board.vx > 0 && board.speed < ride.cruise);
  step(1 << 1, 78);
  assert.equal(board.vx, -ride.reverse);
  step(1 << 4, 45);
  assert.equal(board.speed, 0);
  step(0, 25);
  step(1, 5);
  step(0, 5);
  step(1 << 1, 5);
  step(0, 5);
  assert.equal(input.manualEnd, 0);
}

{
  const game = new SkateGame(testPark(false), noop);
  const { board, input } = game;
  for (let i = 0; i < 32; i++) {
    input.set("up", i < 9);
    game.update(tick);
  }
  assert(board.speed > .07 && board.speed < .12);
  board.speed = board.vx = ride.turbo;
  for (let i = 0; i < 18; i++) {
    input.set("up", i % 12 < 6);
    const speed = board.speed;
    game.update(tick);
    assert(board.speed <= speed && board.speed > speed - .004);
  }
  assert(board.speed > ride.push.maxSpeed);
}

for (const first of ["up", "down"] as const) {
  const game = new SkateGame(testPark(false), noop);
  const { board, input } = game;
  input.set("up", true);
  for (let i = 0; i < 65; i++) game.update(tick);
  input.set("down", true);
  for (let i = 0; i < 45; i++) game.update(tick);
  assert.equal(board.speed, 0);
  const stop = board.x;
  input.set(first, false);
  input.set(first === "up" ? "down" : "up", false);
  for (let i = 0; i < 40; i++) game.update(tick);
  assert.equal(board.x, stop);
}

function ollie(compress: number, charged: boolean) {
  const game = new SkateGame(testPark(false), noop);
  const { board, input, park } = game;
  const rig = new SkateCamera(park);
  input.set("jump", charged);
  let eye = rig.update(board, tick).chase.position.y;
  for (let i = 0; i < 60; i++) {
    input.set("crouch", i >= 60 - compress);
    game.update(tick);
    const next = rig.update(board, tick).chase.position.y;
    assert(next <= eye && eye - next < .007);
    eye = next;
    assert.equal(board.mode, "ride");
  }
  if (!compress) assert(Math.abs(eye - camera.follow.height) < .001);
  if (compress > ride.crouch.compress / tick) assert(Math.abs(eye - camera.crouch.height) < .001);
  if (charged) input.set("jump", false);
  else input.flick("ollie");
  let peak = 0;
  for (let i = 0; i < 80; i++) {
    game.update(tick);
    peak = Math.max(peak, board.y);
  }
  assert.equal(board.mode, "ride");
  input.set("crouch", false);
  for (let i = 0; i < 30; i++) game.update(tick);
  assert.equal(board.crouch, 0);
  assert.equal(board.y, 0);
  return peak;
}

for (const charged of [false, true]) {
  const normal = ollie(0, charged), partial = ollie(10, charged), full = ollie(28, charged);
  assert(normal < partial && partial < full);
  assert(full / normal > 1.07 && full / normal < 1.16);
}

for (const brake of [false, true]) {
  const game = new SkateGame(testPark(false), noop);
  const { board, input } = game;
  Object.assign(board, { x: .861, z: -.678, heading: Math.PI, vx: -ride.cruise, speed: ride.cruise });
  let fastest = 0;
  for (let i = 0; i < 110; i++) {
    input.set("up", i < 8 || i >= 18);
    input.set("down", brake && fastest > ride.turbo);
    const speed = board.speed;
    game.update(tick);
    assert(speed - board.speed <= ride.braking * tick + 1e-6);
    fastest = Math.max(fastest, board.speed);
  }
  assert(fastest > ride.turbo);
  assert(board.speed < fastest);
}

console.log("PASS: timed pushes, brake release, crouch camera, deliberate pop height and boost runout.");
