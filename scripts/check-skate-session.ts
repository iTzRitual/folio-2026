import "./check-skate-klodzko";
import "./check-skate-trucks";
import { testPark } from "./skate-test-park";
import "./check-skate-drive";
import "./check-skate-pump";
import "./check-skate-drop";
import "./check-skate-transition";
import "./check-skate-respawn";
import "./check-skate-marker";
import "./check-skate-grind";
import "./check-skate-grind-contact";
import "./check-skate-grind-contact-intent";
import "./check-skate-catch";
import "./check-skate-contact";
import "./check-skate-balance";
import "./check-skate-slide";
import "./check-skate-spin";
import "./check-skate-trick-input";
import "./check-skate-guide";
import "./check-skate-flips";
import "./check-skate-view";
import "./check-skate-support";
import "./check-skate-solids";
import "./check-skate-obstacles";
import "./check-skate-collisions";
import "./check-skate-replay";
import "./check-skate-sampling";
import { checkSkateLesson } from "./check-skate-lesson";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame } from "@/lib/skate/game";
import { SkatePad } from "@/lib/skate/pad";
import { readRecord, SkateScore } from "@/lib/skate/score";
import { SkateSession } from "@/lib/skate/session";

const saved = new Map<string, string>();
Object.assign(globalThis, { localStorage: {
  getItem(key: string) { return saved.get(key); },
  setItem(key: string, value: string) { saved.set(key, value); },
  removeItem(key: string) { saved.delete(key); },
} });

checkSkateLesson();

for (const portrait of [false, true]) {
  const session = new SkateSession(testPark(portrait), undefined);
  const { signal, game } = session;
  const { park, board } = game;
  const { base } = SKATE.camera.signal;
  session.time.current = SKATE.presentation.dropDuration;
  session.update(.1, false);
  assert.equal(signal.loss, base);
  assert(signal.field > 0);
  signal.accept({ type: "grind" });
  assert(signal.burst > 0);
  session.paused = true;
  const frozen = { ...signal };
  session.update(.1, false);
  assert.deepEqual({ ...signal }, frozen);
  session.paused = false;
  session.update(.1, true);
  assert.deepEqual({ ...signal }, frozen);
  signal.update(1, board, park);
  assert.equal(signal.burst, 0);
  signal.accept({ type: "land", speed: .5, impact: .05 });
  assert.equal(signal.burst, 0);
  signal.accept({ type: "land", speed: .5, impact: .65 });
  const impact = signal.burst;
  signal.accept({ type: "bail", offDesk: true });
  assert(impact > 0 && signal.burst > impact);
  board.speed = SKATE.ride.turbo;
  board.boost = 1;
  signal.update(1, board, park);
  const moving = signal.loss;
  board.z = park.tunnel.line;
  signal.update(1, board, park);
  assert(moving > base && signal.loss > moving && signal.loss <= 1);
  board.y = park.roof.height;
  signal.update(1, board, park);
  assert(Math.abs(signal.loss - moving) < .001);
}

for (const action of ["ride", "kickflip", "reset", "reduced"]) {
  const session = new SkateSession(testPark(false), undefined);
  const { game, rebuild } = session;
  const { board, input } = game;
  const step = () => session.update(SKATE.ride.tick, action === "reduced");
  session.time.current = SKATE.presentation.dropDuration;
  assert(game.saveCheckpoint());
  Object.assign(board, { x: 0, z: .28, heading: -Math.PI / 2, speed: SKATE.ride.cruise, vz: SKATE.ride.cruise });
  input.flick("ollie");
  for (let i = 0; i < 180 && board.mode !== "fall"; i++) step();
  assert(board.mode === "fall" && board.fallEnd < SKATE.fall.end);
  const end = board.fallEnd;
  input.set("up", true);
  for (let i = 0; i < 120 && !session.resets; i++) step();
  assert.equal(session.resets, 1);
  assert.equal(board.x, game.checkpoint!.x);
  assert.equal(rebuild.end, end);
  assert.equal(rebuild.remaining, action === "reduced" ? 0 : SKATE.fall.rebuild);
  session.paused = true;
  const remaining = rebuild.remaining;
  step();
  assert.equal(rebuild.remaining, remaining);
  session.paused = false;
  step();
  assert(board.speed > 0);
  if (action === "kickflip") input.flick("kickflip");
  if (action === "reset") input.set("reset", true);
  step();
  if (action === "ride") {
    assert(rebuild.remaining > 0 && rebuild.remaining < remaining);
    for (let i = 0; i < SKATE.fall.rebuild / SKATE.ride.tick; i++) step();
  }
  if (action === "kickflip") assert.equal(board.mode, "air");
  assert.equal(rebuild.remaining, 0);
}

