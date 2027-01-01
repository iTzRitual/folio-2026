import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { KLODZKO } from "@/config/skateKlodzko";
import { FRONT_BOWL } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { apronHeight, outlines } from "@/lib/skate/alamosa";
import { contains, rampHeight } from "@/lib/skate/course";
import { lineFrame, makeGrindLines, type GrindLine } from "@/lib/skate/edges";
import { SkateGame } from "@/lib/skate/game";
import { advanceGrind, catchGrind, engageGrind } from "@/lib/skate/grind";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { bowlPoint } from "@/lib/skate/pipePlan";
import { railSections } from "@/lib/skate/railSections";
import { ride } from "@/lib/skate/ride";

const park = createPark(false);
const lines = makeGrindLines(park);
const added = lines.filter(line => line.airOnly);
const basin = lines.filter(line => line.ramp?.field);
const retained = park.edges!.filter(edge => !edge.airOnly);
const { plaza, pyramid, depth } = KLODZKO;
const { input, board } = new SkateGame(park, () => {});

function near(a: number, b: number, label: string, tolerance = 1e-8) {
  assert(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
}

function point(line: GrindLine, s: number) {
  const { cross, dx, dz } = lineFrame(line, s);
  return { x: line.axis === "x" ? s : cross, z: line.axis === "z" ? s : cross, y: line.heightAt(s), dx, dz };
}

const expected = {
  "Pocket Entry": 1, "Pocket Lip": 1, "Return Lip": 1, "Pocket Cut": 2, "Pocket Deck": 1, "Corner Return": 2,
  "Vert Deck": 1, "Vert Return": 1, "Vert Cut": 1, "Vert Shoulder": 1,
  "Channel Ledge": 1, "Mega Lip": 1, "Mega Shoulder": 1, "Kicker Edge": 3, "Extension Ledge": 1,
  "Roller Edge": 1, "A-Frame Edge": 1, "A-Frame Ridge": 1, "Pad Return": 2,
  "Entry Hip": 1, "Stair Bank": 1, "Stair Nosing": plaza.stairs.count, "Plaza Ledge": 1, "Exit Hip": 1,
  ...(FRONT_BOWL && { "High Return": 2, "Forecourt Hip": 1, "Tunnel Bank": 2, "Tunnel Rim": 2 }),
};
const counts: Record<string, number> = {};
for (const { name } of added) counts[name] = (counts[name] ?? 0) + 1;
assert.deepEqual(counts, expected);
assert.equal(lines.length, FRONT_BOWL ? 73 : 64);
assert.deepEqual(lines.filter(line => line.rail).map(line => line.rail), park.rails);
assert.deepEqual(park.rails.map(rail => rail.name),
  ["Flat Rail", "Pad Rail", "A-Frame Rail", "Down Rail", ...(FRONT_BOWL ? ["Plaza Rail"] : [])]);
assert.equal(basin.length, 12);
assert.equal(lines.filter(line => line.kind === "coping").length, 20);
assert.equal(lines.filter(line => line.name === "High Ledge").length, FRONT_BOWL ? 2 : 1);
assert(park.edges!.filter(edge => edge.airOnly).every(edge => edge.kind === "edge"));

for (const { rail, heightAt, cross } of lines) {
  if (!rail) continue;
  const bars = railSections(rail, park.groundHeight).filter(tube => !tube.post);
  assert.equal(bars.length, (rail.profile!.length - 1) * rail.bars!);
  for (let i = 0; i < bars.length; i += rail.bars!) {
    const { x1, x2, y1, y2, height, z } = bars[i];
    near(z, cross, rail.name);
    near(heightAt(x1), y1 + height / 2, rail.name);
    near(heightAt(x2), y2 + height / 2, rail.name);
  }
}

let surveyLength = 0, surveySegments = 0;
for (const outline of outlines) {
  let previous;
  for (const [u, w] of outline) {
    const [x, z] = bowlPoint(u, w);
    const y = H(apronHeight(u, w));
    assert(basin.some(line => {
      const s = line.axis === "x" ? x : z;
      if (s < line.start || s > line.end) return false;
      const p = point(line, s);
      return Math.hypot(p.x - x, p.y - y, p.z - z) < 1e-8;
    }), `Missing Alamosa rim at ${u}, ${w}`);
    if (previous) {
      surveyLength += Math.hypot(x - previous.x, y - previous.y, z - previous.z);
      surveySegments++;
    }
    previous = { x, y, z };
  }
}
near(basin.reduce((sum, line) => sum + line.length, 0), surveyLength, "Alamosa perimeter");
assert.equal(basin.reduce((sum, line) => sum + line.trace!.length - 1, 0), surveySegments);

for (const line of lines) {
  const { trace } = line;
  if (!trace) continue;
  for (let i = 1; i < trace.length; i++) {
    const [a, u] = trace[i - 1], [b, v] = trace[i];
    assert(b > a, line.name);
    near(line.slopeAt((a + b) / 2), (line.heightAt(b) - line.heightAt(a)) / Math.hypot(b - a, v - u), line.name);
  }
}

const geometry = klodzkoGeometry(park);
const reference = klodzkoGeometry({ ...park, edges: retained });
const parts = (model: typeof geometry) => [model.base, ...model.stages, model.gallery, model.rooftop];
const original = parts(reference);
for (const [i, part] of parts(geometry).entries()) {
  assert.deepEqual(part.index!.array, original[i].index!.array);
  for (const key of ["position", "normal", "color", "uv"]) {
    assert.deepEqual(part.getAttribute(key).array, original[i].getAttribute(key).array);
  }
  original[i].dispose();
}

const material = new MeshBasicMaterial();
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
const { halfWidth, front, rear } = BOARD_SHAPE;
let samples = 0, meshError = 0;
for (const line of added) {
  const { name, ramp, inside, axis } = line;
  assert(ramp && inside && !line.rail && line.length >= front - rear, name);
  const surface = ramp.base[0] === park.gallery!.top ? geometry.rooftop : geometry.stages[ramp.drop];
  const mesh = new Mesh(surface, material);
  for (const t of [.18, .5, .82]) {
    const { x, y, z } = point(line, line.positionAt(t * line.length));
    const inward = H(.00001) * inside;
    ray.ray.origin.set(x + (axis === "z" ? inward : 0), 1.2, z + (axis === "x" ? inward : 0));
    const [hit] = ray.intersectObject(mesh, false);
    assert(hit, name);
    meshError = Math.max(meshError, Math.abs(hit.point.y - y));
    near(hit.point.y, y, name + " mesh", H(.002));
  }
  const middle = point(line, line.positionAt(line.length / 2));
  function adjacent(d: number) {
    return park.groundHeight(middle.x + d * middle.dz, middle.z - d * middle.dx, middle.y + H(1));
  }
  assert(2 * middle.y - adjacent(H(.06)) - adjacent(-H(.06)) > H(.01), name + " flat seam");
  const count = Math.ceil(line.length / H(.05));
  for (let i = 0; i <= count; i++) {
    const distance = line.length * i / count;
    const s = line.positionAt(distance);
    const { x, y, z, dx, dz } = point(line, s);
    near(line.distanceAlong(s), distance, name);
    near(Math.hypot(dx, dz), 1, name);
    const face = name === "Return Lip" && z > Z(depth)
      ? park.ramps.find(r => r.bowl && r.finish === "bank" && contains(r, x, z)) : ramp;
    assert(face && contains(face, x, z), name);
    near(rampHeight(face, x, z), y, name + " profile");
    near(park.groundHeight(x, z, y + SKATE_COLLISION.step), y, name + " surface", H(.001));
    for (const sign of [-1, 1]) {
      assert(park.supported(x - sign * dz * halfWidth, z + sign * dx * halfWidth, y), name + " perimeter");
      const heading = Math.atan2(-sign * dz, sign * dx);
      const speed = sign * ride.cruise / Math.hypot(1, line.slopeAt(s));
      Object.assign(board, { x, y, z, ground: y, heading, yaw: heading, speed: ride.cruise,
        vx: speed * dx, vy: speed * line.slopeAt(s), vz: speed * dz, mode: "ride" });
      assert(!catchGrind(lines, board, input, false)?.line.airOnly, name + " rolling");
    }
    samples++;
  }
}

for (const line of lines) for (const sign of [-1, 1]) {
  const label = `${line.name} ${sign}`;
  const at = sign < 0 ? line.end - .003 : line.start + .003;
  const { x, y, z, dx, dz } = point(line, at);
  const heading = Math.atan2(-sign * dz, sign * dx);
  const speed = line.ramp?.approach ? ride.turbo : line.length > 1 ? .64 : ride.cruise;
  const vy = line.ramp?.approach ? -ride.grindSpeed : -.45;
  Object.assign(board, { x, y: y + .001, z, ground: park.groundHeight(x, z, y + .001),
    heading, yaw: heading, speed, vx: sign * dx * speed, vy, vz: sign * dz * speed, mode: "air" });
  input.set("up", true);
  const grind = catchGrind(lines, board, input, false);
  assert(grind && grind.line === line, label);
  engageGrind(grind, board, park);
  let exit;
  for (let i = 0; i < 550 && !exit; i++) {
    exit = advanceGrind(grind, board, input, park);
    const p = point(line, board[line.axis]);
    near(board.x, p.x, label);
    near(board.y, p.y, label);
    near(board.z, p.z, label);
  }
  assert.equal(exit, "end", label);
  near(board[line.axis], sign > 0 ? line.end : line.start, label);
}

function at(x: number, z: number) {
  return lines.filter(line => {
    const s = line.axis === "x" ? X(x) : Z(z);
    if (s < line.start || s > line.end) return false;
    const p = point(line, s);
    return Math.hypot(X(x) - p.x, Z(z) - p.z) < 1e-8;
  }).map(line => line.name);
}

for (const [x, z] of [
  [plaza.ledge.left + 1, plaza.ledge.z + plaza.ledge.width], [pyramid.left + 1, pyramid.z],
  [plaza.start + 1, plaza.stairs.back], [plaza.start + 1, plaza.stairs.front],
  [plaza.quarter.left, 8.8], [plaza.quarter.right, 9.2], [KLODZKO.dome.x, KLODZKO.dome.z],
  [KLODZKO.end.toe + .6, KLODZKO.end.width], [14, depth], [26, depth + .4],
]) assert.deepEqual(at(x, z), [], `Unexpected edge at ${x}, ${z}`);
assert.deepEqual(at(22, plaza.quarter.lip + plaza.quarter.width), ["Plaza Ledge"]);
assert.deepEqual(at(22, depth), FRONT_BOWL ? ["High Ledge"] : []);
for (let i = 0; i < plaza.stairs.count; i++) {
  const x = plaza.start - i * plaza.stairs.tread;
  assert.deepEqual(at(x, (plaza.stairs.back + plaza.stairs.front) / 2), ["Stair Nosing"]);
}
for (const g of parts(geometry)) g.dispose();
material.dispose();
const meters = (runs: GrindLine[]) => +(runs.reduce((sum, line) => sum + line.length, 0) / KLODZKO.unit).toFixed(3);
console.log({ layout: FRONT_BOWL ? "front" : "side", ramps: park.ramps.length, lines: lines.length,
  added: added.length, meters: meters(lines), addedMeters: meters(added), runs: lines.length * 2, samples,
  surveySegments, surveyMeters: meters(basin),
  meshErrorMm: +(1000 * meshError / KLODZKO.unit).toFixed(3) });
