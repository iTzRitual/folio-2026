import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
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

function clock() {
  let now = 0, tick = 0, gap = 0;
  let callback: (() => void) | undefined;
  const device = { index: 0, mapping: "standard", connected: true, axes: [0, 0, 0, 0], buttons: [{ pressed: false }] };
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

console.log("PASS: timed stick strokes, double and late catches across slow and uneven frames, raw input, pause and disconnect.");
