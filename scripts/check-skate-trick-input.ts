import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { FLIPS } from "@/config/skateTricks";
import { BalanceDrag, FlickDrag, FlickPointer, moveLabel } from "@/lib/skate/gesture";
import { SkateGame } from "@/lib/skate/game";
import { SkateInput, type SkateFlick } from "@/lib/skate/input";
import { flickKeys } from "@/lib/skate/keyboard";
import { SkatePad } from "@/lib/skate/pad";
import { SkateScore } from "@/lib/skate/score";
import { SkateSession } from "@/lib/skate/session";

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
  const events: string[] = [];
  const game = new SkateGame(false, event => events.push(event.type === "trick" ? event.name : event.type));
  const { input } = game;
  const unbind = input.bind();
  function key(code: string, down: boolean, repeat = false) {
    const event = Object.assign(new Event(down ? "keydown" : "keyup", { cancelable: true }), { code, repeat });
    keyboard.dispatchEvent(event);
    return event.defaultPrevented;
  }
  try {
    for (const code of ["KeyN", "KeyV", "KeyH", "KeyY", "KeyM", "KeyQ"]) {
      assert(!key(code, true) && !key(code, true, true) && !key(code, false));
      assert(!input.charging && !input.wants("manual") && !input.wants("lip"));
      assert.deepEqual(drain(input), []);
    }
    for (const [code, action] of [
      ["KeyW", "up"], ["KeyA", "left"], ["KeyS", "down"], ["KeyD", "right"],
      ["Space", "crouch"], ["KeyG", "manual"], ["KeyE", "lip"], ["KeyR", "reset"],
    ] as const) {
      assert(key(code, true));
      assert(input.pressed(action) && input.held(action));
      input.finishTick();
      assert(key(code, true, true) && !input.pressed(action));
      assert(key(code, false) && !input.held(action));
      assert.equal(input.lipReleased, action === "lip");
      assert.deepEqual(drain(input), []);
    }
    for (const code of ["ShiftLeft", "ShiftRight"]) {
      assert(!key(code, true) && !input.pressed("swap"));
      assert(!key("Tab", true) && !key(code, false) && !input.pressed("swap"));
      assert(!key(code, true) && !key(code, false) && input.pressed("swap"));
      input.finishTick();
    }
    for (const [code, nose] of [["KeyK", false], ["KeyI", true]] as const) {
      for (const move of ["ollie", ...Object.keys(FLIPS)] as SkateFlick[]) {
        game.reset();
        events.length = 0;
        assert(key(code, true) && input.charging && input.nose === nose);
        for (let frame = 0; frame < 24; frame++) game.update(1 / 60);
        assert.equal(game.board.charge, 1);
        assert.equal(input.railWeight, nose ? 1 : -1);
        for (const letter of flickKeys(move)) {
          key("Key" + letter, true);
          key("Key" + letter, true, true);
          key("Key" + letter, false);
        }
        assert.equal(input.trick, null);
        assert(key(code, false) && !input.charging);
        for (let frame = 0; frame < 60; frame++) game.update(1 / 60);
        assert.deepEqual(events, ["pop", moveLabel(move, nose), "land"]);
      }
      key(code, true);
      input.cancelJump();
      key(code, false);
      assert.deepEqual(drain(input), []);
    }
    for (const [code, move] of [["KeyJ", "kickflip"], ["KeyL", "heelflip"], ["KeyU", "shove"], ["KeyO", "frontShove"]]) {
      key(code, true);
      key(code, true, true);
      key(code, false);
      assert.deepEqual(drain(input), [[move, false]]);
    }
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey", "isComposing"]) {
      for (const code of ["KeyK", "KeyJ", "KeyG", "KeyE", "Space", "KeyR"]) {
        const event = Object.assign(new Event("keydown", { cancelable: true }), { code, [modifier]: true });
        if (code === "KeyG" && modifier === "shiftKey") {
          assert(!keyboard.dispatchEvent(event));
          assert.equal(input.manualEnd, -1);
          assert(key("KeyG", false));
          assert.equal(input.manualEnd, 0);
          continue;
        }
        assert(keyboard.dispatchEvent(event));
      }
      assert(!input.charging && !input.held("crouch") && !input.held("lip") && !input.held("manual") && !input.pressed("reset"));
      assert.deepEqual(drain(input), []);
    }
    for (const [arrow, letter, sign] of [["ArrowLeft", "KeyA", -1], ["ArrowRight", "KeyD", 1]] as const) {
      key(arrow, true);
      assert.equal(input.x, sign);
      assert.equal(input.spinX, 0);
      input.stick(-sign * .6, 0);
      assert.equal(input.spinX, -sign * .6);
      input.stick(0, 0);
      key(letter, true);
      key(letter, false);
      assert.equal(input.spinX, sign, "An A/D tap survives between frames even with its arrow held");
      drain(input);
      assert.equal(input.x, sign);
      assert.equal(input.spinX, 0);
      key(letter, true);
      key(arrow, false);
      input.clear(true);
      assert.equal(input.spinX, sign);
      key(letter, false);
      assert.equal(input.spinX, 0);
      key(arrow, true);
      key(arrow, false);
      assert.equal(input.x, sign);
      assert.equal(input.spinX, 0, "A buffered arrow steers on the ground only");
      drain(input);
    }
    input.set("left", true);
    assert.equal(input.spinX, -1);
    input.clear();
    assert.equal(input.spinX, 0);
    key("KeyW", true);
    const stale = new FlickDrag(input);
    stale.add(40, 120);
    stale.add(40, 20);
    input.clear(true);
    stale.finish();
    assert(input.z === -1 && !input.charging && !input.trick);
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
  return { input, events, calls, device, frame, pad };
}

