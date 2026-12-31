import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { FlickPointer } from "@/lib/skate/gesture";
import { SkateInput } from "@/lib/skate/input";
import { SkatePad } from "@/lib/skate/pad";
import { SkateSession } from "@/lib/skate/session";

type Path = [number, number, number][];
const kick: Path = [[0, 0, 0], [120, 0, 1], [370, 0, 1], [480, -.707, -.707], [530, 0, 0]];
const linked: Path = [...kick, [575, 0, 1], [640, -.707, -.707], [690, 0, 0]];
const late: Path = [[0, 0, 0], [120, 0, 1], [430, 0, 1], [550, 0, -1], [600, 0, 0],
  [630, 0, 0], [695, 0, 1], [770, -.707, -.707], [820, 0, 0]];

function sample(path: Path, time: number, axes: number[]) {
  const end = path.findIndex(([at]) => at >= time);
  if (end < 1) {
    axes[2] = axes[3] = 0;
    return;
  }
  const [a, x, y] = path[end - 1], [b, dx, dy] = path[end];
  const t = (time - a) / (b - a);
  axes[2] = x + (dx - x) * t;
  axes[3] = y + (dy - y) * t;
}

function controller(index = 0, mapping: GamepadMappingType = "standard", id = "Test pad") {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false }));
  return { index, id, mapping, connected: true, axes: [0, 0, 0, 0], buttons };
}

function clock() {
  let now = 0, tick = 0, gap = 0;
  let callback: (() => void) | undefined;
  const device = controller();
  const host = Object.assign(new EventTarget(), {
    setInterval(fn: () => void, delay: number) {
      assert(!callback && delay > 0);
      callback = fn;
      gap = delay;
      tick = now + gap;
      return 1;
    },
    clearInterval() { callback = undefined; },
  });
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const api = { getGamepads: () => device.connected ? [device] : [] };
  const globals = { window: host, document: doc, performance: { now: () => now }, navigator: api };
  const previous = Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true });
  const session = new SkateSession(false, undefined);
  session.time.current = SKATE.presentation.dropDuration;
  const close = session.bind();
  function frame(ms: number, move?: (time: number, axes: number[]) => void) {
    const next = now + ms;
    while (callback && tick <= next) {
      now = tick;
      tick += gap;
      move?.(now, device.axes);
      callback();
    }
    now = next;
    move?.(now, device.axes);
    session.update(ms / 1000, false);
  }
  function stop() {
    close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    assert(!callback);
  }
  return { frame, stop, session, host, device, doc, api, active: () => !!callback };
}

{
  const { frame, session, host, device, stop } = clock();
  const { input, board } = session.game;
  const key = (code: string, down: boolean, shiftKey = false, repeat = false) => {
    const event = Object.assign(new Event(down ? "keydown" : "keyup", { cancelable: true }), { code, shiftKey, repeat });
    host.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const raw = () => host.dispatchEvent(Object.assign(new Event("gamepadrawinputchanged"), { gamepad: device }));
  try {
    frame(20);
    assert(!session.usingPad);
    assert(key("KeyW", true));
    for (const sign of [-1, 1, -1, 1]) {
      device.axes = [.29 * sign, .32, .32, -.34 * sign];
      frame(25);
      assert(session.usingKeyboard && input.held("up") && !input.x && !input.manualEnd && !input.charging);
      assert.equal(input.trace.phase, "idle");
    }
    assert(board.vx > 0);
    device.axes.fill(0);
    device.buttons[0].pressed = true;
    raw();
    assert(key("KeyD", true));
    frame(25);
    assert(session.usingKeyboard && input.held("up") && input.held("right"));
    device.buttons[0].pressed = false;
    frame(25);
    device.buttons[0].pressed = true;
    device.axes[0] = -.72;
    frame(25);
    assert(session.usingPad && input.held("up") && !input.held("right") && input.x < -.5);
    key("KeyD", true, false, true);
    key("KeyW", false);
    key("KeyD", false);
    key("KeyH", true);
    host.dispatchEvent(new Event("pointermove"));
    assert(session.usingPad && input.held("up"));
    assert(key("KeyE", true));
    frame(32);
    assert(session.usingKeyboard && input.held("lip") && !input.z && !input.x && !input.push);
    assert(key("KeyE", false));
    assert(input.lipReleased);
    frame(25);
    assert(!input.lipReleased && !session.usingPad);
    device.axes[3] = 1;
    frame(25);
    assert(session.usingPad && input.charging && !input.held("up") && !input.x);
    host.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 2, shiftKey: true }));
    const pointer = new FlickPointer(input, true);
    pointer.sample(2, 20, 20);
    frame(25);
    assert(!session.usingPad && !input.charging && !input.trick && input.manualEnd === -1);
    pointer.cancel();
    assert(!input.manualEnd && !input.correction);
    device.axes.fill(0);
    device.buttons[0].pressed = false;
    frame(25);
    key("ShiftLeft", true, true);
    assert(key("KeyG", true, true));
    key("ShiftLeft", false);
    assert(input.manualEnd === -1 && !input.pressed("swap"));
    assert(key("KeyG", false));
    assert(!input.manualEnd);
    key("ShiftRight", true, true);
    pointer.sample(2, 20, 20);
    key("ShiftRight", false);
    assert(input.manualEnd === -1 && !input.pressed("swap"));
    pointer.sample(0, 20, 20);
    assert(!input.manualEnd);
    device.connected = false;
    frame(24);
    assert(!session.paused && session.usingKeyboard);
    device.connected = true;
    frame(25);
    device.buttons[7].pressed = true;
    frame(25);
    assert(session.usingPad && input.held("lip"));
    device.connected = false;
    frame(24);
    assert(session.paused && session.usingKeyboard && !input.wants("lip") && !input.lipReleased);
  } finally { stop(); }
}

