import "./check-skate-gallery";
import "./check-skate-rooftop";
import "./check-skate-halfpipe";
import "./check-skate-vert";
import "./check-skate-transfer-out";
import "./check-skate-lip-pose";
import "./check-skate-grind-edges";
import "./check-skate-grind-edges-runs";
import "./check-skate-alamosa";
import "./check-skate-alamosa-entry";
import "./check-skate-alamosa-loop";
import "./check-skate-alamosa-camera";
import "./check-skate-sightline";
import "./check-park-builder";
import "./check-skate-nitro";
import assert from "node:assert/strict";
import { Euler, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Vector3 } from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_BOWL } from "@/config/skateBowl";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { contains, profileHeight, rampFrame, rampHeight, rampProfile, rampSample, rampSlope } from "@/lib/skate/course";
import { lineFrame, makeGrindLines } from "@/lib/skate/edges";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { advanceGrind, catchGrind, engageGrind } from "@/lib/skate/grind";
import { BoardHull } from "@/lib/skate/hull";
import { atDepth, boundary, H, mini, pipe, west, westRim, X, Z } from "@/lib/skate/klodzkoPlan";
import { createDeskCamera, createOverview } from "@/lib/skate/overview";
import { createPark } from "@/lib/skate/park";
import { supportPose } from "@/lib/skate/support";
import { landing } from "@/lib/skate/surface";
import { sweptLanding } from "@/lib/skate/terrainCollision";
import { frameMobileMonitor } from "@/lib/workstationFrame";

const near = (a: number, b: number, tolerance = 1e-6) =>
  assert(Math.abs(a - b) <= tolerance, `Expected ${b}, measured ${a}`);
const park = createPark(false);
const { base, stages, gallery, rooftop } = klodzkoGeometry(park);
const material = new MeshBasicMaterial();
const pavement = [base, ...stages.slice(0, -1)].map(geometry => new Mesh(geometry, material));
const ray = new Raycaster(new Vector3(0, 1, 0), new Vector3(0, -1, 0));
const overview = createOverview();

const { alcove, end, hip, mega } = KLODZKO;
near(X(alcove.wall), CONFIG.workstation.RIGHT_WALL_X);
near(KLODZKO.recess, 1.5 * (X(35) - CONFIG.workstation.RIGHT_WALL_X));
near(X(alcove.deckEnd), CONFIG.workstation.RIGHT_WALL_X + KLODZKO.recess);
near(park.bounds.right, X(alcove.deckEnd));
assert(alcove.sill <= -SKATE_PARK.desk.thickness);
near(KLODZKO.seam, SKATE_PARK.desk.front - SKATE_PARK.desk.endBevel);
assert(Z(0) - (CONFIG.workstation.KEYBOARD_POSITION.z + SKATE_PARK.keyboard.depth / 2) > SKATE_PARK.boardLength);
for (const x of [-.61, -.2, .14, .5, 1]) {
  const z = (Z(0) + KLODZKO.seam) / 2;
  ray.ray.origin.set(x, 1, z);
  near(ray.intersectObject(pavement[0], false)[0].point.y, 0);
  assert(park.supported(x, z));
}
near((X(35) - X(0)) / (Z(14) - Z(0)), 2.5);
assert.equal(park.boosts.length, 3);
assert(park.ramps.every(ramp => (ramp.back >= Z(ramp.bowl ? SKATE_BOWL.back : 0) - 1e-8 ||
  ramp.left >= X(ramp.base[0] ? KLODZKO.gallery.left : pipe.west) - 1e-8) &&
  ramp.front <= Z(ramp.bowl ? SKATE_BOWL.front : KLODZKO.depth) + 1e-8));
assert.deepEqual(park.rails.map(rail => rail.name), ["Flat Rail", "Pad Rail", "A-Frame Rail", "Down Rail"]);
assert(park.supported(X(-1), Z(.2)));
assert(park.supported(X(-2), Z(5)));
assert(park.supported(X(-2), Z(12)));
assert(!park.supported(X(15), Z(14.01)));
assert(!park.supported(SKATE_PARK.desk.left - .01, Z(-.1)));

for (const [x, z, y] of [
  [7, 6, 0], [10.26, 10.64, .18], [10.81, 10.64, .36], [11.4, 10.64, .54],
  [10.95, 1, .34], [20.375, 2, .42], [16, 8.87, .41], [21, 13.5, 1.03],
  [33.92, 9.61, 1.24], [35, 9.61, 1.24], [34.3, 13.5, 1.05], [35, 13.5, 1.05],
  [22, 9.8, .94], [28.05, 6.5, .34], [33.8, 11.5, 1.88], [34.5, 5, 1.5], [-2, 5, 1.1],
]) near(park.groundHeight(X(x), Z(z)), H(y));

