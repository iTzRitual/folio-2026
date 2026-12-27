import { testPark } from "./skate-test-park";
import assert from "node:assert/strict";
import { SKATE } from "../src/config/skate";
import { SKATE_PARK } from "../src/config/skatePark";
import { SKATE_SOLIDS } from "../src/config/skateSolids";
import { SkateCamera } from "../src/lib/skate/camera";
import { SkateGame, type SkateEvent } from "../src/lib/skate/game";
import { BoardHull } from "../src/lib/skate/hull";
import { Obstacles } from "../src/lib/skate/obstacles";
import { insideSolid } from "../src/lib/skate/park";
import { spawnBoard } from "../src/lib/skate/ride";
import { BOARD_SHAPE, supportPose } from "../src/lib/skate/support";

const { tick, cruise } = SKATE.ride;
const near = (a: number, b: number, tolerance = 1e-7) => assert(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);

function run(portrait: boolean, tablet = 0) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(testPark(portrait), e => events.push(e));
  const { board: b, park, input } = game;
  park.setTablet(tablet);
  function start(x: number, z: number, heading: number, speed = 0, y = park.groundHeight(x, z, .0033)) {
    Object.assign(b, { x, z, y, ground: y, heading, yaw: heading, speed,
      vx: speed * Math.cos(heading), vz: -speed * Math.sin(heading) });
    supportPose(park, b, heading, 0, 0, undefined, b.support);
    input.set("up", true);
  }
  function advance(ticks: number, done?: () => boolean) {
    for (let i = 0; i < ticks; i++) {
      const { x, z } = b;
      game.update(tick);
      assert(Math.hypot(b.x - x, b.z - z) < .01, `Jump in position at ${x} ${z}`);
      assert(b.mode !== "bail" && b.mode !== "fall", `${b.mode} at ${x} ${z}`);
      if (done?.()) return;
    }
    if (done) assert.fail(`Blocked at ${b.x} ${b.y} ${b.z}`);
  }
  return { start, advance, b, park, input, events };
}

for (const [portrait, tablet] of [[false, 0], [true, 0], [true, 1]] as const) {
  for (const direction of [-1, 1]) for (const lane of [0, .5, 1]) {
    const { start, advance, b, park } = run(portrait, tablet);
    const left = direction > 0;
    const bridge = park.ramps.find(r => r.kind === "bridge" && r.drop === 2 && (r.left < 0) === left)!;
    const z = bridge.back + .01 + lane * (bridge.front - bridge.back - .02);
    start(left ? -.583 : 1.168, z, left ? 0 : Math.PI);
    advance(500, () => left ? b.x > .02 : b.x < .1);
    near(b.z, z);
    near(b.y, park.roofSurface(b.x, b.z));
    near(b.speed, cruise);
  }
  for (const x of [.055, .09]) {
    const { start, advance, b, park, input, events } = run(portrait, tablet);
    const camera = new SkateCamera(park);
    const body = park.solids.filter(s => s.name === "CRTMonitor");
    const eye = camera.chase.position, last = eye.clone(), point = eye.clone();
    start(x, park.spawn.z, Math.PI / 2, .32);
    camera.update(b, tick);
    function clearView() {
      last.copy(eye);
      camera.update(b, tick);
      assert(eye.y > 0 && last.distanceTo(eye) < .02, "Sudden camera move under the monitor");
      for (let i = 0; i < 16; i++) {
        point.copy(eye).lerp(b.support, i / 16);
        assert(!body.some(s => point.y > s.bottom && point.y < s.top && insideSolid(s, point.x, point.z)),
          "Monitor case intersects the sightline to the board");
      }
    }
    for (let i = 0; i < 3; i++) {
      input.set("down", false);
      input.set("up", true);
      advance(260, () => {
        clearView();
        return b.z < park.tunnel.front - .025;
      });
      near(b.speed, cruise);
      input.set("up", false);
      input.set("down", true);
      advance(285, () => {
        clearView();
        return b.z > -.112;
      });
      near(b.y, 0);
      near(b.x, x);
    }
    assert(!events.length);
  }
  for (const z of [-.35, -.678]) {
    const { start, advance, b } = run(portrait, tablet);
    start(-.25, z, 0);
    advance(250, () => b.x > .365);
    near(b.y, 0);
    near(b.speed, cruise);
  }
  {
    const { start, advance, b } = run(portrait, tablet);
    start(.934, -.465, Math.PI / 2, cruise);
    advance(125);
    const hull = new BoardHull();
    hull.update(b.support);
    const nose = b.support.z + hull.minZ;
    assert(nose >= SKATE_PARK.desk.back && nose - SKATE_PARK.desk.back < .001);
    near(b.vz, 0);
    near(b.y, 0);
  }
  {
    const { start, advance, b, park } = run(portrait, tablet);
    start(park.keyX, park.spawn.z, -Math.PI / 2);
    advance(80);
    near(b.z + BOARD_SHAPE.halfLength, -.039, .001);
    near(b.y, 0);
    assert(b.speed < .01);
  }
  {
    const { start, advance, b, park } = run(portrait, tablet);
    const rail = park.rails.find(r => r.name === "Low Rail")!;
    start(.55, rail.z1, 0, cruise);
    advance(120, () => b.x > rail.x2 + BOARD_SHAPE.halfLength);
    near(b.speed, cruise);
  }
  {
    const { start, advance, b, park } = run(portrait, tablet);
    const rail = park.rails.find(r => r.name === "Low Rail")!;
    start(.55, rail.z1 - SKATE_SOLIDS.rail.lowOffset, 0, cruise);
    advance(60);
    near(b.x + BOARD_SHAPE.halfLength, rail.x1 + SKATE_SOLIDS.rail.inset - SKATE_SOLIDS.rail.post, .001);
    near(b.vx, 0);
  }
  {
    const { start, advance, b, park, input, events } = run(portrait, tablet);
    start(.49, park.spawn.z, 0, cruise);
    input.flick("kickflip");
    advance(70, () => b.mode === "grind");
    advance(140, () => b.mode === "ride");
    assert.deepEqual(events.flatMap(e => e.type === "trick" ? [e.name] : []), ["Kickflip", "50-50 Grind"]);
    assert.equal(events.filter(e => e.type === "land").length, 1);
  }
}

