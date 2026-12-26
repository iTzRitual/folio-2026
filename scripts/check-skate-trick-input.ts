import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame } from "@/lib/skate/game";
import { SkateInput, type SkateFlick } from "@/lib/skate/input";
import { SkatePad } from "@/lib/skate/pad";
import { SkateScore } from "@/lib/skate/score";

type Move = [SkateFlick, boolean];

function drain(input: SkateInput) {
  const events: Move[] = [];
  for (let tick = 0; tick < 5; tick++) {
    if (input.trick) events.push([input.trick, input.nose]);
    input.finishTick();
  }
  return events;
}

{
  const original = { window: globalThis.window, document: globalThis.document };
  const keyboard = new EventTarget();
  Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
  const input = new SkateInput();
  const unbind = input.bind();
  function key(code: string, down: boolean, repeat = false) {
    const event = Object.assign(new Event(down ? "keydown" : "keyup", { cancelable: true }), { code, repeat });
    keyboard.dispatchEvent(event);
    assert(event.defaultPrevented);
  }
  function tap(code: string) {
    key(code, true);
    key(code, false);
  }
  try {
    for (const [code, trick] of [
      ["KeyJ", "kickflip"], ["KeyU", "heelflip"], ["KeyK", "shove"], ["KeyH", "frontShove"],
      ["KeyO", "360"], ["KeyY", "front360"], ["KeyI", "varial"],
    ] as const) {
      key("KeyV", true);
      assert(input.charging && input.nose && input.noseKey);
      input.finishTick();
      key(code, true);
      key(code, true, true);
      key(code, false);
      assert(!input.charging && input.noseKey);
      assert.deepEqual(drain(input), [[trick, true]]);
      key("KeyV", true, true);
      assert(!input.charging);
      input.flick("kickflip");
      key("KeyV", false);
      assert.deepEqual(drain(input), [["kickflip", true]], "A consumed V never produces an extra nollie");
      assert(!input.noseKey && !input.nose);
      tap(code);
      assert.deepEqual(drain(input), [[trick, false]]);
    }

    tap("KeyV");
    assert.deepEqual(drain(input), [["ollie", true]]);
    tap("KeyN");
    assert.deepEqual(drain(input), [["ollie", false]]);
    tap("KeyV");
    tap("KeyJ");
    assert.deepEqual(drain(input), [["kickflip", true]]);
    for (const code of ["KeyK", "KeyK", "KeyJ", "KeyH"]) tap(code);
    assert.deepEqual(drain(input), [["shove", false], ["shove", false], ["kickflip", false]]);

    key("KeyV", true);
    input.set("jump", true);
    input.cancelJump(true);
    assert(input.charging && input.noseKey);
    input.cancelJump();
    key("KeyV", false);
    assert(!input.charging && !input.trick);
    key("KeyW", true);
    key("KeyV", true);
    input.flick("frontShove");
    input.clear(true);
    assert(input.z === -1 && !input.charging && !input.noseKey && !input.trick);
    keyboard.dispatchEvent(new Event("blur"));
    assert.equal(input.z, 0);
  } finally {
    unbind();
    Object.assign(globalThis, original);
  }
}

{
  const input = new SkateInput();
  input.set("jump", true);
  input.set("nose", true);
  input.set("jump", false);
  assert(input.charging && input.nose && !input.trick);
  input.set("jump", true);
  input.set("nose", false);
  assert(input.charging && !input.nose && !input.trick);
  input.flick("kickflip", true);
  input.flick("front360", false);
  input.flick("varial", true);
  input.flick("ollie");
  assert.deepEqual(drain(input), [["kickflip", true], ["front360", false], ["varial", true]]);
}

function controller(input = new SkateInput(), advance?: (seconds: number) => void) {
  const events: Move[] = [];
  const calls: string[] = [];
  const pad = new SkatePad(input, on => calls.push(on ? "on" : "off"),
    () => calls.push("pause"), () => calls.push("leave"));
  const axes = [0, 0, 0, 0];
  const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false, touched: false }));
  const device = { connected: true, mapping: "standard" as const, axes, buttons };
  let time = 0;
  function frame(x = 0, y = 0, held: number[] = [], elapsed = 1000 / 60, paused = false) {
    axes[2] = x;
    axes[3] = y;
    buttons.forEach((button, index) => { button.pressed = held.includes(index); });
    pad.poll([device], time += elapsed, paused);
    if (input.trick) events.push([input.trick, input.nose]);
    if (advance) advance(elapsed / 1000);
    else input.finishTick();
  }
  return { input, events, calls, device, frame };
}

