import assert from "node:assert/strict";
import { Mesh, Raycaster, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { ALAMOSA_DECK, FRONT_BOWL } from "@/config/skatePipe";
import { SkateGame } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import type { Park } from "@/lib/skate/park";
import { pipeFrame, shellThickness, skylight } from "@/lib/skate/pipePlan";

export function checkPipeLedge(park: Park, concrete: Mesh, metal: Mesh) {
  const rail = park.rails.find(r => r.name === "Tunnel Rail");
  assert.equal(!!rail, FRONT_BOWL);
  if (!rail) return;
  const { x1, x2, z1, y } = rail;
  const deck = H(ALAMOSA_DECK), crest = park.groundHeight(X(16.3), z1);
  assert(x2 - x1 > H(6) && y > crest && crest > deck + H(.4));
  assert(Math.abs(pipeFrame.x(x1, z1) - skylight.right) < H(.05));
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  function surface(mesh: Mesh, x: number, z: number, height = park.groundHeight(x, z)) {
    ray.ray.origin.set(x, 1, z);
    const [hit] = ray.intersectObject(mesh);
    assert(hit && Math.abs(hit.point.y - height) < H(.001));
  }
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    surface(concrete, X(16.3), Z(14 + 2.5 * t));
    surface(concrete, X(9.15 + 6 * t), Z(16.74));
    surface(metal, x1 + (x2 - x1) * t, z1, y);
  }

  const hull = new BoardHull();
  function run(x: number, z: number, yaw: number) {
    const game = new SkateGame({ ...park, spawn: { x: X(x), z: Z(z), yaw } }, () => {});
    game.input.set("up", true);
    return game;
  }
  function advance(game: SkateGame) {
    const b = game.board, p = b.support;
    const { x, y, z } = p;
    game.update(SKATE.ride.tick);
    assert(Math.hypot(p.x - x, p.y - y, p.z - z) < H(.13));
    if (b.mode === "ride") assert(Math.abs(b.y - park.groundHeight(b.x, b.z)) < H(.001));
    hull.update(p, b.steer);
    for (let i = 0; i < hull.points.length; i += 3) {
      const px = p.x + hull.points[i], py = p.y + hull.points[i + 1], pz = p.z + hull.points[i + 2];
      assert(py >= park.groundHeight(px, pz) - H(.001));
      const u = pipeFrame.x(px, pz);
      if (u < skylight.left || u > skylight.right || py < skylight.centerY) continue;
      const dz = pipeFrame.z(px, pz) - skylight.z, dy = py - skylight.centerY;
      assert(Math.hypot(dy, dz) >= skylight.radius + shellThickness(Math.atan2(dz, dy)) - 1e-7);
    }
    return b;
  }

  const straight = run(16.3, 11.95, -Math.PI / 2);
  for (let i = 0; i < 150; i++) assert.equal(advance(straight).mode, "ride");
  assert.equal(straight.board.y, crest);
  const exit = run(15.7, 16.74, Math.PI);
  for (let i = 0; i < 170; i++) {
    if (i === 140 || i === 152) exit.input.set("left", i === 140);
    assert.equal(advance(exit).mode, "ride");
  }
  assert(exit.board.x < x1 && Math.abs(exit.board.y - deck) < H(.001));

  for (const turn of [false, true]) {
    const game = run(17.5, 11.95, -Math.PI / 2);
    let distance = 0;
    for (let i = 0; i < (turn ? 203 : 300); i++) {
      if (i === 50 || i === 123) game.input.set("right", i === 50);
      if (i === 125) game.input.flick("ollie");
      if (turn && (i === 165 || i === 170)) game.input.set("right", i === 165);
      const { x } = game.board;
      const b = advance(game);
      if (i < 125) assert.equal(b.mode, "ride");
      if (b.mode !== "grind") continue;
      const point = game.grindPoint;
      assert(point && point.y === y && point.z === z1 && point.x >= x1 && point.x <= x2);
      distance += x - b.x;
    }
    assert.equal(game.board.mode, "ride");
    assert(distance > H(turn ? .5 : 4.8));
    if (turn) assert(game.board.z < z1 && game.board.y === deck);
    else assert(game.board.x < x1);
  }
  console.log("PASS: Tunnel bank, shell clearance, rail contact, grind exits and roll-down.");
}
