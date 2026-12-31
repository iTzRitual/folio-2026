import assert from "node:assert/strict";
import { Mesh, Raycaster, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, FRONT_BOWL } from "@/config/skatePipe";
import { rampHeight } from "@/lib/skate/course";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import type { Park } from "@/lib/skate/park";
import { pipeFrame, shellThickness, skylight } from "@/lib/skate/pipePlan";

export function checkPipeBank(park: Park, concrete: Mesh, glass: Mesh) {
  assert(!park.rails.some(rail => rail.name === "Tunnel Rail"));
  const roof = park.ramps.find(part => part.approach);
  assert.equal(!!roof, FRONT_BOWL);
  if (!roof?.approach) return;
  const { profile, bend } = roof.approach;
  assert(bend && roof.bend);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const deck = H(ALAMOSA_DECK);
  const grade = (i: number) => {
    const [a, h] = roof.profile[i], [b, k] = roof.profile[i + 1];
    return (k - h) / (b - a);
  };
  assert.equal(profile[0][1], deck);
  assert(grade(0) >= 0 && grade(0) < .02);
  for (let i = 1; i < profile.length - 1; i++) {
    assert(grade(i) > grade(i - 1) && grade(i) - grade(i - 1) < .04);
  }
  assert(Math.abs(grade(profile.length - 1) - grade(profile.length - 2)) < .04);
  for (let i = 1; i < roof.profile.length; i++) {
    const u = (roof.profile[i - 1][0] + roof.profile[i][0]) / 2;
    const [a, b] = roof.bend.rows(u);
    for (const t of [.09, .27, .55, .81, .93]) {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const y = rampHeight(roof, x, z);
      ray.ray.origin.set(x, 1, z);
      const [hit] = ray.intersectObjects([concrete, glass]);
      assert(hit && Math.abs(hit.point.y - y) < H(.001));
      assert(Math.abs(park.groundHeight(x, z, y + H(.01)) - y) < H(.001));
    }
  }

  const hull = new BoardHull();
  for (const x of [15.4, 16.3, 17.5]) {
    const game = new SkateGame({ ...park, spawn: { x: X(x), z: Z(11.95), yaw: -Math.PI / 2 } }, () => {});
    const b = game.board, p = b.support;
    game.input.set("up", true);
    let peak = deck;
    for (let i = 0; i < 278; i++) {
      const { x, y, z } = p;
      game.update(SKATE.ride.tick);
      assert(Math.hypot(p.x - x, p.y - y, p.z - z) < H(.14));
      if (b.z < Z(23.35)) {
        assert.equal(b.mode, "ride");
        assert(p.z > z);
        assert(Math.abs(b.y - park.groundHeight(b.x, b.z, b.y + H(.01))) < H(.001));
      }
      peak = Math.max(peak, b.y);
      hull.update(p, b.steer);
      for (let j = 0; j < hull.points.length; j += 3) {
        const px = p.x + hull.points[j], py = p.y + hull.points[j + 1], pz = p.z + hull.points[j + 2];
        const dy = py - skylight.centerY, dz = pipeFrame.z(px, pz) - skylight.z;
        if (dy < 0) continue;
        assert(Math.hypot(dy, dz) >= skylight.radius + shellThickness(Math.atan2(dz, dy)) - H(.001));
      }
    }
    assert(peak > skylight.centerY + skylight.radius);
    assert(b.z > Z(25) && b.mode === "ride" && Math.abs(b.y - deck) < H(.001));
  }
  const reverse = new SkateGame({ ...park, spawn: { x: X(16.4), z: Z(17.25), yaw: Math.PI / 2 } }, () => {});
  reverse.input.set("up", true);
  for (let i = 0; i < 80; i++) {
    const { z } = reverse.board;
    reverse.update(SKATE.ride.tick);
    assert(reverse.board.z < z && reverse.board.mode === "ride");
  }
  assert(reverse.board.z < Z(14) && Math.abs(reverse.board.y - deck) < H(.001));
  console.log("PASS: Tangent pipe approach, three runs over concrete and glass, reverse descent.");
}