for (let i = 0; i <= 24; i++) {
  const [x, z] = west.last(hip.run + hip.padDepth, hip.pad[0] + (hip.pad[1] - hip.pad[0]) * i / 24);
  const outside = atDepth(westRim, z);
  const laneEdge = x - 2 * SKATE_PARK.boardLength;
  assert(park.supported(laneEdge, z));
  near(park.groundHeight(laneEdge, z), H(hip.height));
  for (const along of [.08, .5, .92]) {
    const lane = outside + (x - outside) * along;
    assert(park.supported(lane, z));
    near(park.groundHeight(lane, z), H(hip.height));
    ray.ray.origin.set(lane, 1, z);
    near(ray.intersectObjects(pavement, false)[0].point.y, H(hip.height));
  }
}
for (let x = -2.52 - hip.apron; x < alcove.deckEnd; x += .893) {
  for (let z = .127; z < 14; z += .579) {
    ray.ray.origin.set(X(x), 1, Z(z));
    const [hit] = ray.intersectObjects(pavement, false);
    assert.equal(!!hit, park.supported(X(x), Z(z)), `Outline at ${x}, ${z}`);
    if (hit) near(hit.point.y, park.groundHeight(X(x), Z(z)), H(.002));
  }
}
near(park.bounds.left, X(SKATE_BOWL.left));
assert(!park.supported(X(SKATE_BOWL.left - .01), Z(7)));
for (let i = 0; i < 140; i++) {
  const z = Z((i + .5) / 10);
  const x = atDepth(westRim, z);
  for (const dx of [-.01, 0, .01]) near(park.groundHeight(x + H(dx), z), H(hip.height));
}
const metal = new Mesh(stages.at(-1), material);
const pocket = park.edges!.find(edge => edge.name === "Pocket Coping")!;
assert.equal(pocket.kind, "coping");
assert(pocket.trace && pocket.trace.length > 10);
for (const [z, x] of pocket.trace.slice(1, -1)) {
  ray.ray.origin.set(x, 1, z);
  near(ray.intersectObject(metal, false)[0].point.y, H(1.1 + KLODZKO.coping * .6), 1e-5);
}
const entry = west.last(KLODZKO.hip.run, 6.9);
ray.ray.origin.set(entry[0], 1, entry[1]);
assert.equal(ray.intersectObject(metal, false).length, 0);
const grades = pocket.ramp.bend!.rows(H(KLODZKO.hip.run)).map(([x, z]) => rampSlope(pocket.ramp, x, z));
assert(grades[0] > 4 && grades.at(-1)! < .5);
for (let i = 1; i < grades.length; i++) {
  assert(grades[i] <= grades[i - 1] + 1e-6);
  assert(Math.atan(grades[i - 1]) - Math.atan(grades[i]) < .06);
}
const bankSlope = (x: number, z: number) => {
  const part = park.ramps.find(r => contains(r, X(x), Z(z)))!;
  return rampSlope(part, X(x), Z(z));
};
assert(bankSlope(33.3, 9.6) > bankSlope(33.3, 13.5) * 1.5);
for (const x of [32.1, 32.55, 32.91]) for (const z of [8.98, 9.6, 10.3, 11.4, 12.52, 13.5]) {
  near(bankSlope(x, z), bankSlope(x, 8));
  near(park.groundHeight(X(x), Z(z)), park.groundHeight(X(x), Z(8)));
}
near(bankSlope(34, 9.6), 0);
assert(bankSlope(34, 13.5) > .3);
near(bankSlope(34.4, 13.5), 0);
const { plaza } = KLODZKO;
const { quarter } = plaza;
const shoulderX = quarter.left - quarter.joinWidth;
assert(shoulderX > plaza.ledge.right);
for (const [name, first, last, cross, top] of [
  ["Bank Lip", plaza.start, quarter.left, plaza.crest, plaza.height],
  ["Plaza Coping", quarter.left, quarter.right, quarter.lip, quarter.top],
  ["Extension Coping", ...end.vert, end.toe + end.vertRun, end.vertHeight],
] as const) {
  const edge = park.edges!.find(e => e.name === name)!;
  const along = edge.axis === "x" ? X : Z;
  near(edge.cross, edge.axis === "x" ? Z(cross) : X(cross));
  near(edge.profile[0][0], along(first));
  near(edge.profile.at(-1)![0], along(last));
  for (const [, y] of edge.profile) near(y, H(top));
}
for (const [a, b, y] of [
  [end.width, end.vert[0], end.channel.height],
  [end.vert[0], end.vert[1], end.vertHeight],
  [end.vert[1], KLODZKO.depth, end.bank.height],
]) {
  const mid = (a + b) / 2;
  for (const z of [a + .001, mid, b - .001]) {
    near(park.groundHeight(X(33.54), Z(z)), park.groundHeight(X(33.54), Z(mid)));
    near(park.groundHeight(X(z > end.vert[1] ? 34.3 : 33.95), Z(z)), H(y));
  }
}
for (const x of [plaza.start + .1, 14, shoulderX]) for (const z of [8.44, 8.86, 9.12]) {
  near(park.groundHeight(X(x), Z(z)), H(plaza.height * (z - plaza.foot) / (plaza.crest - plaza.foot)));
}
for (const edge of park.edges!.filter(e => ["Bank Lip", "Plaza Coping", "Extension Coping"].includes(e.name))) {
  for (const t of [.01, .5, .99]) {
    const s = edge.profile[0][0] * (1 - t) + edge.profile.at(-1)![0] * t;
    const x = edge.axis === "x" ? s : edge.cross, z = edge.axis === "z" ? s : edge.cross;
    const y = profileHeight(edge.profile, s);
    near(y, park.groundHeight(x, z));
    ray.ray.origin.set(x, 1, z);
    near(ray.intersectObject(metal, false)[0].point.y, y + H(KLODZKO.coping * .6), 1e-5);
  }
}
const plazaMesh = new Mesh(stages[3], material);
const wingX = quarter.right + .001;
const quarterX = X((quarter.left + quarter.right) / 2);
const crestY = park.groundHeight(quarterX, Z(plaza.crest));
const exitY = H(plaza.height * (plaza.right - quarter.right) / (plaza.right - plaza.end));
for (const z of [plaza.crest, 9.51, 9.62, 9.685, quarter.lip]) {
  const y = park.groundHeight(quarterX, Z(z));
  const arc = (y - crestY) / (H(quarter.top) - crestY);
  const edgeY = exitY + (H(quarter.top) - exitY) * arc;
  near(park.groundHeight(X(quarter.right), Z(z)), edgeY);
  near(park.groundHeight(X(quarter.right - quarter.joinWidth / 2), Z(z)), (y + edgeY) / 2);
  for (const x of [wingX, (wingX + plaza.right) / 2]) {
    near(park.groundHeight(X(x), Z(z)), H(plaza.height * (plaza.right - x) / (plaza.right - plaza.end)));
  }
}
const rollIn = park.ramps.find(r => r.axis === "z" && r.right === X(quarter.right) && r.transition)!;
for (let lane = 0; lane <= 8; lane++) {
  const x = X(quarter.right - quarter.joinWidth * lane / 8 - .00001);
  const tilt = (z: number) => {
    const sample = rampSample(rollIn, x, z);
    return Math.atan(sample.slope * sample.dz);
  };
  let angle = tilt(Z(plaza.crest) - H(.00001));
  for (const [z] of rollIn.profile) {
    if (z < Z(plaza.crest) || z > Z(plaza.crest + quarter.rollIn)) continue;
    const next = tilt(z + H(.00001));
    assert(next >= angle - 1e-6 && next - angle < Math.PI / 60);
    angle = next;
  }
  for (const z of [9.28, 9.32, 9.34, 9.37, 9.41, 9.48, 9.53]) {
    ray.ray.origin.set(x, 1, Z(z));
    near(ray.intersectObject(plazaMesh, false)[0].point.y, park.groundHeight(x, Z(z)), H(.001));
  }
}
const crossings = [
  { axis: "x", seams: [quarter.left, quarter.right], stations: [8.43, 8.54, 8.65, 8.84, 8.98, 9.10], stage: 3 },
  { axis: "z", seams: [end.width, ...end.vert], stations: [32.12, 32.35, 32.5, 32.63, 32.79, 32.91], stage: 1 },
] as const;
for (const { axis, seams, stations, stage } of crossings) {
  const acrossX = axis === "x";
  const mesh = new Mesh(stages[stage], material);
  const objects = [mesh, new Mesh(stages[4], material)];
  const cuts = acrossX ? [shoulderX, quarter.left + quarter.joinWidth, quarter.right - quarter.joinWidth, ...seams] : seams;
  for (const cut of cuts) for (const s of stations) {
    const x = X(acrossX ? cut : s), z = Z(acrossX ? s : cut);
    const sample = (offset: number) => {
      const u = x + (acrossX ? H(offset) : 0), v = z + (acrossX ? 0 : H(offset));
      const part = park.ramps.find(r => contains(r, u, v))!;
      return rampSample(part, x, z);
    };
    const a = sample(-.0001), b = sample(.0001);
    near(a.height, b.height, 1e-9);
    near(a.dx * a.slope, b.dx * b.slope);
    near(a.dz * a.slope, b.dz * b.slope);
    for (const delta of [-.173, -.003, .003, .173]) {
      const u = x + (acrossX ? H(delta) : 0), v = z + (acrossX ? 0 : H(delta));
      const part = park.ramps.find(r => contains(r, u, v))!;
      const p = rampSample(part, u, v);
      near(profileHeight(rampProfile(part, u, v), p.u), p.height);
      ray.ray.origin.set(u, 1, v);
      const hits = ray.intersectObjects(objects, false);
      near(hits.find(hit => hit.object === mesh)!.point.y, p.height, H(.002));
      near(hits[0].point.y, park.groundHeight(u, v), H(.002));
      const impact = { x: u, z: v, ground: p.height, vx: .31, vy: -.27, vz: .21, speed: 0 };
      landing(impact, part);
      near(impact.vy, p.slope * (p.dx * impact.vx + p.dz * impact.vz));
    }
  }
}
for (const rail of park.rails) for (const [u, y] of rail.profile!) {
  ray.ray.origin.set(Math.max(rail.x1 + 1e-5, Math.min(rail.x2 - 1e-5, u)), 1, rail.z1);
  near(ray.intersectObject(metal, false)[0].point.y, y, 1e-5);
}
for (const aspect of [360 / 800, 390 / 844, 9 / 16, 4 / 3, 16 / 9, 21 / 9]) {
  const view = new PerspectiveCamera(aspect < 1 ? 75 : 50, aspect, .01, 100);
  const world = new Matrix4().makeRotationY(.2).setPosition(0, -.5, -2);
  overview(view, world, 0);
  assert(view.position.length() === 0);
  overview(view, world, 1, 1);
  assert(view.position.length() === 0 && view.quaternion.w === 1);
  overview(view, world, 1);
  view.updateMatrixWorld();
  for (const [x, z] of boundary) {
    const p = new Vector3(x, park.groundHeight(x, z), z).applyMatrix4(world).project(view);
    assert(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1, `Park clipped at ${aspect}`);
  }
}
for (const aspect of [320 / 940, 360 / 800, 390 / 844, 9 / 16]) {
  const view = new PerspectiveCamera(75, aspect, .01, 100);
  const { MONITOR_POSITION, PLANE_Z, CRT_SCREEN_CLEARANCE } = CONFIG.workstation;
  const world = new Matrix4().makeTranslation(-MONITOR_POSITION.x, -.281, PLANE_Z - MONITOR_POSITION.z - CRT_SCREEN_CLEARANCE);
  const target = new Vector3();
  for (let i = 0; i <= 40; i++) {
    const zoom = Math.max(0, i / 20 - 1);
    frameMobileMonitor(view, target, .352, zoom);
    view.lookAt(target);
    overview(view, world, i / 20, zoom);
    view.updateMatrixWorld();
    const wall = new Vector3(-1.35, 2.5, -.7).applyMatrix4(world).project(view);
    assert(wall.y > 1, `Visible sky over the wall at ${aspect}, frame ${i}`);
  }
}
for (const aspect of [320 / 940, 390 / 844, 3 / 4, 16 / 9, 21 / 9]) {
  const view = new PerspectiveCamera(75, aspect, .01, 100);
  const world = new Matrix4().makeRotationY(.2).setPosition(0, -.5, -2);
  const rig = createDeskCamera();
  const { board: rider } = new SkateGame(false, () => {});
  const half = SKATE_PARK.boardLength / 2;
  const { MONITOR_POSITION, MONITOR_YAW } = CONFIG.workstation;
  const angle = aspect < 1 ? 0 : MONITOR_YAW * Math.PI / 180;
  const corners = [-.176, .176].flatMap(x => [.149, .413].map(y =>
    new Vector3(MONITOR_POSITION.x + x * Math.cos(angle), y, MONITOR_POSITION.z - x * Math.sin(angle)).applyMatrix4(world)));
  const project = (x: number) => new Vector3(x, rider.y, rider.z).applyMatrix4(world).project(view);
  const deckSize = () => Math.abs(project(rider.x + half).x - project(rider.x - half).x);
  const render = () => {
    rig.frame(view, world, 1, 0, false);
    view.updateMatrixWorld();
    const p = project(rider.x);
    assert(Math.abs(p.x) < .7 && Math.abs(p.y) < .6 && Math.abs(p.z) < 1);
    for (const corner of corners) {
      const screen = corner.clone().project(view);
      assert(Math.abs(screen.x) < .85 && Math.abs(screen.y) < .9 && Math.abs(screen.z) < 1, "CRT left the frame");
    }
    return deckSize();
  };
  rig.update(rider, 0);
  const resting = render();
  const initial = view.position.clone(), rotation = view.quaternion.clone();
  rig.frame(view, world, 1, 0, true);
  view.updateMatrixWorld();
  assert(resting > 1.8 * deckSize());
  rider.heading += Math.PI;
  rider.yaw += Math.PI;
  rider.roll += Math.PI;
  rig.update(rider, 1 / 30);
  render();
  near(initial.distanceTo(view.position), 0);
  near(rotation.angleTo(view.quaternion), 0);
  rider.x = MONITOR_POSITION.x - SKATE.ride.turbo;
  rig.update(rider, 0, true);
  render();
  const approach = view.position.clone();
  rider.vx = SKATE.ride.turbo;
  for (let i = 0; i < 60; i++) {
    rider.x += rider.vx / 60;
    rig.update(rider, 1 / 60);
    render();
  }
  const moving = render(), movingX = project(rider.x).x;
  assert(approach.distanceTo(view.position) > .4);
  rider.vx = 0;
  rig.update(rider, 0, true);
  assert(moving < render());
  assert(movingX < project(rider.x).x);
  const before = view.position.clone();
  rider.mode = "fall";
  rider.y = -.45;
  rig.update(rider, .1);
  rig.frame(view, world, 1, 0, false);
  near(before.distanceTo(view.position), 0);
  for (const [x, z] of [...boundary, [0, -.68], [1.18, -.4], [-.55, .1], [park.bounds.right, .1], [park.bounds.right, Z(14)]]) {
    const y = park.groundHeight(x, z);
    Object.assign(rider, { x, z, y, ground: y, vx: 0, mode: "ride" });
    rig.update(rider, 1 / 30, true);
    render();
  }
  const x = park.bounds.right - half;
  for (const z of [park.bounds.back + half, Z(0), Z(end.width), Z(KLODZKO.depth) - half]) {
    const ground = park.groundHeight(x, z);
    Object.assign(rider, { x, z, y: ground + .24, ground, mode: "air" });
    rig.update(rider, 0, true);
    for (const reduced of [true, false]) {
      rig.frame(view, world, 1, 0, reduced);
      const eye = view.position.clone().applyMatrix4(world.clone().invert());
      const crossing = new Vector3(x, rider.y, z).lerp(eye, (x - X(alcove.wall)) / (x - eye.x));
      assert(crossing.z < Z(KLODZKO.depth) + alcove.overrun && crossing.z > alcove.back);
      if (rider.y < H(end.height) + .25) assert(crossing.y < alcove.ceiling);
      view.updateMatrixWorld();
      const visible = project(x);
      assert(Math.abs(visible.x) < .96 && Math.abs(visible.y) < .96);
    }
  }
  view.position.set(0, 0, 0);
  rig.frame(view, world, 1, 1, false);
  assert.equal(view.position.length(), 0);
}
for (const portrait of [true, false]) {
  const { ramps, rails, terrain } = park;
  park.setDesk(portrait, .4);
  const resized = createPark(portrait, .4);
  for (const u of [-15, -10, 0, 6, 15, 16.5, 22.5, 27, 31, 32.7]) for (const z of [1.65, 3.8, 7.35, 10.1, 12.35]) {
    const x = SKATE_BOWL.pipe.x + u;
    near(park.groundHeight(X(x), Z(z)), resized.groundHeight(X(x), Z(z)));
  }
  assert.equal(park.ramps, ramps);
  assert.equal(park.rails, rails);
  assert.equal(park.terrain, terrain);
  assert.deepEqual(park.solids, resized.solids);
  assert.deepEqual(park.tunnel, resized.tunnel);
  assert.deepEqual(park.monitor, resized.monitor);
  for (let x = -.9; x < .96; x += .061) for (let z = -.51; z < .36; z += .057) {
    near(park.groundHeight(x, z), resized.groundHeight(x, z));
  }
}
for (const geometry of [base, ...stages, gallery, rooftop]) geometry.dispose();
material.dispose();

