import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { gallery, galleryStrips, X, Z } from "@/lib/skate/klodzkoPlan";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { supportPose } from "@/lib/skate/support";

const { tick, cruise } = SKATE.ride;

function ride(portrait: boolean) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(portrait, event => events.push(event));
  const { board, input, park } = game;
  function place(x: number, z: number, heading: number, y = 0) {
    Object.assign(board, { x, y, z, ground: y, heading, yaw: heading, speed: cruise,
      vx: cruise * Math.cos(heading), vz: -cruise * Math.sin(heading) });
    supportPose(park, board, heading, 0, 0, undefined, board.support);
  }
  function step(ticks: number) {
    for (let i = 0; i < ticks; i++) game.update(tick);
  }
  function retry() {
    input.set("reset", true);
    step(1);
    input.set("reset", false);
  }
  return { game, park, input, board, step, place, retry, events };
}

for (const portrait of [true, false]) for (const stick of [true, false]) {
  const { game, park, input, board, step, place, retry, events } = ride(portrait);
  const drive = (on: boolean) => stick ? input.stick(0, on ? -1 : 0) : input.set("up", on);
  place(X(7), Z(11.65), -Math.PI / 2);
  drive(true);
  for (let i = 0; i < 250 && !events.some(e => e.type === "reset"); i++) step(1);
  assert.deepEqual(events.map(e => e.type), ["bail", "reset"]);
  assert.equal(game.checkpoint, null);
  const { x, y, z, heading } = board;
  assert.equal(x, X(7));
  assert.equal(y, 0);
  assert.equal(heading, -Math.PI / 2);
  assert(z > Z(12.5) && z < park.bounds.front - BOARD_LENGTH / 2);
  step(120);
  assert.equal(board.speed, 0);
  assert.equal(board.z, z);
  drive(false);
  step(2);
  drive(true);
  step(8);
  assert(board.speed > 0);
  input.flick("ollie");
  step(15);
  assert.equal(board.mode, "air");
  retry();
  assert.equal(board.mode, "ride");
  assert(Math.abs(board.z - z) < .01);
  assert.equal(board.speed, 0);
  assert.equal(game.checkpoint, null);
  drive(false);
  game.reset();
  assert.equal(board.x, park.spawn.x);
  assert.equal(board.z, park.spawn.z);
  retry();
  assert.equal(board.z, park.spawn.z);
}

for (const [x, z, angle] of [[3.8, 11.6, -.3], [8, 11.6, .65], [26.38, 11.1, -.65]]) {
  const { board, input, step, place, events, park } = ride(false);
  place(X(x), Z(z), -Math.PI / 2 + angle);
  input.set("up", true);
  for (let i = 0; i < 300 && !events.some(e => e.type === "reset"); i++) step(1);
  assert(events.some(e => e.type === "bail" && e.offDesk));
  assert.equal(board.mode, "ride");
  assert.notEqual(board.x, park.spawn.x);
  const position = { x: board.x, z: board.z };
  step(240);
  assert.equal(board.x, position.x);
  assert.equal(board.z, position.z);
}

for (const strip of galleryStrips) {
  const { game, park, board, step, place, input, retry } = ride(false);
  place(X(22), Z(-8), Math.PI, gallery.top);
  assert(game.saveCheckpoint());
  const marker = game.checkpoint!;
  place(strip.right, (strip.back + strip.front) / 2, Math.PI, gallery.top);
  input.set("up", true);
  step(220);
  input.clear();
  const target = park[strip.target], offset = KLODZKO.transfers[strip.target];
  assert.equal(board.x, target.x + offset.x);
  assert.equal(board.z, target.z + offset.z);
  retry();
  assert.equal(board.x, marker.x);
  assert.equal(board.y, marker.y);
  assert.equal(board.z, marker.z);
  game.clearCheckpoint();
  retry();
  assert.equal(board.x, target.x + offset.x);
  assert.equal(board.y, target.top);
  assert.equal(board.z, target.z + offset.z);
  step(60);
  assert.equal(board.mode, "ride");
  assert.equal(board.speed, 0);
}

{
  const { board, place, step, retry, input } = ride(false);
  place(X(18.9), Z(-8.91), Math.PI, gallery.top);
  input.set("up", true);
  step(38);
  assert(board.nitro);
  retry();
  assert(!board.nitro);
  assert(board.x > galleryStrips[0].right);
  assert.equal(board.y, gallery.top);
  assert.equal(board.speed, 0);
}

console.log("PASS: safe retries, throttle release, manual marker priority and upper landing checkpoints.");