const timeout = SKATE.pad.windowMs + 1;
const A = 0, B = 1, X = 2;

for (const nose of [false, true]) {
  const pull = nose ? -1 : 1;
  for (const [trick, path] of [
    ["ollie", [[0, 0], [0, -1]]],
    ["kickflip", [[-.72, -.69]]],
    ["heelflip", [[.71, -.71]]],
    ["shove", [[-.8, .6], [-1, 0]]],
    ["frontShove", [[.8, .6], [1, 0]]],
    ["360", [[-.8, .6], [-1, 0], [0, -1]]],
    ["front360", [[.8, .6], [1, 0], [0, -1]]],
    ["varial", [[-.8, .6], [-1, 0], [0, 0], [.65, -.75]]],
  ] as const) {
    const { frame, input, events } = controller();
    frame(0, pull);
    assert(input.charging && input.nose === nose);
    for (const [x, y] of path) frame(x, y * pull);
    frame(0, 0, [], timeout);
    assert.deepEqual(events, [[trick, nose]]);
    assert(!input.charging);
  }
  for (const [button, trick] of [[X, "kickflip"], [B, "shove"]] as const) {
    const { frame, input, events } = controller();
    frame(0, pull);
    frame(0, pull, [button]);
    frame(0, pull, [button], timeout);
    frame(0, -pull);
    assert(!input.charging, "No new preload before the stick centers");
    frame();
    frame(0, -pull);
    frame(0, pull);
    frame(0, pull, [], timeout);
    assert.deepEqual(events, [[trick, nose], ["ollie", !nose]]);
    assert(!input.charging);
  }
  const { frame, events, input } = controller();
  frame(.7, .69 * pull);
  frame(0, 0, [], timeout);
  assert(!input.charging && !events.length);
}

{
  const { frame, events } = controller();
  for (const button of [X, X, B, X, B, B, X]) {
    frame(0, 0, [button]);
    frame(0, 0, [button]);
    frame();
  }
  frame(.8, 0, [X]);
  frame(.8, 0, [B]);
  frame();
  frame(0, 0, [B, X]);
  frame();
  assert.deepEqual(events.map(([move]) => move), [
    "kickflip", "kickflip", "shove", "kickflip", "shove", "shove", "kickflip",
    "heelflip", "frontShove", "shove", "kickflip",
  ]);
}

for (const simultaneous of [false, true]) {
  const { frame, events, input } = controller();
  frame(0, 1);
  frame(-1, 0);
  frame(0, -1, simultaneous ? [X] : []);
  frame(0, -1, [X]);
  frame(0, -1, [], timeout);
  assert.deepEqual(events, [["360", false], ["kickflip", false]]);
  assert(!input.charging);
}

{
  const { frame, events, input, calls, device } = controller();
  frame(0, -1);
  frame(0, -1, [8]);
  frame(0, 1);
  assert(!input.charging && !events.length);
  frame();
  frame(0, 0, [A]);
  frame(0, 0, [A, X]);
  frame();
  frame(0, -1);
  frame(0, -1, [9]);
  frame(0, 0, [], 16, true);
  frame(0, 0, [B], 16, true);
  device.connected = false;
  frame();
  assert.deepEqual(events, [["kickflip", false]]);
  assert.deepEqual(calls, ["on", "pause", "leave", "off", "pause"]);
}

for (const nose of [false, true]) {
  for (const [sequence, name] of [
    [[X, X], "Double Kickflip"], [[B, X], "Varial Kickflip"], [[B, B, X], "Tre Flip"],
  ] as const) {
    let banks = 0;
    const score = new SkateScore({ score: 0, line: "" }, () => banks++);
    const events: string[] = [];
    const game = new SkateGame(false, event => {
      events.push(event.type === "trick" ? event.name : event.type);
      score.accept(event);
    });
    const { frame, device } = controller(game.input, dt => {
      score.update(dt);
      game.update(dt);
    });
    device.axes[1] = -1;
    const y = nose ? -1 : 0;
    for (let i = 0; i < 12; i++) frame(0, y);
    for (const button of sequence) {
      for (let i = 0; i < 7; i++) frame(0, y, i < 3 ? [button] : []);
    }
    for (let i = 0; i < 65; i++) frame();
    assert.deepEqual(events, ["pop", (nose ? "Nollie " : "") + name, "land"]);
    assert.equal(banks, 1);
  }
}

console.log("PASS: keyboard and stick nollies, frontside scoops, three-tap sequences and stick rearming.");
