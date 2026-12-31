import assert from "node:assert/strict";
import { InstancedMesh, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createBoundaryModel } from "@/components/Skate/BoundaryGeometry";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { SKATE } from "@/config/skate";
import { SKATE_BOUNDARY } from "@/config/skateBoundary";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { FRONT_BOWL } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { BoundaryMotion } from "@/lib/skate/boundaryMotion";
import { bowlStart } from "@/lib/skate/bowl";
import type { PlanPoint } from "@/lib/skate/course";
import { lineFrame, makeGrindLines } from "@/lib/skate/edges";
import { createKlodzko } from "@/lib/skate/klodzko";
import { boundary, bowlBase, H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { parkBoundary } from "@/lib/skate/parkBoundary";
import { spawnBoard } from "@/lib/skate/ride";
import { SkateSession } from "@/lib/skate/session";

type Segment = readonly [PlanPoint, PlanPoint];

const park = createPark(false);
const lines = parkBoundary(park);
assert.equal(lines.length, FRONT_BOWL ? 1 : 2);
assert.deepEqual(lines, parkBoundary(createKlodzko()));
assert.deepEqual(lines, parkBoundary(createPark(true)));

const { desk, boardLength } = SKATE_PARK;
const { unit, depth, plaza } = KLODZKO;
const edges: Segment[] = [];
for (const polygon of [boundary, bowlBase]) {
  for (const [i, [x, z]] of polygon.entries()) {
    const [u, v] = polygon[(i + 1) % polygon.length];
    if (x === park.bounds.right && u === park.bounds.right) continue;
    const limit = z === Z(0) && v === Z(0) ? desk.left + desk.sideBevel : Infinity;
    const a = Math.min(x, limit), b = Math.min(u, limit);
    const length = Math.hypot(b - a, v - z);
    if (!length) continue;
    const dx = (v - z) / length * H(.001), dz = (a - b) / length * H(.001);
    const mx = (a + b) / 2, mz = (z + v) / 2;
    if (park.supported(mx + dx, mz + dz) && !park.supported(mx - dx, mz - dz)) edges.push([[a, z], [b, v]]);
  }
}

function distance(x: number, z: number, segments: Segment[]) {
  let nearest = Infinity;
  for (const [[a, b], [c, d]] of segments) {
    const u = c - a, v = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    nearest = Math.min(nearest, (x - a - t * u) ** 2 + (z - b - t * v) ** 2);
  }
  return Math.sqrt(nearest) / unit;
}

const { base, stages, gallery, rooftop } = klodzkoGeometry(park);
const material = new MeshBasicMaterial();
const concrete = [base, ...stages.slice(0, -1)].map(geometry => new Mesh(geometry, material));
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
const spans: Segment[] = [];
const heights: number[] = [], lengths: number[] = [], offsets: number[] = [], grades: number[] = [];
const postOffsets: number[] = [];
let meshError = 0, chordError = 0;
for (const line of lines) {
  assert(line.length >= 2);
  for (const [i, [x, y, z]] of line.entries()) {
    assert.equal(y, park.groundHeight(x, z));
    ray.ray.origin.set(x, KLODZKO.alcove.ceiling, z);
    const [hit] = ray.intersectObjects(concrete, false);
    assert(hit, `Missing concrete at ${x}, ${z}`);
    meshError = Math.max(meshError, Math.abs(hit.point.y - y) / unit);
    heights.push(y / unit);
    postOffsets.push(distance(x, z, edges));
    if (!i) continue;
    const [a, b, c] = line[i - 1];
    spans.push([[a, c], [x, z]]);
    const length = Math.hypot(x - a, y - b, z - c) / unit;
    lengths.push(length);
    grades.push(Math.atan2(Math.abs(y - b), Math.hypot(x - a, z - c)) * 180 / Math.PI);
    const steps = Math.ceil(length / .025);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = a + t * (x - a), v = c + t * (z - c);
      assert(park.supported(u, v));
      offsets.push(distance(u, v, edges));
      chordError = Math.max(chordError, Math.abs(b + t * (y - b) - park.groundHeight(u, v)) / unit);
    }
  }
}

