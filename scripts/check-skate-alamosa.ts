import "./check-skate-landing";
import assert from "node:assert/strict";
import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { createSkylightGlass } from "@/components/Skate/SkylightGlass";
import { SKATE } from "@/config/skate";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO } from "@/config/skateKlodzko";
import { FRONT_BOWL } from "@/config/skatePipe";
import { apronHeight, outlines } from "@/lib/skate/alamosa";
import { bowlStart } from "@/lib/skate/bowl";
import { lineFrame, makeGrindLines } from "@/lib/skate/edges";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { apronEnd, atDepth, bowlBase, bowlEdge, bowlOuter, bowlSeam, deckFront, H, outline, X, Z } from "@/lib/skate/klodzkoPlan";
import { bowlLanterns } from "@/lib/skate/bowlLanterns";
import { createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame, pipeFrame, ribs, skylight } from "@/lib/skate/pipePlan";
import { supportPose } from "@/lib/skate/support";
import { checkPipeBank } from "./check-skate-pipe-bank";

const park = createPark(false);
const { base, gallery, stages, rooftop } = klodzkoGeometry(park);
const material = new MeshBasicMaterial({ side: DoubleSide });
const concrete = new Mesh(stages[0], material);
const slab = new Mesh(base, material);
const glass = createSkylightGlass();
const ray = new Raycaster();
const { unit } = KLODZKO;
const { pipe } = bowl;
const cross = (angle: number) => new Vector3(
  parkFrame.dx(0, -Math.sin(angle)), Math.cos(angle), parkFrame.dz(0, -Math.sin(angle)),
);
function atAxis(x: number) {
  return new Vector3(parkFrame.x(x, skylight.z), skylight.centerY, parkFrame.z(x, skylight.z));
}
const field = park.ramps.find(r => r.field)!.field!;
function near(actual: number, expected: number, tolerance = 1e-6) {
  assert(Math.abs(actual - expected) < tolerance, `${actual} vs ${expected}`);
}

near((skylight.right - skylight.left) / unit, 9.75);
near(skylight.radius / unit, 2.7);
near(pipe.shell.opening * 360 / Math.PI, 90);
assert.equal(ribs.length, 9);
assert.equal(bowlStart("street"), null);
for (const line of Object.keys(bowl.starts)) {
  const start = bowlStart(line)!;
  const run = new SkateGame({ ...park, spawn: start }, () => {});
  near(run.board.y, park.groundHeight(start.x, start.z));
  near(run.board.heading, start.yaw);
}
assert(park.supported(X(bowl.apron.sweepEnd + .02), Z(bowl.front - .02)));
assert(park.supported(X(bowl.join + .02), Z(16)));
const apronStart = atDepth(bowlSeam, Z(KLODZKO.depth));
for (let i = 1; i < 160; i++) {
  const x = apronStart + (X(KLODZKO.plaza.left) - apronStart) * i / 160;
  const limit = deckFront(x);
  assert(park.supported(x, limit - H(.002)));
  assert(!park.supported(x, limit + H(.002)));
  const seam = Z(KLODZKO.depth);
  near(park.groundHeight(x, seam - 1e-7), park.groundHeight(x, seam + 1e-7));
  const z = (seam + limit) / 2;
  ray.set(new Vector3(x, 1, z), new Vector3(0, -1, 0));
  const [hit] = ray.intersectObjects([slab, concrete]);
  near(hit.point.y, park.groundHeight(x, z), H(.002));
}
assert(!park.supported(X(bowl.left + .02), Z(bowl.front + .02)));
for (const [u, w, depth] of [[-11.23, -4.2, 2.75], [11.97, -9.85, 2.54], [16.91, -.55, 3.42],
  [18.18, 8.44, FRONT_BOWL ? -.56 : -.305], [0, 0, 2.65], [9, 0, 2.74], [12, 0, 2.97], [14, 0, 3.36]]) {
  near(bowl.deck - park.groundHeight(...bowlPoint(u, w)) / unit, depth, .046);
}
const { triangles: indices, positions: vertices } = field;
let area = 0;
for (let i = 0; i < indices.length; i += 3) {
  const a = vertices[indices[i]], b = vertices[indices[i + 1]], c = vertices[indices[i + 2]];
  const patch = ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) / 2;
  assert(patch > 0);
  area += patch;
  if (i % 39 === 0) near(field.height((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3), (a.y + b.y + c.y) / 3);
}
const patch = [...bowlOuter, ...bowlSeam.slice().reverse()];
let footprint = 0;
for (let i = 0; i < patch.length; i++) {
  const [a, u] = patch[i], [b, v] = patch[(i + 1) % patch.length];
  footprint += (u * b - v * a) / 2;
}
near(area / (unit * unit), footprint / (unit * unit), 1e-5);
for (const [x, z] of bowlBase) {
  assert(x < park.cabinet.left || x > park.cabinet.right || z > park.cabinet.front);
}
for (const { x, z, mount } of bowlLanterns) {
  const at = (u: number) => outline(X(x + u * Math.cos(mount)), Z(z - u * Math.sin(mount)));
  assert(!at(0));
  assert(at(.4));
}
for (const path of outlines) for (const [u, w] of path) {
  const [x, z] = bowlPoint(u, w);
  assert(x > bowlEdge(z) + H(bowl.finish.rim) && x < atDepth(bowlSeam, z) - H(bowl.finish.rim));
  assert(z > Z(bowl.back + bowl.finish.rim) && z < Z(bowl.front - bowl.finish.rim));
  for (let k = 0; k < 16; k++) {
    const angle = k * Math.PI / 8;
    assert(outline(x + H(bowl.finish.rim) * Math.cos(angle), z + H(bowl.finish.rim) * Math.sin(angle)));
  }
  near(pipeFrame.x(x, z), skylight.x + H(u));
  near(pipeFrame.z(x, z), skylight.z + H(w));
}