function run() {
  const calls: string[] = [];
  const score = new SkateScore({ score: 0, line: "" }, record => calls.push(record ? "record" : "bank"));
  const game = new SkateGame(testPark(false), event => score.accept(event));
  const pad = new SkatePad(game.input, active => calls.push(active ? "on" : "off"),
    () => calls.push("pause"), () => calls.push("leave"));
  const axes = [0, 0, 0, 0];
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false }));
  const device = { connected: true, mapping: "standard" as const, axes, buttons };
  let clock = 0;
  function step(frames = 1, paused = false) {
    for (let i = 0; i < frames; i++) {
      pad.poll([null, device], clock += 1000 / 60, paused);
      if (paused) continue;
      score.update(1 / 60);
      game.update(1 / 60);
    }
  }
  function stick(x: number, y: number, frames = 1) {
    axes[2] = x;
    axes[3] = y;
    step(frames);
  }
  return { score, calls, game, axes, buttons, step, stick, device };
}

{
  const { buttons, step, game, score } = run();
  const { board, input } = game;
  buttons[3].pressed = true;
  step(15);
  assert(Math.cos(board.heading) < -.999);
  assert(!input.held("lip"));
  buttons[3].pressed = false;
  buttons[0].pressed = true;
  step(20);
  assert(board.vx < -.2);
  buttons[3].pressed = true;
  step(1);
  assert(Math.cos(board.heading) > .999 && board.vx < -.2);
  step(30);
  assert(board.vx > .2 && score.status === "idle");
}

for (const reset of [false, true]) {
  const { game, stick, step, score, buttons } = run();
  stick(0, 1, 18);
  buttons[8].pressed = reset;
  stick(0, 0);
  buttons[8].pressed = false;
  step(20);
  assert.equal(game.board.mode, "ride");
  assert.equal(game.board.charge, 0);
  assert.equal(score.status, "idle", "Centering the stick or resetting cancels a preloaded pop");
}

{
  const { stick, step, score } = run();
  stick(.71, .69, 24);
  stick(0, 0);
  step(40);
  assert.equal(score.status, "idle", "A static diagonal preload is not a shove-it");
}

for (const [name, path] of [
  ["Ollie", [[0, 0], [0, -1]]],
  ["Kickflip", [[-.1, .2], [-.72, -.69]]],
  ["Heelflip", [[.71, -.71]]],
  ["Pop Shove-it", [[-.8, .6], [-1, 0]]],
  ["360 Shove-it", [[-.8, .6], [-1, 0], [-.95, -.2], [0, -1]]],
  ["Inward Heelflip", [[-.8, .6], [-1, 0], [0, 0], [.65, -.75]]],
  ["Varial Kickflip", [[-.8, .6], [-1, 0], [-.65, -.75]]],
] as const) {
  const { score, stick, step, calls } = run();
  stick(0, 1, 12);
  for (const [x, y] of path) stick(x, y);
  stick(0, 0);
  step(94);
  assert.deepEqual(score.tricks, [name]);
  assert.equal(score.total, score.points);
  assert.deepEqual(calls, ["on", "record"]);
}

{
  const { game, axes, buttons, calls, step, stick, device } = run();
  axes[0] = .11;
  step();
  assert.equal(game.input.x, 0);
  axes[0] = .65;
  step();
  assert(game.input.x > .5 && game.input.x < .65);
  game.reset();
  axes[0] = 0;
  buttons[0].pressed = true;
  step(80);
  assert.equal(game.board.mode, "ride");
  stick(0, 1, 8);
  stick(0, -1);
  stick(0, 0);
  step(23);
  assert.equal(game.board.mode, "grind");
  buttons[2].pressed = true;
  step();
  assert.equal(game.board.mode, "grind");
  buttons[2].pressed = false;
  stick(0, 1, 2);
  stick(-.7, -.7);
  assert.equal(game.board.mode, "air");
  axes.fill(0);
  buttons.forEach(button => { button.pressed = false; });
  step();
  buttons[9].pressed = true;
  step(2, true);
  buttons[9].pressed = false;
  step(1, true);
  buttons[1].pressed = true;
  step(1, true);
  assert.deepEqual(calls, ["on", "pause", "leave"]);
  device.connected = false;
  step();
  assert.equal(game.input.x, 0);
  assert.deepEqual(calls.slice(-2), ["off", "pause"]);
}