const events: SkateEvent[] = [];
const game = new SkateGame(false, event => events.push(event));
const { input, board } = game;
const lines = makeGrindLines(game.park);
const trick = (name: string) => events.some(event => event.type === "trick" && event.name === name);
function start(x: number, z: number, heading: number, speed = .42, ceiling = park.gallery!.bottom) {
  input.clear();
  game.reset();
  events.length = 0;
  const y = game.park.groundHeight(x, z, ceiling);
  Object.assign(board, { x, z, y, ground: y, heading, yaw: heading, speed,
    vx: Math.cos(heading) * speed, vz: -Math.sin(heading) * speed });
  supportPose(game.park, board, heading, 0, 0, undefined, board.support);
  input.set("up", true);
}
function advance(ticks: number) {
  for (let i = 0; i < ticks; i++) game.update(SKATE.ride.tick);
  return board.mode;
}

const hull = new BoardHull();
for (const { axis, seams, stations } of crossings) for (const seam of seams) {
  const acrossX = axis === "x";
  const limit = acrossX ? X(seam) : Z(seam);
  for (const s of stations) for (const sign of [-1, 1]) {
    const from = seam - sign * .42;
    const heading = acrossX ? sign === 1 ? 0 : Math.PI : -sign * Math.PI / 2;
    start(X(acrossX ? from : s), Z(acrossX ? s : from), heading, .56);
    for (let tick = 0; tick < 18 && sign * (board[axis] - limit) < H(.38); tick++) {
      const previous = board[axis], { x, y, z } = board.support;
      assert.equal(advance(1), "ride", `Crossing ${axis}=${seam} at ${s} in direction ${sign}`);
      assert(sign * (board[axis] - previous) > .001);
      near(board.y, game.park.groundHeight(board.x, board.z));
      const p = board.support;
      assert(Math.hypot(p.x - x, p.y - y, p.z - z) < .01);
      hull.update(p, board.steer);
      for (let i = 0; i < hull.points.length; i += 3) {
        const floor = game.park.groundHeight(p.x + hull.points[i], p.z + hull.points[i + 2]);
        assert(floor - p.y - hull.points[i + 1] < .00065);
      }
    }
    assert(sign * (board[axis] - limit) >= H(.38));
    const { x, y, z } = board;
    board.y -= H(.03);
    near(sweptLanding(game.park.ramps, board, x, y + H(.03), z), y);
  }
}

