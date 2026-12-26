import assert from "node:assert/strict";
import { drawTrace, traceFrame, traceScale } from "@/components/Skate/StrokeReplay";
import { SkateTrace } from "@/lib/skate/trace";

const trace = new SkateTrace();
const stroke: number[][] = [], shifts: number[][] = [], turns: number[] = [];
function noop() {}
const canvas = {
  save: noop, restore: noop, fill: noop, arc: noop, beginPath: noop, closePath: noop, moveTo: noop, stroke: noop,
  translate(x: number, y: number) { shifts.push([x, y]); },
  lineTo(x: number, y: number) { stroke.push([x, y]); },
  rotate(angle: number) { turns.push(angle); },
} as unknown as CanvasRenderingContext2D;

function paint() {
  stroke.length = shifts.length = turns.length = 0;
  drawTrace(canvas, trace, traceFrame(trace));
}

paint();
assert.equal(shifts.length, 0);
for (const source of ["mouse", "pad"] as const) {
  const size = source === "mouse" ? 350 : 1;
  const id = trace.begin(source);
  const path = [[0, 0], [.35, .9], [-.62, .83], [-1, -1]];
  for (const [x, y] of path) trace.point(id, x * size, y * size);
  paint();
  assert.equal(turns.length, 0);
  assert.equal(traceFrame(trace), 1);
  assert.equal(shifts.length, 2);
  assert(shifts[0][0] > 820 && shifts[0][1] > 200);
  const live = stroke.slice(-path.length);
  const transform = traceScale(trace.points, source === "pad");
  if (source === "pad") assert.deepEqual(live[0], [0, 0]);
  for (const [i, [x, y]] of live.entries()) {
    assert(Math.hypot(x, y) <= 36.001);
    assert(Math.abs(x - live[0][0] - path[i][0] * transform.scale) < .001);
    assert(Math.abs(y - live[0][1] - path[i][1] * transform.scale) < .001);
  }
  trace.end(id, "Varial Kickflip");
  trace.advance(2.8);
  paint();
  assert.equal(traceFrame(trace), 1);
  assert.deepEqual(stroke.slice(8, 8 + path.length), live);
  assert.deepEqual(shifts.at(-1), live.at(-1));
  assert(Math.abs(turns[0] - Math.atan2(-1.83, -.38)) < .001);
  trace.advance(.3);
  assert(traceFrame(trace) > 0 && traceFrame(trace) < 1);
}
trace.advance(.15);
paint();
assert.equal(shifts.length, 0);
assert.equal(stroke.length, 0);
console.log("PASS: live and released CRT paths, stick bounds, stroke direction, replacement and expiry.");