const timeout = SKATE.pad.windowMs + 1;
const A = 0, B = 1, X = 2;

{
  const { pad, frame, events, calls } = controller();
  const pick: number[][] = [];
  pad.choose = (x, y) => pick.push([x, y]);
  pad.pin = () => calls.push("pin");
  frame(0, 0, [X]);
  frame();
  const paused = (...buttons: number[]) => frame(0, 0, buttons, 16, true);
  paused(13);
  paused(13);
  paused(15);
  paused(X);
  paused(X);
  paused();
  paused(X);
  paused();
  paused(A, X);
  paused(X);
  paused();
  paused(B, X);
  paused();
  paused(9, X);
  assert.deepEqual(pick, [[0, 1], [1, 0]]);
  assert.deepEqual(calls, ["on", "pin", "pin", "pause", "leave", "pause"]);
  assert.deepEqual(events, []);
}

{
  const { frame, input, events, pad, calls } = controller();
  const { trace } = input;
  frame(0, 1);
  frame(-.7, -.7);
  frame();
  const id = trace.id, points = trace.points.slice();
  for (const [x, y] of [[.18, 0], [.13, .13], [0, -.2], [0, 0]]) frame(x, y);
  for (const noise of [0, 2, 6]) {
    const click = new FlickDrag(input);
    click.add(120, 35);
    click.add(120 + noise, 35 - noise, true);
    click.preview();
    frame();
    click.finish();
    assert(!input.charging && !input.trick);
    assert.equal(trace.phase, "released");
    assert.equal(trace.id, id);
    assert.equal(trace.label, "Kickflip");
    assert.deepEqual(trace.points, points);
  }
  assert(trace.age >= 8 * SKATE.ride.tick);
  assert.deepEqual(events, [["kickflip", false]]);
  const next = new FlickDrag(input);
  next.add(40, 100);
  next.add(44, 96);
  assert.equal(trace.id, id);
  next.add(65, 75);
  assert.equal(next.preview(), "Heelflip");
  assert.equal(trace.phase, "drawing");
  assert.equal(trace.source, "mouse");
  assert(trace.id > id && trace.points.length === 3);
  next.finish(true);
  pad.reset();
  frame(.13, .13);
  frame(.13, .13, [9]);
  assert.deepEqual(calls, ["on", "pause"]);
}