function boardRotation() {
  const { roll, yaw, pitch } = board.support;
  return new Quaternion().setFromEuler(new Euler(roll, yaw, pitch, "YZX"));
}
for (const z of [9.1, 9.18, 9.25]) for (const sign of [-1, 1]) {
  const seam = X(quarter.right);
  start(seam - sign * H(.5), Z(z), sign === 1 ? 0 : Math.PI, .56);
  for (let tick = 0; tick < 24 && sign * (board.x - seam) < H(.38); tick++) {
    const prev = board.x, rotation = boardRotation();
    assert.equal(advance(1), "ride", `Plaza corner at ${z} in direction ${sign}`);
    assert(sign * (board.x - prev) > 0);
    assert(rotation.angleTo(boardRotation()) < Math.PI / 24);
    near(board.y, park.groundHeight(board.x, board.z));
  }
  assert(sign * (board.x - seam) >= H(.38));
}
for (const x of [23.25, 23.45, 23.65, 23.85, 23.91, 23.99, 24.048]) for (const sign of [-1, 1]) {
  const target = Z(plaza.crest + sign * quarter.rollIn);
  start(X(x), Z(sign > 0 ? 8.85 : 9.51), -sign * Math.PI / 2, .43);
  for (let tick = 0; tick < 24 && sign * (board.z - target) < 0; tick++) {
    const previous = board.z, rotation = boardRotation(), { x: px, y: py, z: pz } = board.support;
    assert.equal(advance(1), "ride", `Plaza roll-in at ${x} in direction ${sign}`);
    assert(sign * (board.z - previous) > 0);
    assert(rotation.angleTo(boardRotation()) < Math.PI / 22);
    assert(Math.hypot(board.support.x - px, board.support.y - py, board.support.z - pz) < H(.13));
    near(board.y, park.groundHeight(board.x, board.z));
  }
  assert(sign * (board.z - target) >= 0);
}