for (const { ramp, faces } of park.terrain!.surfaces) {
  if (!ramp.bowl) continue;
  for (const { x, y, z, dx, dz, length } of faces) {
    const midX = x + dx * length / 2, midZ = z + dz * length / 2;
    const edge = deckFront(midX);
    const rear = midZ < Z(0) ? Math.min(Math.abs(midX - atDepth(bowlSeam, midZ)), Math.abs(midZ - Z(bowl.back))) : Infinity;
    const side = FRONT_BOWL && midZ >= Z(KLODZKO.depth) && midZ <= Z(bowl.forecourt.turn)
      ? Math.abs(midX - apronEnd) : Infinity;
    if (FRONT_BOWL && Math.abs(midZ - Z(KLODZKO.depth)) < 1e-6) {
      assert(midX >= X(KLODZKO.plaza.end) && midX <= X(KLODZKO.end.toe + KLODZKO.end.bank.run));
      near(y, H(KLODZKO.plaza.height));
      continue;
    }
    assert(Math.min(Math.abs(midX - bowlEdge(midZ)), Math.abs(midZ - Z(0)), Math.abs(edge - midZ), rear, side) < 1e-6,
      `Hidden wall at ${(midX - X(0)) / unit}, ${(midZ - Z(0)) / unit}`);
  }
}
for (const [i, rib] of ribs.entries()) {
  ray.set(atAxis(rib.center), new Vector3(0, 1, 0));
  const [hit] = ray.intersectObject(concrete);
  near(hit.distance, skylight.radius, H(.003));
  if (i === 0) continue;
  ray.ray.origin.copy(atAxis((ribs[i - 1].end + rib.start) / 2));
  assert.equal(ray.intersectObject(concrete).length, 0);
  for (let j = -11; j <= 11; j++) {
    const angle = pipe.shell.opening * j / 12;
    ray.ray.direction.copy(cross(angle));
    const [pane] = ray.intersectObject(glass);
    near(pane.distance, skylight.radius, H(.001));
  }
}
for (let u = bowl.left + .33; X(u) < apronEnd; u += 1.143) for (let w = bowl.back + .347; w < bowl.front; w += 1.149) {
  const x = X(u), z = Z(w);
  if (x < bowlEdge(z) || x > atDepth(bowlSeam, z)) continue;
  assert(park.supported(x, z));
  const axial = pipeFrame.x(x, z);
  ray.set(new Vector3(x, 1, z), new Vector3(0, -1, 0));
  const hit = ray.intersectObjects([slab, concrete]).find(({ point }) =>
    axial < skylight.left || axial > skylight.right || point.y < skylight.centerY);
  assert(hit);
  near(hit.point.y, park.groundHeight(x, z), H(.002));
}
if (FRONT_BOWL) {
  for (const x of [1.71, 2.4, 3.61, 4.3, 6.85, 9.72, 10.74, 16, 28, 33.25, 34.01, 37]) {
    for (const z of [14.03, 14.48, 15.18, 15.93, 16.72]) {
      ray.set(new Vector3(X(x), 1, Z(z)), new Vector3(0, -1, 0));
      const [hit] = ray.intersectObject(concrete);
      assert(hit);
      near(hit.point.y, park.groundHeight(X(x), Z(z)), H(.002));
    }
  }
}
for (let i = 0; i < 96; i++) {
  const angle = i * Math.PI / 48;
  ray.set(new Vector3(skylight.x, skylight.centerY, skylight.z), cross(angle));
  const [hit] = ray.intersectObject(concrete);
  assert(hit);
  near(hit.distance, skylight.radius, H(.001));
}
for (const sign of [-1, 1]) {
  const side = Math.acos((H(bowl.deck) - skylight.centerY) / skylight.radius);
  const [above, below] = [-.0005, .0005].map(offset => {
    const angle = sign * (side + offset);
    ray.set(new Vector3(skylight.x, skylight.centerY, skylight.z), cross(angle));
    const [hit] = ray.intersectObject(concrete);
    near(hit.distance, skylight.radius, H(.001));
    return hit;
  });
  const sides = [above, below].map(({ face }) => [face!.a, face!.b, face!.c]);
  assert.equal(sides[0].filter(id => sides[1].includes(id)).length, 2);
  assert(above.normal!.angleTo(below.normal!) < .003);
  assert(above.uv!.distanceTo(below.uv!) < 1e-5);
}
for (const u of [-4.875, -2, 0, 4.875]) for (let i = -46; i <= 46; i++) {
  const angle = i * Math.PI / 96;
  near(park.groundHeight(...bowlPoint(u, pipe.radius * Math.sin(angle))),
    skylight.centerY - skylight.radius * Math.cos(angle), H(.007));
}
let perimeter = 0;
const hardware = stages.at(-1)!;
checkPipeBank(park, concrete, glass);
const positions = hardware.getAttribute("position"), colors = hardware.getAttribute("color");
const crowns = new Map<string, number>();
const key = (x: number, y: number, z: number) => [x, y, z].map(Math.fround).join("/");
for (let i = 0; i < positions.count; i++) {
  const id = key(positions.getX(i), positions.getY(i), positions.getZ(i));
  if (crowns.has(id)) crowns.set(id, -1);
  else crowns.set(id, colors.getX(i));
}
const palette = KLODZKO.concrete;
for (const tone of [palette.bank, palette.deck, palette.tread, palette.wall, palette.lip]) {
  assert.equal(tone, palette.flat);
}
const steel = new Color(palette.steel);
for (const path of outlines) {
  for (const [u, w] of path) {
    const [x, z] = bowlPoint(u, w);
    const id = key(x, H(apronHeight(u, w) + KLODZKO.coping * .6), z);
    const red = crowns.get(id)!;
    assert(red > steel.r * .5 && red < steel.r * 1.6, `Missing, split or mismatched coping at ${u}, ${w}`);
  }
  for (let i = 1; i < path.length; i++) perimeter += H(Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
}
let length = 0;
for (const line of makeGrindLines(park).filter(line => line.ramp?.field)) {
  assert(line.length >= BOARD_SHAPE.front - BOARD_SHAPE.rear);
  length += line.length;
  for (const [s, cross] of line.trace!) {
    const frame = lineFrame(line, s);
    near(frame.cross, cross);
    near(Math.hypot(frame.dx, frame.dz), 1);
    assert((line.axis === "x" ? frame.dx : frame.dz) > .4);
  }
}
near(length, perimeter, H(.08));

function run(x: number, z: number, heading: number, speed: number) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(park, event => events.push(event));
  const b = game.board;
  const y = park.groundHeight(x, z);
  Object.assign(b, { x, y, z, ground: y, heading, yaw: heading, speed,
    vx: Math.cos(heading) * speed, vz: -Math.sin(heading) * speed });
  supportPose(park, b, heading, 0, 0, undefined, b.support);
  game.input.set("up", true);
  return { game, b, events };
}