for (const [x, y] of [[.06, 0], [.17, .17], [.25, 0], [0, .31]]) {
  for (const scoop of [false, true]) {
    const { frame, input, events } = controller();
    frame(0, 1);
    if (scoop) frame(-1, 0);
    for (let i = 0; i < 12; i++) frame(i % 2 ? x : -x, y);
    assert(!input.charging, "Drift must not extend an abandoned preload or scoop indefinitely");
    assert.deepEqual(events, scoop ? [["shove", false]] : []);
    assert.equal(input.trace.phase, scoop ? "released" : "idle");
  }
}

for (const nose of [true, false]) {
  for (const [move, rebound] of [
    ["ollie", [[0, .417], [0, -.139], [0, -.694], [0, -.7], [0, -.033]]],
    ["kickflip", [[-.16, .43], [-.3, -.15], [-.45, -.52], [-.07, -.09]]],
    [null, [[0, .72], [0, .25], [0, -.18], [0, .04]]],
    [null, [[0, .5], [0, -.58], [0, -.08]]],
  ] as const) {
    const { frame, input, events } = controller();
    const sign = nose ? -1 : 1;
    const poll = (x: number, y: number) => frame(x, y * sign, [], 1000 / 30);
    for (let i = 0; i < 6; i++) poll(0, 1);
    for (const [x, y] of rebound) poll(x, y);
    for (let i = 0; i < 8; i++) poll(0, 0);
    assert(!input.charging);
    assert.deepEqual(events, move ? [[move, nose]] : []);
  }
}

{
  const original = { window: globalThis.window, document: globalThis.document };
  const keyboard = new EventTarget();
  Object.assign(globalThis, { window: keyboard, document: new EventTarget() });
  const session = new SkateSession(false, undefined);
  const unbind = session.bind();
  const { input } = session.game;
  const { trace } = input;
  const pointer = new FlickPointer(input);
  const key = (code: string) => keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code }));
  session.time.current = SKATE.presentation.dropDuration;
  try {
    pointer.sample(1, 120, 120);
    pointer.sample(0, 60, 60);
    session.update(.1, false);
    const { age, id } = trace, path = trace.points.slice();
    key("KeyP");
    assert(session.paused);
    session.update(4, false);
    key("KeyP");
    assert(!session.paused);
    assert.equal(trace.phase, "released");
    assert.equal(trace.age, age);
    assert.equal(trace.label, "Kickflip");
    assert.deepEqual(trace.points, path);
    session.update(.1, false);
    assert(trace.age > age);
    pointer.sample(1, 140, 120);
    pointer.sample(1, 200, 60);
    assert(trace.id > id);
    assert.equal(trace.phase, "drawing");
    key("KeyP");
    assert.equal(trace.phase, "idle");
    key("KeyP");
    pointer.sample(0, 200, 60);
    assert(!input.charging && !input.trick);
    pointer.sample(1, 120, 120);
    pointer.sample(0, 120, 60);
    key("KeyR");
    session.update(.1, false);
    assert.equal(trace.phase, "idle");
    pointer.sample(1, 120, 120);
    pointer.sample(0, 120, 60);
    session.update(.1, false);
    keyboard.dispatchEvent(new Event("blur"));
    assert(session.paused);
    assert.equal(trace.phase, "released");
    session.leave();
    assert.equal(trace.phase, "idle");
  } finally {
    unbind();
    Object.assign(globalThis, original);
  }
}

