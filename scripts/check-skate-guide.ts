import assert from "node:assert/strict";
import { FLIPS } from "@/config/skateTricks";
import { combos, describeGesture, flicks, guideDevice, moveOf, previewRoute, strokeBeats } from "@/lib/skate/guide";
import { FlickDrag } from "@/lib/skate/gesture";
import { flickKeys, nextFlick, type SkateFlick } from "@/lib/skate/keyboard";
import { SkateInput } from "@/lib/skate/input";
import { SkatePad } from "@/lib/skate/pad";
import type { SkateSession } from "@/lib/skate/session";
import { pinLimit, ridingHints } from "@/components/Skate/guidePins";
import { tracePath, traceScale } from "@/components/Skate/StrokeReplay";

const advanced = Object.keys(FLIPS).filter(id => !["shove", "frontShove", "360", "front360", "kickflip", "heelflip"].includes(id));
assert.deepEqual(combos.map(([id]) => id).sort(), advanced.sort());

{
  const input = new SkateInput();
  const pages: number[] = [], scroll: number[] = [], chosen: number[][] = [];
  const pad = new SkatePad(input, () => {}, () => {}, () => {}, undefined, undefined, undefined, delta => pages.push(delta));
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false }));
  const device = { connected: true, mapping: "standard" as const, axes: [0, 0, 0, 0], buttons };
  let time = 0;
  const tick = () => pad.poll([device], time += 16, true);
  function press(id: number) {
    buttons[id].pressed = true;
    for (let i = 0; i < 10; i++) tick();
    buttons[id].pressed = false;
    tick();
  }
  pad.scroll = y => scroll.push(y);
  pad.choose = (x, y) => chosen.push([x, y]);
  for (const id of [12, 13, 14, 15, 4, 5]) press(id);
  assert.deepEqual(chosen, [[0, -1], [0, 1], [-1, 0], [1, 0]]);
  assert.deepEqual(pages, [-1, 1]);
  assert.equal(scroll.length, 0);
  device.axes[1] = -.7;
  tick();
  device.axes[1] = 0;
  assert.deepEqual(scroll, [-.7]);
  pad.choose = undefined;
  press(15);
  press(13);
  assert.deepEqual(pages, [-1, 1, 1]);
  assert.equal(scroll.length, 11);
  assert.equal(chosen.length, 4);
  assert.equal(input.trick, null);
}

