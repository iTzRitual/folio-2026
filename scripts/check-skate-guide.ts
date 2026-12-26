import assert from "node:assert/strict";
import { FLIPS } from "@/config/skateTricks";
import { combos, previewRoute } from "@/lib/skate/guide";
import { FlickDrag } from "@/lib/skate/gesture";
import { SkateInput } from "@/lib/skate/input";
import { SkatePad } from "@/lib/skate/pad";
import { traceScale } from "@/components/Skate/StrokeReplay";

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

for (const combo of combos) {
  for (const pad of [false, true]) {
    const tail = previewRoute(combo, pad, false);
    for (const nose of [false, true]) {
      const { points, stops, directions, duration } = previewRoute(combo, pad, nose);
      const sign = nose ? -1 : 1;
      const frame = traceScale(points, pad);
      assert.equal(stops.length, directions.length);
      assert.equal(stops.at(-1), points.length - 1);
      const distances = [0];
      for (const [i, point] of points.entries()) {
        assert.equal(point.x, tail.points[i].x);
        assert.equal(point.y, tail.points[i].y * sign);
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

      for (const fps of [30, 60, 120]) for (const seconds of [duration, .1 * directions.length]) {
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
          const distance = i / frames * distances[distances.length - 1];
          while (distances[next] < distance) next++;
          const a = points[next - 1], b = points[next];
          const t = (distance - distances[next - 1]) / (distances[next] - distances[next - 1]);
          sample(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        }
        if (drag) drag.finish();
        else sample(0, 0);
        const label = JSON.stringify({ move: combo[0], pad, nose, fps, seconds });
        assert.equal(input.trick, combo[0], label);
        assert.equal(input.nose, nose, label);
        assert.equal(input.trace.phase, "released", label);
        input.finishTick();
        assert.equal(input.trick, null, label);
      }
    }
  }
}

console.log("PASS: tail and nose combos match the guide on mouse and stick at demo and play speeds at 30, 60 and 120 FPS.");