let edgeLength = 0, reach = 0, tested = 0;
for (const [[x, z], [u, v]] of edges) {
  const length = Math.hypot(u - x, v - z) / unit;
  edgeLength += length;
  const steps = Math.ceil(length / .025);
  const dx = (v - z) / length * .001, dz = (x - u) / length * .001;
  for (let i = 0; i < steps; i++) {
    const t = (i + .5) / steps;
    const a = x + t * (u - x), b = z + t * (v - z);
    if (a > park.bounds.right - SKATE.ride.wallClearance) continue;
    if (b === Z(depth) && a >= X(plaza.block.left) - boardLength / 2 && a <= X(plaza.block.right) + boardLength / 2) continue;
    assert(park.supported(a + dx, b + dz) && !park.supported(a - dx, b - dz));
    reach = Math.max(reach, distance(a, b, spans));
    tested++;
  }
}

let grind = Infinity;
for (const line of makeGrindLines(park)) {
  const steps = Math.ceil(line.length / H(.025));
  for (let i = 0; i <= steps; i++) {
    const s = line.positionAt(line.length * i / steps);
    const { cross } = lineFrame(line, s);
    grind = Math.min(grind, line.axis === "x" ? distance(s, cross, spans) : distance(cross, s, spans));
  }
}

const round = (n: number) => +n.toFixed(7);
const range = (values: number[]) => [round(Math.min(...values)), round(Math.max(...values))];
console.log({
  layout: FRONT_BOWL ? "front" : "side", unit, posts: lines.map(line => line.length),
  spans: lengths.length, length: round(lengths.reduce((sum, length) => sum + length, 0)),
  spacing: range(lengths), y: range(heights), angle: range(grades),
  postInset: range(postOffsets), spanInset: range(offsets), samples: offsets.length,
  meshError: round(meshError), chordError: round(chordError), edgeLength: round(edgeLength),
  tested, reach: round(reach), grind: round(grind),
});
material.dispose();
for (const geometry of [base, ...stages, gallery, rooftop]) geometry.dispose();

assert(Math.min(...lengths) >= 1 && Math.max(...lengths) <= 2.7);
assert(Math.min(...postOffsets) >= .14 && Math.max(...postOffsets) <= .2 + 1e-8);
assert(Math.min(...offsets) >= .1 - 1e-8 && Math.max(...offsets) <= .2 + 1e-8);
assert(Math.max(...grades) < 30);
assert(meshError < .001 && chordError < .055);
assert(reach < .26 && tested > 0);
assert(grind >= boardLength / (2 * unit));

const { post, ribbon, settle } = SKATE_BOUNDARY;
const { tick, maxFrame } = SKATE.ride;
const half = (ribbon.divisions + 1) * 2;
const start = FRONT_BOWL ? bowlStart("hip")! : park.spawn;

function checkModel() {
  const board = spawnBoard(park);
  const model = createBoundaryModel(park, board);
  const { group, motion } = model;
  const [hardware, tape] = group.children;
  assert.equal(group.children.length, 2);
  assert(hardware instanceof InstancedMesh && tape instanceof Mesh);
  assert.equal(hardware.count, heights.length);
  assert.equal(motion.spans.length, spans.length);
  hardware.geometry.computeBoundingBox();
  assert(Math.abs(hardware.geometry.boundingBox!.max.y / unit - post.height) < 1e-6);
  const position = tape.geometry.getAttribute("position");
  const uv = tape.geometry.getAttribute("uv");
  const point = (index: number) => new Vector3().fromBufferAttribute(position, index);
  const levels: number[] = [];
  assert.equal(position.count, 2 * half * spans.length);
  assert.equal(tape.geometry.index!.count, 12 * ribbon.divisions * spans.length);
  for (const [i, span] of motion.spans.entries()) {
    const base = i * 2 * half;
    for (let j = 0; j < 2 * half; j += 2) {
      const bottom = point(base + j), top = point(base + j + 1);
      const center = bottom.clone().lerp(top, .5);
      assert(Math.abs(top.distanceTo(bottom) / unit - ribbon.width) < 1e-6);
      levels.push((center.y - park.groundHeight(center.x, center.z)) / unit);
      if (j === 0 || j === half) assert(center.distanceTo(j ? span.b.head : span.a.head) < H(.00001));
    }
    for (const j of [0, 1]) {
      const mid = base + half - 2 + j;
      assert(point(mid).equals(point(mid + half)));
      assert.equal(uv.getX(mid), uv.getX(mid + half));
      if (i && motion.spans[i - 1].b === span.a) {
        assert(point(base + j).equals(point(base + j - half)));
        const shift = uv.getX(base + j) - uv.getX(base + j - half);
        assert(Math.abs(shift - Math.round(shift)) < 1e-6);
      }
    }
  }
  assert(Math.min(...levels) >= .64 && Math.max(...levels) <= .8);
  assert(ribbon.width >= .09 && ribbon.width <= .11);
  motion.update(board, 0, 0);
  model.sync();
  const version = position.version, instances = hardware.instanceMatrix.version;
  assert.equal(motion.update(board, tick, 0), false);
  model.sync();
  assert.equal(position.version, version);
  assert.equal(hardware.instanceMatrix.version, instances);
  console.log({ start, centerHeight: range(levels), worldWidth: H(ribbon.width), worldMount: H(ribbon.height),
    worldCap: H(post.height), tapeVertices: position.count, batches: group.children.length });
  model.dispose();
}

