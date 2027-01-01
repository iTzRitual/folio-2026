import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { pile } from "@/lib/crtApps/stackPhysics";
import { tiles, unit } from "@/lib/crtApps/tiles";
import { stackPoint } from "@/lib/crtApps/toolbox";

for (const [x, y, phone] of [[672, 356, false], [520, 390, true]] as const) {
  const center = stackPoint(x, y, phone);
  assert.ok(Math.abs(center.x * unit - 368) < .001);
  assert.ok(Math.abs(center.y * unit - 288) < .001);
  const delta = stackPoint(x + 24, y + 24, phone);
  assert.ok(Math.abs((delta.x - center.x) - (delta.y - center.y)) < .001);
}

const biggest = Math.max(...tiles.map(tile => tile.size));
assert.deepEqual(tiles.filter(tile => tile.size === biggest).map(tile => tile.label).sort(), ["Claude", "Codex", "Gemini"]);
for (const tile of tiles) assert.ok(existsSync("public" + tile.src), tile.src);

for (const compact of [false, true]) {
  let simulation = pile(compact);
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

  for (const percentile of [.5, 1]) {
    simulation = pile(compact);
    settle();
    const { bodies } = simulation;
    const byHeight = [...bodies].sort((a, b) => a.getPosition().y - b.getPosition().y);
    const target = byHeight[Math.round(percentile * (byHeight.length - 1))];
    const start = target.getPosition().y;
    const positions = bodies.map(body => body.getPosition().clone());
    simulation.bounce(bodies.indexOf(target));
    let rise = 0;
    for (let frame = 0; frame < 70; frame++) {
      simulation.advance();
      rise = Math.max(rise, start - target.getPosition().y);
    }
    assert.ok(rise > .45, "A buried tile should lift out of its resting position");
    assert.ok(bodies.some((body, i) => body !== target && Math.abs(positions[i].y - body.getPosition().y) > .1));
    settle();
    const bottom = bodies.reduce((a, b) => a.getPosition().y > b.getPosition().y ? a : b);
    simulation.grab(bodies.indexOf(bottom), bottom.getPosition().x, bottom.getPosition().y);
    simulation.move(4, 1.3);
    for (let frame = 0; frame < 95; frame++) simulation.advance();
    assert.ok(Math.hypot(bottom.getPosition().x - 4, bottom.getPosition().y - 1.3) < .3);
    simulation.release();
    settle();
  }
}
console.log("PASS: Toolbox artwork, drop, drag, release, bounce and sleep on both layouts.");