for (const sign of [-1, 1]) {
  const { game, b } = run(...bowlPoint(sign < 0 ? 17.09 : -10.34, 0), parkFrame.yaw + (sign < 0 ? Math.PI : 0), 0);
  const target = skylight.x + H(sign < 0 ? -10.88 : 17);
  let i = 0;
  while (sign * (target - pipeFrame.x(b.x, b.z)) > 0 && i++ < 620) {
    const { x, y, z } = b.support;
    game.update(SKATE.ride.tick);
    assert.equal(b.mode, "ride", `Across ${sign}, tick ${i}`);
    assert(Math.hypot(b.support.x - x, b.support.y - y, b.support.z - z) < .008);
    near(b.y, park.groundHeight(b.x, b.z));
  }
  assert(i < 620);
  for (const rib of ribs.slice(1, -1)) {
    const { game, b, events } = run(...bowlPoint((rib.center - skylight.x) / unit, 0), parkFrame.yaw + sign * Math.PI / 2, 0);
    let peak = b.y;
    for (let i = 0; i < 300; i++) {
      game.update(SKATE.ride.tick);
      peak = Math.max(peak, b.y);
    }
    near(peak, skylight.centerY + skylight.radius, H(.003));
    assert.deepEqual(events.filter(e => e.type === "trick"), [{ type: "trick", name: "Skylight Loop", points: 1200 }]);
  }
}
const hull = new BoardHull();
const lanes = FRONT_BOWL ? [1.2, 6.6, 7.35, 8.2, 13.7, 14.3] : [1.2, 6.6, 7.35, 8.2, 13.7, 14.3, 16, 20];
for (const lane of lanes) for (const sign of [-1, 1]) {
  const seam = (atDepth(bowlSeam, Z(lane)) - X(0)) / unit;
  const west = seam - (lane >= 6 && lane <= 15 ? .48 : 1.2), east = Math.min(1.14, seam + (lane === 8.2 ? .95 : 1.6));
  const { game, b } = run(X(sign < 0 ? east : west), Z(lane), sign < 0 ? Math.PI : 0, .38);
  const end = X(sign < 0 ? west : east);
  for (let i = 0; sign * (b.x - end) < 0 && i < 270; i++) {
    const { x, y, z } = b.support;
    game.update(SKATE.ride.tick);
    assert.equal(b.mode, "ride", `Connector z=${lane}, direction ${sign}, tick ${i}`);
    near(b.y, H(KLODZKO.hip.height));
    near(b.y, game.park.groundHeight(b.x, b.z));
    const p = b.support;
    assert(Math.hypot(p.x - x, p.y - y, p.z - z) < .01);
    if (i % 6) continue;
    hull.update(p, b.steer);
    const points = hull.points;
    for (let j = 0; j < points.length; j += 3) {
      const height = game.park.groundHeight(p.x + points[j], p.z + points[j + 2]);
      assert(height - p.y - points[j + 1] < .00065, "Board clipped the roll-in");
    }
  }
  assert(sign * (b.x - end) >= 0);
}
for (const geometry of [base, ...stages, gallery, rooftop]) geometry.dispose();
material.dispose();
glass.material.dispose();
glass.geometry.dispose();
console.log("PASS: Alamosa grading, concrete, coping, eight glazed bays, ride-through, 14 full laps and shared deck.");