const lipSpeeds: number[] = [];
const rim = pocket.ramp.bend!.rows(H(KLODZKO.hip.run));
for (const [x, z] of rim) {
  if (z < Z(.5) || z > Z(7.5)) continue;
  const { dx, dz } = rampFrame(pocket.ramp, x, z);
  const approach = H(KLODZKO.hip.run + .7);
  start(x - approach * dx, z - approach * dz, Math.atan2(-dz, dx), .72);
  for (let i = 0; i < 80 && board.mode === "ride"; i++) advance(1);
  assert.equal(board.mode, "air");
  assert(board.vy > .15);
  near(board.y, H(KLODZKO.hip.height));
  lipSpeeds.push(board.vy);
}
assert(lipSpeeds[0] > lipSpeeds.at(-1)! * 1.7);

assert.equal(lines.filter(line => line.ramp?.bowl).length, park.edges!.filter(edge => edge.ramp.bowl).length);
assert.equal(lines.filter(line => !line.ramp?.bowl).length, 52);
for (const line of lines) for (const sign of [-1, 1]) {
  const at = sign < 0 ? line.end - .003 : line.start + .003;
  const { dx, dz, cross } = lineFrame(line, at);
  const heading = Math.atan2(-sign * dz, sign * dx);
  start(line.axis === "x" ? at : cross, line.axis === "z" ? at : cross, heading, line.length > 1 ? .64 : .42, line.heightAt(at) + .001);
  Object.assign(board, { mode: "air", vy: -.45, y: line.heightAt(at) + .001 });
  const grind = catchGrind(lines, board, input, false);
  assert(grind && grind.line === line, `Missed ${line.name} in direction ${sign}`);
  engageGrind(grind, board, game.park);
  let exit;
  for (let i = 0; i < 550 && !exit; i++) {
    exit = advanceGrind(grind, board, input, game.park);
    const along = board[line.axis];
    const frame = lineFrame(line, along);
    near(board.y, line.heightAt(along));
    near(board[line.axis === "x" ? "z" : "x"], frame.cross);
    near(line.positionAt(line.distanceAlong(along)), along);
  }
  assert.equal(exit, "end", line.name);
  near(board[line.axis], sign < 0 ? line.start : line.end);
}