assert.equal(guideDevice(false, false, false), "keyboard");
assert.equal(guideDevice(false, true, false), "keyboard");
assert.equal(guideDevice(false, false, true), "touch");
assert.equal(guideDevice(false, true, true), "keyboard");
for (const coarse of [false, true]) assert.equal(guideDevice(true, false, coarse), "pad");
{
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let saved: string[] = [];
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: { getItem: () => JSON.stringify(saved) },
    });
    const hints = () => ridingHints({} as SkateSession);
    assert.equal(hints().length, pinLimit);
    assert(hints().every(entry => !entry.pinned));
    saved = ["Nollie Tre Flip"];
    assert.deepEqual(hints().map(entry => entry.hint.name), saved);
    saved.push("Nollie Tre Flip", "unknown", "Nose Manual", "Kickflip", "Late FS Shove-it", "Ollie");
    const pinned = hints();
    assert(pinned.every(entry => entry.pinned));
    assert.deepEqual(pinned.map(entry => entry.hint.name), ["Nollie Tre Flip", "Nose Manual", "Kickflip", "Late FS Shove-it"]);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
}
const gestures = [...flicks, ...combos];
assert.deepEqual(gestures.map(moveOf).sort(), ["ollie", ...Object.keys(FLIPS)].sort());
let demonstrations = 0;
for (const combo of gestures) {
  const move = moveOf(combo);
  let keyboard: SkateFlick = "ollie";
  for (const key of flickKeys(move)) keyboard = nextFlick(keyboard, "Key" + key)!;
  assert.equal(keyboard, move);
  for (const pad of [false, true]) {
    const tail = previewRoute(combo, pad, false);
    for (const nose of [false, true]) {
      const route = previewRoute(combo, pad, nose);
      const { points, stops, directions, duration } = route;
      const { load, flick } = strokeBeats(route);
      assert(0 <= load && load <= flick && flick < 1);
      const sign = nose ? -1 : 1;
      const frame = traceScale(points, pad);
      const { path, start, end, angle } = tracePath(points, pad);
      assert(Number.isFinite(angle));
      assert.notDeepEqual(start, end);
      const samples = path.split(/[ML]/).slice(1).map(pair => pair.split(" ").map(Number));
      assert.equal(samples.length, points.length);
      const description = describeGesture(combo, pad, nose);
      assert(description.length && !/[←↑→↓↖↗↘↙]/.test(description));
      assert(points[0].x === 0 && points[0].y === 0);
      if (pad) assert.deepEqual(points[1], { x: 0, y: sign });
      assert.equal(stops.length, directions.length);
      assert.equal(stops.at(-1), points.length - 1);
      const distances = [0];
      const hook = nose && !pad && (move === "shove" || move === "frontShove");
      if (hook) assert.deepEqual(points.slice(1), [{ x: 0, y: -1 }, { x: move === "shove" ? -1 : 1, y: -1 }]);
      for (const [i, point] of points.entries()) {
        if (!hook) {
          assert.equal(point.x, tail.points[i].x);
          assert.equal(point.y, tail.points[i].y * sign);
        }
        assert(Math.abs(samples[i][0] - (point.x - frame.x) * frame.scale) < .006);
        assert(Math.abs(samples[i][1] - (point.y - frame.y) * frame.scale) < .006);
        assert(Math.hypot(point.x - frame.x, point.y - frame.y) * frame.scale <= 36.001);
        if (pad) assert(Math.hypot(point.x, point.y) <= 1.00001);
        if (i) {
          const previous = points[i - 1];
          const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
          assert(distance > 0);
          distances.push(distances[i - 1] + distance);
        }
      }
      for (const [i, step] of directions.entries()) {
        if (step !== "return") continue;
        const p = points[stops[i]];
        assert(Math.abs(p.x) < .001 && p.y * sign > .6, "A second scoop returns to the loaded side of center");
        assert.equal(directions[i - 1], directions[i + 1]);
      }

      for (const fps of [30, 60, 120]) for (const speed of ["linear", "fast", "replay"]) {
        const seconds = speed === "fast" ? .1 * directions.length : duration;
        const input = new SkateInput();
        const stick = new SkatePad(input, () => {}, () => {}, () => {});
        const drag = pad ? null : new FlickDrag(input);
        const device = { connected: true, mapping: "standard" as const, axes: [0, 0, 0, 0], buttons: [] };
        let time = 0;
        function sample(x: number, y: number) {
          if (drag) {
            drag.add(240 + x * 64, 120 + y * 64);
            drag.preview();
          } else {
            device.axes[2] = x;
            device.axes[3] = y;
            stick.poll([device], time += 1000 / fps, false);
          }
        }
        sample(0, 0);
        const frames = Math.round(fps * seconds);
        let next = 1;
        for (let i = 1; i <= frames; i++) {
          const t = i / frames;
          const fraction = speed !== "replay" ? t : t <= .2 ? t / .2 * load : t <= .32 ? load
            : t <= .72 ? load + (flick - load) * (t - .32) / .4 : flick + (1 - flick) * (t - .72) / .28;
          const distance = Math.min(1, fraction) * distances[distances.length - 1];
          while (distances[next] < distance) next++;
          const a = points[next - 1], b = points[next];
          const mix = (distance - distances[next - 1]) / (distances[next] - distances[next - 1]);
          sample(a.x + (b.x - a.x) * mix, a.y + (b.y - a.y) * mix);
        }
        if (drag) drag.finish();
        else {
          sample(0, 0);
          if (move === "shove" || move === "frontShove") for (let i = 0; i < fps / 6; i++) sample(0, 0);
        }
        const label = JSON.stringify({ move, pad, nose, fps, speed, seconds });
        assert.equal(input.trick, move, label);
        assert.equal(input.nose, nose, label);
        assert.equal(input.trace.phase, "released", label);
        input.finishTick();
        assert.equal(input.trick, null, label);
        demonstrations++;
      }
    }
  }
}

console.log(`PASS: ${demonstrations} tail and nose strokes on mouse and stick at 30, 60 and 120 FPS, ${gestures.length} keyboard sequences, device modes and pins.`);