{
  const { score, calls } = run();
  const trick = { type: "trick", name: "Kickflip", points: 180 } as const;
  const land = { type: "land", speed: .1 } as const;
  score.accept(trick);
  score.accept(land);
  score.update(SKATE.presentation.comboGrace - .01);
  score.accept({ type: "pop" });
  score.update(1);
  assert.equal(score.total, 0);
  score.accept({ type: "trick", name: "Pop Shove-it", points: 140 });
  score.accept(land);
  score.update(.61);
  assert.equal(score.total, 640);
  assert.deepEqual(readRecord(), { score: 640, line: "Kickflip + Pop Shove-it" });
  score.accept(trick);
  score.accept(trick);
  assert.equal(score.points, 540);
  score.accept({ type: "bail" });
  score.update(2);
  assert.equal(score.total, 640);
  assert.equal(score.base, 0);
  score.accept(trick);
  score.accept(land);
  score.finish();
  score.finish();
  assert.equal(score.total, 820);
  assert.equal(score.best.score, 640);
  assert.deepEqual(calls, ["record", "bank"]);
  for (let i = 0; i < 50; i++) score.accept(trick);
  assert.equal(score.multiplier, SKATE.presentation.maxMultiplier);
  score.accept({ type: "reset" });
  assert.equal(score.total, 820);
}

{
  const keyboard = new EventTarget();
  Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
  const session = new SkateSession(testPark(false), undefined);
  const unbind = session.bind();
  const { device, buttons } = run();
  const zoom = (repeat = false) => keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyC", repeat }));
  zoom();
  assert(!session.focused);
  session.time.current = SKATE.presentation.dropDuration;
  session.game.input.set("up", true);
  session.update(.1, false);
  const before = { ...session.game.board };
  zoom();
  zoom(true);
  assert(session.focused);
  assert.deepEqual({ ...session.game.board }, before);
  assert.equal(session.signal.burst, 0);
  assert(session.game.input.held("up"));
  buttons[11].pressed = true;
  session.pad.poll([device], 20, false);
  session.pad.poll([device], 40, false);
  assert(!session.focused && session.usingPad);
  keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyH" }));
  assert(session.usingPad);
  zoom();
  assert(session.focused && session.usingKeyboard);
  session.game.input.set("crouch", true);
  session.pad.poll([], 45, false);
  assert(!session.paused && session.usingKeyboard && session.game.input.held("crouch"));
  session.game.input.set("crouch", false);
  session.togglePause();
  zoom();
  assert(session.focused);
  keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: "ArrowLeft" }));
  assert.equal(session.guide, 3);
  buttons[11].pressed = false;
  session.pad.poll([device], 60, true);
  buttons[5].pressed = true;
  session.pad.poll([device], 80, true);
  session.pad.poll([device], 100, true);
  assert.equal(session.guide, 0);
  assert(!session.game.input.held("crouch"));
  session.togglePause();
  keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyH" }));
  assert(!session.paused && session.game.input.trick === null);
  session.leave();
  assert(!session.focused);
  unbind();
}

{
  const { book, score } = new SkateSession(testPark(false), undefined);
  const trick = { type: "trick", name: "Nollie Double Kickflip", points: 510 } as const;
  score.accept(trick);
  score.accept({ type: "bail" });
  score.update(2);
  assert(!book.landed.has(trick.name));
  score.accept(trick);
  score.accept({ type: "land", speed: .3 });
  assert(!book.landed.has(trick.name));
  score.finish();
  const reloaded = new SkateSession(testPark(false), undefined).book;
  assert(reloaded.landed.has(trick.name));
  assert(!reloaded.landed.has("Double Kickflip"));
}

console.log("PASS: gamepad flicks, CRT zoom on C and R3, steering, rail, disconnect, combo grace, bail and persistent best.");