start(X(7.85), Z(5.29), 0);
input.flick("ollie");
assert.equal(advance(58), "grind");
assert(trick("50-50 Grind"));
assert.equal(advance(108), "ride");
assert(board.x > X(14));

start(X(11.45), Z(10.65), Math.PI);
input.flick("ollie");
assert.equal(advance(70), "ride");
assert(trick("Kłodzko Three"));
assert(board.x < X(9.51));
start(X(13.18), Z(10.65), Math.PI);
advance(90);
assert(!trick("Kłodzko Three"));

for (const [x, z, heading, speed, height] of [
  [6.7, 6.65, 0, 0, 1.5], [28, 11.3, 0, .7, 1.88], [25.9, -5.5, 0, .7, 1.5], [22, 5.4, -Math.PI / 2, .45, .94],
]) {
  start(X(x), Z(z), heading, speed);
  input.set("lip", true);
  let i = 0;
  while (advance(1) !== "stall" && i++ < 700) continue;
  assert.equal(advance(30), "stall");
  assert(board.y >= H(height) && board.y < H(height + .15));
  input.set("lip", false);
  assert.equal(advance(1), "dropIn");
  for (let tick = 0; tick < 125 && board.y > 0; tick++) advance(1);
  assert.equal(board.mode, "ride");
  assert(trick("Drop In"));
  assert(board.speed > .4);
  near(board.y, 0);
}