for (const first of [1, 2]) {
  const input = new SkateInput();
  const pointer = new FlickPointer(input);
  pointer.sample(first, 200, 300);
  pointer.sample(3, 200, 300);
  pointer.sample(3, 200, 365);
  assert.equal(pointer.sample(2, 200, 365)?.label, "Nollie");
  pointer.sample(2, 200, 364);
  assert(input.held("manual") && !input.wants("lip"));
  assert.equal(input.trace.label, "Nollie");
  pointer.sample(2, 200, 400);
  assert(input.held("manual") && !input.wants("lip"));
  pointer.sample(0, 200, 400);
  pointer.cancel();
  assert.deepEqual(drain(input), [["ollie", true]]);
}

for (const remaining of [1, 2]) {
  const input = new SkateInput();
  const pointer = new FlickPointer(input);
  pointer.sample(2, 240, 260);
  pointer.sample(2, 240, 305);
  pointer.sample(3, 240, 305, [{ clientX: 310, clientY: 210 }]);
  assert(input.held("manual") && input.charging);
  assert.equal(pointer.sample(3, 186, 233)?.label, "Kickflip");
  pointer.sample(remaining, 186, 233);
  assert.equal(input.held("manual"), remaining === 2);
  assert.equal(input.charging, remaining === 1);
  pointer.sample(0, 186, 233);
  pointer.cancel();
  assert.equal(input.trace.label, "Kickflip");
  assert.deepEqual(drain(input), [["kickflip", false]]);
}

for (const manual of [true, false]) {
  const input = new SkateInput();
  const pointer = new FlickPointer(input);
  pointer.sample(2, 110, 150);
  if (manual) pointer.sample(2, 110, 185);
  pointer.sample(3, 110, 185);
  pointer.sample(3, 50, 125);
  pointer.cancel();
  assert(!input.wants("manual") && !input.wants("lip") && !input.charging);
  assert.equal(input.trace.phase, "idle");
  assert.deepEqual(drain(input), []);
}

{
  const input = new SkateInput();
  const stale = new FlickDrag(input);
  stale.add(100, 100);
  const next = new FlickDrag(input);
  next.add(90, 90);
  stale.add(100, 30);
  stale.finish();
  assert(input.charging && !input.trick);
  next.add(40, 20);
  next.finish();
  stale.finish();
  next.finish();
  assert.deepEqual(drain(input), [["kickflip", false]]);
}

for (const nose of [false, true]) {
  const pull = nose ? -1 : 1;
  const { frame, input, events } = controller();
  frame(0, pull);
  assert(input.charging && input.nose === nose);
  for (const button of [X, B, A]) {
    frame(0, pull, [button]);
    frame(0, pull, [], timeout);
    assert(input.charging && input.nose === nose);
  }
  frame(0, -pull);
  frame(0, -pull, [A, X, B], timeout);
  assert(!input.charging, "No new preload before the stick centers");
  frame();
  frame(0, -pull);
  frame(0, pull);
  frame();
  assert.deepEqual(events, [["ollie", nose], ["ollie", !nose]]);
  frame(.7, .69 * pull);
  frame(0, 0, [], timeout);
  assert(!input.charging && input.trace.phase === "idle");
  assert.equal(events.length, 2);
}

{
  const { frame, events, input, calls, device } = controller();
  for (const button of [X, A, B]) {
    frame(0, 0, [button]);
    frame(.8, 0, [button]);
    frame();
    assert(!input.charging);
  }
  frame(0, 0, [6]);
  assert(!input.manualEnd && !input.held("lip"));
  frame(0, 0, [7]);
  assert(input.held("lip") && !input.wants("manual"));
  frame(0, -1);
  frame(0, -1, [8]);
  frame(0, 1);
  assert(!input.charging && !events.length);
  frame();
  frame(0, -1);
  frame(0, -1, [9]);
  frame(0, 0, [], 16, true);
  frame(0, 0, [A], 16, true);
  frame(0, 0, [], 16, true);
  frame(0, 0, [B], 16, true);
  device.connected = false;
  frame();
  assert.deepEqual(events, []);
  assert.deepEqual(calls, ["on", "pause", "pause", "leave", "off", "pause"]);
}

