import assert from "node:assert/strict";
import { Camera, type Mesh, type ShaderMaterial, type WebGLRenderer } from "three";
import { createReplay, drawTrace, traceFrame, traceScale } from "@/components/Skate/StrokeReplay";
import { createPointerTrail, trailBounds } from "@/components/Skate/PointerTrail";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { SkateTrace } from "@/lib/skate/trace";

const trace = new SkateTrace();
const stroke: number[][] = [], shifts: number[][] = [], turns: number[] = [];
function noop() {}
const canvas = {
  save: noop, restore: noop, clearRect: noop, fill: noop, arc: noop, beginPath: noop, closePath: noop, moveTo: noop, stroke: noop,
  translate(x: number, y: number) { shifts.push([x, y]); },
  lineTo(x: number, y: number) { stroke.push([x, y]); },
  rotate(angle: number) { turns.push(angle); },
} as unknown as CanvasRenderingContext2D;

function paint() {
  stroke.length = shifts.length = turns.length = 0;
  drawTrace(canvas, trace);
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
  assert.equal(shifts.length, 3);
  const { tile, x, y } = SKATE_GESTURE.trail.replay;
  assert(x > 820 && y < 100);
  assert.deepEqual(shifts[0], [1.5 * tile, tile / 2]);
  assert.equal(shifts[0][0] + shifts[1][0], tile / 2);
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
const original = globalThis.document;
try {
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => canvas }) } });
  const replay = createReplay();
  const id = trace.begin("pad");
  trace.point(id, 0, 1);
  replay.update(trace);
  const drawing = replay.texture.version;
  trace.point(id, 1, 0);
  replay.update(trace);
  assert.equal(replay.texture.version, drawing + 1);
  trace.end(id, "Shove-it");
  replay.update(trace);
  const released = replay.texture.version;
  assert.equal(released, drawing + 2);
  assert.equal(replay.energy, 1);
  for (let frame = 0; frame < 200; frame++) {
    trace.advance(1 / 60);
    replay.update(trace);
    assert.equal(replay.texture.version, released);
    if (frame === 60) assert.deepEqual([replay.energy, replay.alpha], [0, 1]);
    if (frame === 182) assert(replay.alpha > 0 && replay.alpha < 1);
  }
  assert.equal(replay.alpha, 0);
  replay.texture.dispose();
  const pointer = createPointerTrail();
  const camera = new Camera();
  const shown: number[][] = [];
  const gl = {
    autoClear: true,
    render(quad: Mesh) {
      assert.equal(gl.autoClear, false);
      const { fade, field, mask } = (quad.material as ShaderMaterial).uniforms;
      shown.push([fade.value, field.value, mask.value.version]);
    },
  } as unknown as WebGLRenderer;
  const render = (time: number, reduced = false) => {
    pointer.render(gl, camera, { width: 1280, height: 720 }, 12, reduced, time);
    assert.equal(gl.autoClear, true);
  };
  const points = [{ x: 52, y: 120 }, { x: 94, y: 3 }];
  pointer.draw(points, false);
  for (const ms of [500, 600, 700, 800]) render(ms);
  const upload = shown[0][2];
  assert.deepEqual(shown, [[0, 12, upload], [1 / 3, 12, upload], [2 / 3, 12, upload]]);
  pointer.draw(points, true);
  render(900, true);
  pointer.draw(points, false);
  render(1000, true);
  assert.equal(shown.length, 4);
  assert.deepEqual(shown.at(-1), [0, 0, upload + 1]);
  pointer.dispose();
} finally {
  Object.assign(globalThis, { document: original });
}
const { resolution, padding } = SKATE_GESTURE.trail;
for (const span of [5, 120, 400, 1800, 3400]) {
  const points = [{ x: -12, y: 25 }, { x: 70, y: -2 }, { x: span, y: span * .65 }];
  const { x, y, w, h, scale } = trailBounds(points);
  assert(Math.max(w, h) * scale <= resolution + 1e-6);
  for (const point of points) {
    assert(point.x - x >= padding && x + w - point.x >= padding);
    assert(point.y - y >= padding && y + h - point.y >= padding);
  }
}
console.log("PASS: live and released CRT paths, stick bounds, stroke direction, replacement and expiry.");