for (const portrait of [false, true]) {
  const ride = new SkateGame(portrait, () => {});
  ride.input.set("up", true);
  for (let i = 0; i < 700 && ride.board.mode === "ride"; i++) ride.update(SKATE.ride.tick);
  assert.equal(ride.board.mode, "air");
  assert(ride.board.vy > .35);
  near(ride.board.y, H(1.5));
}

for (const direction of [1, -1]) {
  start(X(24.8), Z(direction * .7), direction * Math.PI / 2);
  assert.equal(advance(32), "ride");
  assert((board.z - Z(0)) * direction < -H(.6));
}
assert.equal(park.fixtures?.length, 3);
for (const pole of park.fixtures!) {
  assert(pole.left > X(35) && pole.right < park.bounds.right && pole.top < alcove.ceiling);
  near(park.bounds.right - pole.x, H(KLODZKO.lighting.inset));
  near(park.groundHeight(pole.x, pole.z), pole.bottom);
  start(X(alcove.deckEnd - 1.1), pole.z, 0);
  assert.equal(advance(38), "ride");
  near(board.x + SKATE_PARK.boardLength / 2, pole.left, .002);
  near(board.vx, 0);
}
const lip = park.edges!.find(e => e.name === "Corner Coping")!;
assert(lip.trace);
near(lip.trace[0][0], Z(mega.foot));
near(lip.trace[0][1], X(pipe.east));
near(lip.trace.at(-1)![0], Z(end.width));
for (const [z, x] of lip.trace.slice(1, -1)) {
  ray.ray.origin.set(x, 1, z);
  near(ray.intersectObject(metal, false)[0].point.y, H(end.height + KLODZKO.coping * .6), 1e-5);
}
for (let z = alcove.back + .001; z < Z(.1); z += .0129) {
  for (let x = X(mini.toe) + .001; x < park.bounds.right; x += .007) {
    ray.ray.origin.set(x, 1, z);
    const [hit] = ray.intersectObjects(pavement, false);
    const y = park.groundHeight(x, z, x < X(mega.left) ? park.gallery!.bottom : Infinity);
    if (y > 0) near(hit.point.y, y, H(.003));
    if (x >= X(31.3) && z > Z(mega.foot)) near(y, H(end.height));
    if (x > X(alcove.wall) && z < Z(mega.foot)) near(y, park.groundHeight(X(35), z));
  }
}
for (const [x, z] of mini.turn.rows(H(end.run))) {
  const { dx, dz } = mini.turn.frame(x, z);
  const approach = H(end.run + .7);
  start(x - approach * dx, z - approach * dz, Math.atan2(-dz, dx), .72);
  for (let i = 0; i < 80 && board.mode === "ride"; i++) advance(1);
  assert.equal(board.mode, "air");
  assert(board.vy > .5);
  near(board.y, H(end.height));
}
near(X(mega.left), CONFIG.workstation.RIGHT_WALL_X);
near(X(mega.right), park.bounds.right);
for (const z of [-.61, -.49, -.41]) {
  start(X(26.3), z, 0, .74);
  for (let i = 0; i < 80; i++) {
    advance(1);
    assert(board.x <= X(mega.left) && board.mode === "ride");
  }
  assert(board.vx < 0);
}
for (const z of [-.25, -.15]) {
  start(X(31.5), z, 0);
  assert.equal(advance(160), "ride");
  near(board.x + SKATE_PARK.boardLength / 2, park.bounds.right, .002);
  near(board.vx, 0);
  near(board.y, H(end.height));
  start(X(26.3), z, 0, .74);
  for (let i = 0; i < 80 && board.mode === "ride"; i++) game.update(SKATE.ride.tick);
  assert.equal(board.mode, "air");
  assert(board.vy > .15);
  near(board.y, H(end.height));
}
start(X(36.75), Z(-6), -Math.PI / 2);
assert.equal(advance(226), "ride");
assert(board.z > Z(5) && !board.nitro);
near(board.y, H(end.height));
start(X(36.75), Z(6), Math.PI / 2);
assert.equal(advance(175), "ride");
assert(board.nitro && board.z < Z(-3) && board.z > Z(mega.foot));
near(board.y, H(end.height));
advance(180);
assert(trick("Ceiling Tap") && board.vz > 0);
start(X(24.4), Z(13.2), -Math.PI / 2);
assert.equal(advance(44), "fall");
start(X(8.5), Z(10.6), 0, .6);
assert.equal(advance(90), "ride");
assert(board.x < X(10.04) && board.speed < .01);
start(X(11), Z(6.67), Math.PI / 2);
advance(85);
assert(board.z > Z(5.29) && board.speed < .01);