{
  const input = new SkateInput();
  const { trace } = input;
  const stroke = new FlickDrag(input);
  stroke.add(120, 120);
  stroke.add(100, 160);
  stroke.add(40, 220);
  stroke.preview();
  assert.equal(trace.phase, "drawing");
  assert.equal(trace.source, "mouse");
  assert.equal(trace.label, "Nollie Kickflip");
  assert.deepEqual(trace.points[0], { x: 0, y: 0 });
  assert(Math.abs(trace.points[1].x + .2) < 1e-8 && Math.abs(trace.points[1].y - .4) < 1e-8);
  assert.deepEqual(trace.points.at(-1), { x: -.8, y: 1 });
  input.finishTick();
  assert.equal(trace.age, SKATE.ride.tick);
  stroke.finish();
  assert.equal(trace.phase, "released");
  assert.equal(trace.age, 0);
  assert.equal(trace.duration, 3.2);
  for (let i = 0; i < 3.1 / SKATE.ride.tick; i++) input.finishTick();
  assert.equal(trace.phase, "released");
  for (let i = 0; i < .12 / SKATE.ride.tick; i++) input.finishTick();
  assert.equal(trace.phase, "idle");
  assert.equal(trace.points.length, 0);
}

{
  const { input, events, frame } = controller();
  const { trace } = input;
  frame(.02, .35);
  frame(0, .98);
  frame(-.8, .53);
  frame(-1, 0, [], 450);
  assert.equal(trace.phase, "drawing");
  assert.equal(trace.source, "pad");
  assert.deepEqual(trace.points.map(p => [p.x, p.y]), [[0, 0], [.02, .35], [0, .98], [-.8, .53], [-1, 0]]);
  assert(input.charging && !events.length);
  frame(-.66, -.75);
  frame(-.23, -.96);
  assert.equal(trace.label, "360 Shove-it");
  assert.equal(trace.phase, "released");
  frame();
  const id = trace.id;
  frame(0, .8);
  assert(trace.id > id && trace.points.length === 2);
  frame();
  frame(0, 0, [], timeout);
  assert.deepEqual(events, [["360", false]]);
  assert.equal(trace.phase, "idle");
}

{
  const events: string[] = [];
  const game = new SkateGame(false, event => events.push(event.type === "trick" ? event.name : event.type));
  const { input, board } = game;
  input.set("up", true);
  for (let i = 0; i < 20; i++) game.update(1 / 60);
  const drag = new BalanceDrag(input, 120, 60);
  assert(input.held("manual") && !input.held("lip"));
  game.update(1 / 60);
  assert.equal(board.mode, "manual");
  drag.add(126, 67);
  drag.add(176, 85);
  assert(input.correction > 0);
  drag.add(122, 94);
  assert(input.held("manual") && !input.wants("lip"));
  drag.add(120, 52);
  assert(input.correction < 0);
  for (let i = 0; i < 20; i++) game.update(1 / 60);
  assert.equal(board.mode, "manual");
  assert.equal(input.manualEnd, 1);
  assert.equal(input.trace.phase, "idle");
  drag.finish();
  game.update(1 / 60);
  assert.equal(board.mode, "ride");
  assert(!input.charging && !input.held("lip") && !input.correction);
  assert(events.includes("Manual") && !events.includes("pop"));
}

{
  const { pad, input, device, frame, events } = controller();
  const scroll: number[] = [];
  pad.scroll = direction => scroll.push(direction);
  device.axes[1] = -.12;
  frame(0, 0, [], 16, true);
  device.axes[1] = -.7;
  frame(0, 0, [], 16, true);
  frame(0, 0, [13], 16, true);
  frame(0, 0, [12], 16, true);
  assert.deepEqual(scroll, [-.7, 1, -1]);
  assert(!input.z && !events.length);
}