function checkSweeps() {
  const board = spawnBoard(park);
  const motion = new BoundaryMotion(park);
  let resets = 0;
  function place(p: Vector3, dx: number, dz: number, along: number, lift: number) {
    Object.assign(board.support, {
      x: p.x + dx * H(along), y: p.y + BOARD_SHAPE.clearance + H(lift), z: p.z + dz * H(along),
      yaw: Math.atan2(-dz, dx),
    });
  }
  for (const span of motion.spans) {
    const mid = span.a.home.clone().lerp(span.b.home, .5);
    for (const lift of [0, 1]) {
      place(mid, -span.dz, span.dx, -.85, lift);
      motion.update(board, 0, ++resets);
      place(mid, -span.dz, span.dx, .85, lift);
      motion.update(board, maxFrame, resets);
      assert.equal(span.torn, !lift);
      assert(!span.a.fallen && !span.b.fallen);
    }
    place(mid, -span.dz, span.dx, 0, 1);
    motion.update(board, 0, ++resets);
    place(mid, -span.dz, span.dx, 0, .45);
    motion.update(board, maxFrame, resets);
    assert(span.torn);
  }
  for (const p of motion.posts) {
    for (const lift of [0, 1]) {
      place(p.home, 1, 0, -.85, lift);
      motion.update(board, 0, ++resets);
      place(p.home, 1, 0, .85, lift);
      motion.update(board, maxFrame, resets);
      assert.equal(p.fallen, !lift);
      if (!lift) assert(motion.spans.filter(s => s.a === p || s.b === p).every(s => s.torn));
    }
    place(p.home, 1, 0, 0, 1);
    motion.update(board, 0, ++resets);
    place(p.home, 1, 0, 0, .45);
    motion.update(board, maxFrame, resets);
    assert(p.fallen);
  }
  const span = motion.spans.find(s => s.run > H(2) && s.a.home.y === s.b.home.y)!;
  const p = span.a;
  const reach = BOARD_SHAPE.halfLength / unit + post.footRadius;
  place(p.home, -span.dz, span.dx, -.04 - reach, 0);
  motion.update(board, 0, ++resets);
  place(p.home, -span.dz, span.dx, .04 - reach, 0);
  motion.update(board, .1, resets);
  assert(!p.fallen && !span.torn && p.head.y < p.home.y + H(ribbon.height));
  for (let i = 0; i < Math.ceil(settle / tick) + 2; i++) motion.update(board, tick, resets);
  assert.equal(p.head.y, p.home.y + H(ribbon.height));
  assert.equal(motion.update(board, tick, resets), false);
  console.log({ sweeps: 3 * (motion.spans.length + motion.posts.length), gentleContact: "settled" });
}

checkModel();
checkSweeps();