for (const [x, z, heading, speed, pop] of [
  [32.1052, 4.7104, .7283, .5517, 5], [22.8609, 10.4615, -2.0313, .5016, 9],
  [29, 11.237, .091, .461, -1], [29, 10.4345, -.2863, .5363, -1],
  [29, 10.4925, .0197, .734, -1], [29, 11.395, -.174, .656, -1],
]) {
  start(X(x), Z(z), heading, speed);
  for (let i = 0; i < 165; i++) {
    if (i === pop) input.flick("kickflip");
    const { x, y, z } = board;
    const mode = advance(1);
    if (mode === "fall" || mode === "bail" || board.z < Z(0)) break;
    assert(board.y >= game.park.groundHeight(board.x, board.z) - .0003);
    assert(Math.hypot(board.x - x, board.y - y, board.z - z) < .013);
  }
}

for (const [x, z, heading, speed, pop, flick, turns] of [
  [-20.1, 15, Math.PI / 2, .61, -1, "ollie", []],
  [23.208, 6.404, .254, .769, 40, "kickflip", []],
  [17.957, 7.281, -.997, .783, 8, "ollie", []],
  [29, 9.605, -.381, .772, -1, "ollie", []],
  [13.499, 3.415, .653, .704, 17, "ollie", []],
  [18.409, 8.849, -2.717, .602, 40, "ollie", [-.315, .72, .477]],
  [14.353, .672, -1.84, .517, 45, "kickflip", []],
  [32.374, 8.486, 1.155, .706, -1, "ollie", [-.701, -.587, .328]],
] as const) {
  start(X(x), Z(z), heading, speed);
  for (let i = 0; i < 164; i++) {
    if (i === pop) input.flick(flick);
    if (turns.length && i % 42 === 41) input.stick(turns[Math.floor(i / 42)], -1);
    const { x: px, y: py, z: pz } = board.support;
    const mode = advance(1);
    if (mode === "fall" || mode === "bail" || board.z < Z(-.5)) break;
    const p = board.support;
    assert(Math.hypot(p.x - px, p.y - py, p.z - pz) < .016, `Deck jumped at ${x},${z} tick ${i}`);
    if (board.z >= Z(0)) assert(board.y >= game.park.groundHeight(board.x, board.z) - .0003);
    hull.update(p, board.steer);
    for (const ramp of game.park.ramps) {
      if (p.y + hull.high <= ramp.base[0]) continue;
      if (p.x + hull.maxX < ramp.left || p.x + hull.minX > ramp.right ||
        p.z + hull.maxZ < ramp.back || p.z + hull.minZ > ramp.front) continue;
      for (let j = 0; j < hull.points.length; j += 3) {
        const u = p.x + hull.points[j], v = p.z + hull.points[j + 2];
        if (!contains(ramp, u, v)) continue;
        const depth = rampHeight(ramp, u, v) - p.y - hull.points[j + 1];
        if (depth <= 0) continue;
        const side = Math.min(u - ramp.left, ramp.right - u, v - ramp.back, ramp.front - v);
        assert(Math.min(side, depth / Math.hypot(1, rampSlope(ramp, u, v))) < .00065,
          `Deck clipped concrete at ${x},${z} tick ${i}`);
      }
    }
  }
}

console.log("PASS: Kłodzko slab and riding surfaces, desktop access, camera coverage, grinds, collisions, drop-ins and stair gap.");