for (const sign of [-1, 1]) {
  const { frame, input, events } = controller();
  frame(0, sign);
  frame(-1, 0);
  for (let i = 1; i <= 18; i++) {
    const angle = i * Math.PI / 36;
    frame(-Math.cos(angle), -sign * Math.sin(angle));
  }
  frame();
  assert.deepEqual(events, [["360", sign < 0]], "Rolling around the rim must not fire an early varial");
  frame(0, sign);
  frame(1, 0);
  frame(.62, .05);
  frame(.19, .02);
  frame();
  frame(0, 0, [], 80);
  assert.deepEqual(events.at(-1), ["frontShove", sign < 0]);
  const shove = input.trace.points.at(-1)!;
  assert.deepEqual([shove.x, shove.y], [1, 0]);
  assert((shove.energy ?? 0) > .6);
  frame(0, sign);
  frame(-.96, .05);
  for (let i = 1; i <= 11; i++) frame(-.96 + 1.92 * i / 11, 0, [], 1000 / 30);
  frame(-.71, -.7 * sign);
  frame();
  assert.deepEqual(events.at(-1), ["doubleKick", sign < 0]);
  const kick = input.trace.points.at(-1)!;
  assert.deepEqual([kick.x, kick.y], [-.71, -.7 * sign]);
}

{
  const { frame, input, events } = controller();
  frame(0, 1);
  const stroke = new FlickDrag(input);
  stroke.add(30, 60);
  frame(0, -1);
  stroke.add(-20, 10);
  assert.equal(stroke.preview(), "Kickflip");
  stroke.finish();
  frame();
  assert.deepEqual(events, [["kickflip", false]]);
  assert.equal(input.trace.source, "mouse");
  const assist = new BalanceDrag(input, 0, 0);
  assist.finish();
  assert.equal(input.trace.label, "Kickflip");
}

const recipes = {
  ollie: "DU", kickflip: "DK", heelflip: "DH",
  shove: "DL", frontShove: "DR", "360": "DLU", front360: "DRU",
  varial: "DLK", inward: "DLH", hard: "DRK", varialHeel: "DRH",
  tre: "DLDLK", inward360: "DLDLH", hard360: "DRDRK", laser: "DRDRH",
  doubleKick: "DLRK", doubleHeel: "DLRH", nightmare: "DLDLRK", daydream: "DRDRLH",
  tripleKick: "DLRLK", tripleHeel: "DLRLH",
} as const satisfies Record<SkateFlick, string>;

type Point = [number, number];
const padTargets: Record<string, Point> = {
  D: [0, 1], U: [0, -1], L: [-1, 0], R: [1, 0], K: [-.71, -.7], H: [.71, -.7],
};
const mouseTargets: Record<string, Point> = {
  D: [0, 62], U: [0, -64], L: [-72, 60], R: [72, 60], K: [-68, -53], H: [68, -53],
};