for (const [x, z] of [[.055, -.375], [.51, -.56]]) {
  const { start, advance, b, park, events } = run(false);
  const y = park.groundHeight(x, z);
  start(x, z, Math.PI / 2, cruise, y);
  advance(240);
  const hull = new BoardHull();
  hull.update(b.support);
  assert(b.support.z + hull.minZ >= SKATE_PARK.desk.back);
  assert(b.mode === "ride" && b.y > y - .01);
  assert(!events.some(e => e.type === "land"));
}

{
  const { start, advance, b, park } = run(false);
  start(park.keyX, 0, -Math.PI / 2, cruise, park.keyboardHeight(park.keyX, 0));
  let dip = 0;
  advance(90, () => {
    dip = Math.min(dip, b.support.pitch);
    return b.z > .12 && b.mode === "ride";
  });
  assert(dip < -.05 && b.y === 0);
  near(b.support.y, BOARD_SHAPE.clearance);
}

{
  const { start, advance, b } = run(false);
  start(.385, 0, Math.PI / 2, cruise, .043);
  advance(48);
  near(b.x, .385);
  assert(b.z < -.14 && b.mode === "ride");
}

{
  const park = testPark(false), b = spawnBoard(park);
  const hull = new BoardHull(), obstacles = new Obstacles();
  const s = park.solids.find(s => s.name === "RightSpeaker")!;
  const distance = s.halfX + BOARD_SHAPE.halfLength - .001;
  Object.assign(b, { x: s.x - s.cos * distance, z: s.z + s.sin * distance,
    vx: .41 * s.cos + .21 * s.sin, vz: -.41 * s.sin + .21 * s.cos });
  Object.assign(b.support, { x: b.x, z: b.z, yaw: Math.atan2(s.sin, s.cos) });
  hull.update(b.support);
  assert(!obstacles.resolve(park, b, hull, { ...b }));
  near(b.vx * s.cos - b.vz * s.sin, 0);
  near(b.vx * s.sin + b.vz * s.cos, .21);
  near(b.x, b.support.x);
  near(b.z, b.support.z);
}

{
  const park = testPark(false), b = spawnBoard(park);
  const hull = new BoardHull(), obstacles = new Obstacles();
  Object.assign(b, { mode: "air", x: .055, z: -.36, y: park.tunnel.height - BOARD_SHAPE.top - BOARD_SHAPE.clearance + .001, vy: .25 });
  Object.assign(b.support, { x: b.x, y: b.y + BOARD_SHAPE.clearance, z: b.z });
  hull.update(b.support);
  assert(!obstacles.resolve(park, b, hull, { ...b, y: .005 }));
  assert(b.support.y + hull.high <= park.tunnel.height && b.support.y + hull.low >= 0);
  near(b.vy, 0);
  b.support.pitch = .45;
  hull.update(b.support);
  assert(obstacles.resolve(park, b, hull, { ...b, y: .005 }));
}

{
  const { start, advance, b, input, park } = run(true);
  start(.178, .013, Math.PI / 2);
  input.clear();
  input.set("left", true);
  const hull = new BoardHull();
  const gap = park.solids.filter(s => s.name === "Keyboard" || s.name === "Mouse");
  for (let i = 0; i < 125; i++) {
    advance(1);
    hull.update(b.support);
    const p = hull.points;
    for (let j = 0; j < p.length; j += 3) {
      const height = b.support.y + p[j + 1];
      assert(!gap.some(s => height > s.bottom && height < s.top &&
        insideSolid(s, b.support.x + p[j], b.support.z + p[j + 2])), "Steering in a tight gap cannot turn the deck through a prop");
    }
  }
  input.set("left", false);
  input.set("down", true);
  advance(110, () => b.z > .085);
}

{
  const { start, advance, b, input, events } = run(true);
  start(-.18151, -.64781, .13091, .32);
  input.set("manual", true);
  advance(5);
  assert(!events.some(e => e.type === "manual"));
  assert(b.mode === "ride" && b.x > -.17 && Math.abs(b.z + .64781) < .003, "A low case keeps the front truck down");
}

{
  const { start, advance, b, events } = run(true);
  start(-.325, -.112, Math.PI / 2, cruise, .075);
  b.vx = cruise;
  b.vz = 0;
  advance(100, () => {
    if (b.x < -.155) assert(b.y > .03, "A blocked boardslide stays on the bridge");
    return b.x > -.095;
  });
  assert(events.some(e => e.type === "trick" && e.name === "Boardslide"));
  assert(b.mode === "ride" && b.y < .003);
}