{
  const input = new SkateInput();
  const activity: number[] = [];
  const pad = new SkatePad(input, () => {}, () => {}, () => {}, () => activity.push(pad.deviceIndex));
  const device = controller(0, "");
  device.axes = [0, 0, -1, -1];
  pad.poll([device], 0, false);
  pad.poll([device], 16, false);
  assert(!activity.length && !input.charging && !input.z && !input.x);
  device.axes.fill(0);
  pad.poll([device], 32, false);
  device.buttons[0].value = 1;
  pad.poll([device], 48, false);
  pad.poll([device], 64, false);
  assert(input.held("up"));
  assert.deepEqual(activity, [0]);
  device.buttons[0].value = 0;
  pad.poll([device], 80, false);
  assert(!input.held("up") && input.push > 0);
}

for (const [id, forward, right, vertical] of [
  ["Generic", 0, 2, 3], ["Vendor: 054c", 1, 2, 5], ["Xbox", 0, 3, 4],
] as const) {
  const input = new SkateInput();
  const chosen: boolean[] = [];
  const pad = new SkatePad(input, connected => chosen.push(connected), () => {}, () => {});
  const spare = controller();
  const device = controller(1, "", id);
  const devices = [spare, device];
  if (id === "Xbox") device.axes = [0, 0, -1, 0, 0, -1, 0, 0];
  if (id === "Vendor: 054c") device.axes = [0, 0, 0, -1, -1, 0];
  pad.poll(devices, 0, false);
  assert(!input.charging && !input.x && !input.z);
  device.buttons[forward].pressed = true;
  device.axes[0] = .8;
  pad.poll(devices, 16, false);
  assert(pad.deviceIndex === 1 && input.held("up") && input.x > .7 && !input.charging);
  device.axes[vertical] = 1;
  pad.poll(devices, 32, false);
  assert(input.charging && !input.nose);
  device.axes[vertical] = -.7;
  device.axes[right] = -.7;
  pad.poll(devices, 48, false);
  assert.equal(input.trick, "kickflip");
  device.connected = false;
  pad.poll(devices, 64, false);
  assert(!input.trick && !input.charging && !input.x && !input.z && !input.push);
  assert.deepEqual(chosen, [true, false]);
}

{
  const input = new SkateInput();
  const choices: number[][] = [];
  const pad = new SkatePad(input, () => {}, () => {}, () => {});
  const device = controller(0, "", "DualSense");
  pad.choose = (x, y) => choices.push([x, y]);
  device.axes = [0, 0, 0, -1, -1, 0, 0, 0, 0, 9 / 7];
  pad.poll([device], 0, true);
  device.axes[9] = -3 / 7;
  pad.poll([device], 16, true);
  pad.poll([device], 32, true);
  device.axes[9] = 1 / 7;
  pad.poll([device], 48, true);
  assert.deepEqual(choices, [[1, 0], [0, 1]]);
  assert(!input.x && !input.z && !input.charging);
}

for (const frames of [[100], [50], [1000 / 60], [16, 54, 10, 75, 27, 90, 40]]) {
  for (const phase of [2, 17, 33, 54, 74, 91]) {
    for (const [path, names] of [[kick, ["Kickflip"]], [linked, ["Double Kickflip"]], [late, ["Ollie", "Late Kickflip"]]] as const) {
      const { frame, session, stop } = clock();
      try {
        const move = (at: number, axes: number[]) => sample(path, Math.floor(at / 8) * 8 - 180 - phase, axes);
        for (let at = 0, i = 0; at < 2100; i++) {
          const time = frames[i % frames.length];
          frame(time, move);
          at += time;
        }
        assert.deepEqual(session.score.tricks, names, JSON.stringify({ frames, phase, names }));
        assert(session.score.total > 0);
        assert.equal(session.game.input.trace.source, "pad");
      } finally { stop(); }
    }
  }
}

{
  const { active, session, device, frame, doc, host, api, stop } = clock();
  const { input, board } = session.game;
  try {
    device.connected = false;
    frame(20);
    assert(!active());
    device.connected = true;
    frame(20);
    assert(active());
    for (const [x, y] of [[0, 1], [-.71, -.71], [0, 0]]) {
      device.axes[2] = x;
      device.axes[3] = y;
      host.dispatchEvent(Object.assign(new Event("gamepadrawinputchanged"), { gamepad: device }));
    }
    frame(50);
    assert.equal(input.trace.label, "Kickflip");
    assert.equal(board.mode, "air");
    session.togglePause();
    assert(!active());
    const height = board.y;
    frame(100);
    assert.equal(board.y, height);
    session.togglePause();
    frame(25);
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    assert(session.paused && !active());
    doc.hidden = false;
    session.togglePause();
    frame(25);
    device.connected = false;
    frame(50);
    assert(session.paused && !active() && !input.charging);
    device.connected = true;
    session.togglePause();
    frame(50);
    assert(active());
    api.getGamepads = () => { throw new Error("Gamepad permission denied"); };
    frame(25);
    assert(!active());
    session.leave();
  } finally { stop(); }
}

console.log("PASS: deliberate device changes, raw pad layouts, timed strokes, slow and uneven frames, pause and disconnect.");