function ride(test: "ribbon" | "post" | "ollie" | "overPost" | "retry") {
  const run = new SkateSession({ ...park, spawn: start }, undefined, true);
  run.time.current = SKATE.presentation.dropDuration;
  const { board, input } = run.game;
  const model = createBoundaryModel(park, board);
  const { motion, group } = model;
  const [hardware, tape] = group.children;
  assert(hardware instanceof InstancedMesh && tape instanceof Mesh);
  const position = tape.geometry.getAttribute("position");
  const initial = position.array.slice(), initialPosts = hardware.instanceMatrix.array.slice();
  const direct = test === "post" || test === "retry" || test === "overPost";
  const jump = test === "ollie" || test === "overPost";
  const steer = FRONT_BOWL ? 420 : 0, release = FRONT_BOWL ? 430 : direct ? 96 : 88;
  const pop = (FRONT_BOWL ? 532 : 144) + (direct ? 6 : 0);
  const step = 2;
  let impact = 0, fall = 0, retry = 0, torn = 0, fallen = 0;
  let gap = 0, bend = 0, turn = 0, stretch = 0, drop = 0;
  motion.update(board, 0, run.resets);
  input.set("up", true);
  for (let i = 0; i < 720; i += step) {
    if (FRONT_BOWL && i === 250) input.set("crouch", true);
    if (FRONT_BOWL && i === 326) input.set("crouch", false);
    if (!FRONT_BOWL || direct) {
      if (i === steer) input.set("right", true);
      if (i === release) input.set("right", false);
    }
    if (jump && i === pop - 48) input.set("jump", true);
    if (jump && i === pop) input.flick("ollie");
    if (test === "retry" && impact) input.set("reset", true);
    run.update(tick * step, false);
    const before = { ...board, support: { ...board.support } };
    if (motion.update(board, tick * step, run.resets)) model.sync();
    assert.deepEqual(board, before);
    const time = (i + step) * tick;
    if (run.resets) {
      retry = time;
      break;
    }
    if (!fall && board.mode === "fall") fall = time;
    const broken = motion.spans.filter(s => s.torn);
    torn = Math.max(torn, broken.length);
    fallen = Math.max(fallen, motion.posts.filter(p => p.fallen).length);
    if (!broken.length) continue;
    if (!impact) {
      assert(board.speed > H(4) && !fall);
      impact = time;
    }
    for (const s of broken) {
      const left = s.left.points.at(-1)!, right = s.right.points.at(-1)!;
      gap = Math.max(gap, left.distanceTo(right) / unit);
      const k = motion.spans.indexOf(s) * 2 * half;
      for (const [strand, p, fraction, index] of [
        [s.left, s.a, s.cut, k], [s.right, s.b, 1 - s.cut, k + half],
      ] as const) {
        const { points } = strand;
        assert(Math.abs(p.head.distanceTo(p.base) / unit - ribbon.height) < 1e-6);
        assert(points[0].equals(p.head));
        let length = 0;
        for (const [j, point] of points.entries()) {
          if (j) length += point.distanceTo(points[j - 1]);
          const a = new Vector3().fromBufferAttribute(position, index + j * 2);
          const b = new Vector3().fromBufferAttribute(position, index + j * 2 + 1);
          assert(Math.abs(a.distanceTo(b) / unit - ribbon.width) < 1e-5);
          assert(a.lerp(b, .5).distanceTo(point) < H(.00001));
        }
        if (p.fallen) turn = Math.max(turn, 1 - (p.head.y - p.base.y) / H(ribbon.height));
        else {
          bend = Math.max(bend, Math.hypot(p.head.x - p.base.x, p.head.z - p.base.z) / unit);
          drop = Math.max(drop, (p.head.y - points.at(-1)!.y) / unit);
          stretch = Math.max(stretch, length / (s.length * fraction));
        }
      }
    }
  }
  assert(retry && board.mode === "ride");
  assert(motion.posts.every(p => !p.fallen && p.base.equals(p.home)));
  assert(motion.spans.every(s => !s.torn));
  assert.deepEqual(initial, position.array);
  assert.deepEqual(initialPosts, hardware.instanceMatrix.array);
  assert.equal(torn, jump ? 0 : direct ? 2 : 1);
  assert.equal(fallen, Number(direct && !jump));
  if (test === "retry") assert(!fall && retry - impact <= step * tick + 1e-8);
  else {
    assert(fall > impact && retry > fall);
    if (test === "post") assert(turn > 1);
    if (test === "ribbon") assert(gap > .5 && drop > .5 && bend > .02);
    assert(stretch < 1.06);
  }
  console.log({ test, torn, fallen, impact: round(impact), fall: round(fall), restore: round(retry),
    bend: round(bend), stretch: round(stretch) });
  model.dispose();
}

ride("ribbon");
ride("post");
ride("ollie");
ride("overPost");
ride("retry");