function play(device: "mouse" | "pad", fps: number) {
  const events: string[] = [];
  let banks = 0;
  const score = new SkateScore({ score: 0, line: "" }, () => banks++);
  const game = new SkateGame(false, event => {
    events.push(event.type === "trick" ? event.name : event.type);
    score.accept(event);
  });
  const { input } = game;
  const dt = 1 / fps;
  function tick() {
    score.update(dt);
    game.update(dt);
  }
  const pad = controller(input, tick);
  let balance: BalanceDrag | undefined;
  let buttons: number[] = [];
  function drive(on: boolean) {
    if (device === "pad") buttons = on ? [A] : [];
    else input.set("up", on);
  }
  function manual(on: boolean) {
    if (device === "pad") pad.device.axes[1] = on ? 1 : 0;
    else if (on) balance = new BalanceDrag(input, 220, 100);
    else balance?.finish();
  }
  function idle(seconds: number) {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      if (device === "mouse") tick();
      else pad.frame(0, 0, buttons, dt * 1000);
    }
  }
  function draw(move: SkateFlick, nose: boolean, speed = .1, charge = 0) {
    const sign = nose ? -1 : 1;
    const mouse = device === "mouse" ? new FlickDrag(input) : null;
    const targets = mouse ? mouseTargets : padTargets;
    const sample = (x: number, y: number) => {
      if (!mouse) return pad.frame(x, y * sign, buttons, dt * 1000);
      mouse.add(420 + x, 280 + y * sign);
      mouse.preview();
      tick();
    };
    mouse?.add(420, 280);
    let [x, y] = [0, 0];
    const count = Math.max(2, Math.round(speed * fps));
    for (const step of recipes[move]) {
      const [tx, ty] = targets[step];
      const rim = !mouse && Math.abs(x) === 1 && step === "U";
      for (let frame = 1; frame <= count; frame++) {
        const f = frame / count;
        if (rim) sample(x * Math.cos(f * Math.PI / 2), -Math.sin(f * Math.PI / 2));
        else sample(x + (tx - x) * f, y + (ty - y) * f);
      }
      if (!x && !y) for (let frame = 0; frame < Math.round(charge * fps); frame++) sample(tx, ty);
      x = tx;
      y = ty;
    }
    if (mouse) {
      mouse.finish();
      tick();
    } else {
      idle(move === "shove" || move === "frontShove" ? .07 : dt);
    }
  }
  return { draw, drive, manual, idle, input, events, score, banks: () => banks };
}

for (const device of ["mouse", "pad"] as const) {
  for (const fps of [30, 60]) {
    for (const nose of [false, true]) {
      for (const move of Object.keys(recipes) as SkateFlick[]) {
        const run = play(device, fps);
        run.draw(move, nose, .1, move === "tripleKick" || move === "tripleHeel" ? .2 : 0);
        const name = moveLabel(move, nose);
        const label = JSON.stringify({ device, fps, nose, move, events: run.events });
        assert.equal(run.input.trace.label, name, label);
        assert.equal(run.input.trace.phase, "released", label);
        assert(!run.input.charging);
        run.idle(1.2);
        assert.deepEqual(run.events, ["pop", name, "land"], label);
        assert.equal(run.banks(), 1);
        assert.equal(run.score.total, move === "ollie" ? nose ? 100 : 60 : FLIPS[move].points + (nose ? 70 : 0));
      }
    }
  }
  {
    const run = play(device, 60);
    run.drive(true);
    run.draw("kickflip", false);
    run.idle(.26);
    run.manual(true);
    run.idle(.25);
    run.draw("heelflip", false);
    run.manual(false);
    run.drive(false);
    run.idle(1.2);
    assert.deepEqual(run.score.tricks, ["Kickflip", "Manual", "Heelflip"]);
    assert.equal(run.score.multiplier, 3);
    assert.equal(run.banks(), 1);
    assert(run.score.total > 0);
  }
  for (const move of ["kickflip", "heelflip", "shove", "frontShove"] as const) {
    const run = play(device, 60);
    run.draw("ollie", false, .09, .3);
    run.idle(.05);
    run.draw(move, false, .065);
    run.idle(1.2);
    assert.deepEqual(run.events, ["pop", "Ollie", "Late " + FLIPS[move].name.replace("Pop ", ""), "land"]);
    assert.equal(run.banks(), 1);
  }
  for (const [first, second, result] of [
    ["kickflip", "kickflip", "Double Kickflip"],
    ["shove", "kickflip", "Varial Kickflip"],
    ["frontShove", "heelflip", "Varial Heelflip"],
    ["360", "kickflip", "Tre Flip"],
  ] as const) {
    const run = play(device, 60);
    run.draw(first, true, .1, .2);
    run.draw(second, false, .065);
    run.idle(1.2);
    assert.deepEqual(run.events, ["pop", "Nollie " + result, "land"]);
    assert.equal(run.banks(), 1);
  }
}

console.log("PASS: 42 keyboard tricks, 42 mouse and stick gestures at 30/60 FPS, linked and late flips, live traces, balance and control boundaries.");
