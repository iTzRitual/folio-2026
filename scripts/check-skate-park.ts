import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { SKATE } from "../src/config/skate";
import { SKATE_PARK } from "../src/config/skatePark";
import { BOARD_LENGTH, createPark, PARK_LANDINGS } from "../src/lib/skate/park";
import { railHardware, rampSurface } from "../src/components/Skate/ParkGeometry";

const { ride } = SKATE;
const { drop } = SKATE_PARK;
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-6, `Expected ${b}, measured ${a}`);
const ray = new Raycaster(new Vector3(0, .3, 0), new Vector3(0, -1, 0));
for (const portrait of [false, true]) {
  const { spawn, ramps, rails, bounds, walls, groundHeight } = createPark(portrait);
  const [first, second] = rails;
  assert.equal(PARK_LANDINGS.length, ramps.length + rails.filter(rail => groundHeight(rail.x1, rail.z1) === 0).length);
  assert(PARK_LANDINGS.every((t, i) => t >= drop.duration && (!i || t > PARK_LANDINGS[i - 1])));
  assert(PARK_LANDINGS[PARK_LANDINGS.length - 1] + drop.rebound < SKATE.presentation.dropDuration);
  assert(spawn.x > second.x2 + BOARD_LENGTH && spawn.x < first.x1 - BOARD_LENGTH);
  near(first.z1, spawn.z);
  near(second.z1, spawn.z);
  for (let x = second.x1; x <= first.x2; x += .002) {
    for (const z of [spawn.z - .01, spawn.z + .01]) {
      near(groundHeight(x, z), 0);
      assert(!walls.some(w => x >= w.left && x <= w.right && z < w.front && z >= w.back));
    }
  }
  for (const ramp of ramps) {
    const { geometry } = rampSurface(ramp);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    for (let i = 1; i < ramp.profile.length; i++) {
      const [x0, h0] = ramp.profile[i - 1], [x1, h1] = ramp.profile[i];
      assert(x1 >= x0);
      if (x1 === x0) {
        assert(Math.abs(h1 - h0) < ride.stepHeight);
        continue;
      }
      const speed = ride.cruise * ride.tick;
      assert(Math.abs(h1 - h0) / (x1 - x0) * speed < ride.stepHeight);
      for (const t of [.2, .5, .8]) {
        const x = x0 + (x1 - x0) * t;
        const z = ramp.back + (ramp.front - ramp.back) * t;
        ray.ray.origin.set(x, .3, z);
        const [hit] = ray.intersectObject(mesh);
        assert(hit && hit.face && hit.face.normal.y > 0);
        near(hit.point.y, groundHeight(x, z));
      }
    }
    geometry.dispose();
    mesh.material.dispose();
  }
  for (const x of [bounds.left, bounds.right]) {
    assert(groundHeight(x, spawn.z) >= ride.launchHeight);
  }
  for (const rail of rails) {
    const midX = (rail.x1 + rail.x2) / 2;
    const floor = groundHeight(midX, rail.z1);
    const model = railHardware(rail, floor);
    model.computeBoundingBox();
    const box = model.boundingBox!;
    near(box.min.y, floor);
    near(box.min.x, rail.x1);
    near(box.max.x, rail.x2);
    assert(Math.abs(box.max.y - rail.y) < .001);
    assert(rail.y > floor && rail.y - floor < ride.ollie ** 2 / (2 * ride.gravity));
    model.dispose();
  }
}
console.log("PASS: fingerboard spawn, drop timing, rideable transitions and mesh contacts at both desk layouts.");
