import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { pile } from "@/app/lab/toolbox/gravity";
import { tiles } from "@/app/lab/toolbox/tiles";

const biggest = Math.max(...tiles.map(tile => tile.size));
assert.deepEqual(tiles.filter(tile => tile.size === biggest).map(tile => tile.label).sort(), ["Claude", "Codex", "Gemini"]);
for (const tile of tiles) assert.ok(existsSync("public" + tile.src), tile.src);

for (const compact of [false, true]) {
  const simulation = pile(compact);
  const settle = () => {
    for (let i = 0; i < 960 && simulation.moving(); i++) simulation.advance();
    assert.equal(simulation.moving(), false);
  };
  settle();
  assert.equal(simulation.bodies.length, tiles.length);
  const index = tiles.findIndex(tile => tile.label === "Codex");
  const tile = simulation.bodies[index];
  const { x, y } = tile.getPosition();
  simulation.grab(index, x, y);
  simulation.move(2, 1.5);
  for (let i = 0; i < 65; i++) simulation.advance();
  assert.ok(Math.hypot(tile.getPosition().x - 2, tile.getPosition().y - 1.5) < .15);
  simulation.release();
  settle();
  const floor = tile.getPosition().y;
  simulation.bounce(index);
  for (let i = 0; i < 15; i++) simulation.advance();
  assert.ok(tile.getPosition().y < floor);
  settle();
}
console.log("PASS: Toolbox artwork, drop, drag, release, bounce and sleep on both layouts.");
