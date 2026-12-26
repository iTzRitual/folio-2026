import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame } from "@/lib/skate/game";
import { SkatePad } from "@/lib/skate/pad";
import { readRecord, SkateScore } from "@/lib/skate/score";

const saved = new Map<string, string>();
Object.assign(globalThis, { localStorage: {
  getItem(key: string) { return saved.get(key); },
  setItem(key: string, value: string) { saved.set(key, value); },
} });

function run() {
  const calls: string[] = [];
  const score = new SkateScore({ score: 0, line: "" }, record => calls.push(record ? "record" : "bank"));
  const game = new SkateGame(false, event => score.accept(event));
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

for (const [name, path] of [
  ["Ollie", [[0, 0], [0, -1]]],
  ["Kickflip", [[-.1, .2], [-.72, -.69]]],
  ["Heelflip", [[.71, -.71]]],
  ["Pop Shove-it", [[-.8, .6], [-1, 0]]],
  ["360 Shove-it", [[-.8, .6], [-1, 0], [-.95, -.2], [0, -1]]],
  ["Varial Kickflip", [[-.8, .6], [-1, 0], [0, 0], [.65, -.75]]],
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
  const { game, axes, buttons, calls, step, device } = run();
  axes[0] = .11;
  step();
  assert.equal(game.input.x, 0);
  axes[0] = .65;
  step();
  assert(game.input.x > .5 && game.input.x < .65);
  buttons[7].pressed = true;
  axes[0] = 1;
  step(32);
  assert.equal(game.board.mode, "grind");
  buttons[2].pressed = true;
  step();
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
console.log("PASS: gamepad flicks, steering, rail, disconnect, combo grace, bail and persistent best.");
