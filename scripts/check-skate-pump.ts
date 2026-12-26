import { testPark } from "./skate-test-park";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SkateGame } from "@/lib/skate/game";
import { rampSlope } from "@/lib/skate/park";
import { contact, curvatureAt } from "@/lib/skate/surface";
import { pushCadence } from "./skate-test-drive";

const { cruise, tick } = SKATE.ride;

function quarter(release: number) {
  const game = new SkateGame(testPark(false), event => assert.notEqual(event.type, "pop"));
  const { board, input } = game;
  Object.assign(board, { x: .886, z: -.05, speed: cruise, vx: cruise });
  input.set("up", true);
  let feedback = false;
  for (let i = 0; i < 180; i++) {
    input.set("crouch", board.x < release);
    game.update(tick);
    feedback ||= board.pumpTime > 0;
    if (board.mode === "air") return { speed: board.vy, feedback };
  }
  assert.fail("Missed the quarter lip");
}

const plain = quarter(0);
assert.deepEqual(quarter(Infinity), plain);
assert.deepEqual(quarter(1.02), plain);
const pumped = quarter(1.125);
assert(pumped.feedback && pumped.speed > plain.speed + .07);
assert(quarter(1.22).speed < pumped.speed);

function bowl(direction: number, pump: boolean) {
  const game = new SkateGame(testPark(false), event => assert.fail(event.type));
  const { board, input, park } = game;
  const center = .5445, x = center - direction * .0965, z = .3;
  const y = park.groundHeight(x, z, .1);
  const heading = direction === 1 ? 0 : Math.PI;
  Object.assign(board, { x, y, z, ground: y, heading, yaw: heading, speed: .18 });
  const bank = contact(park, board)!;
  assert(curvatureAt(bank, board) > 0);
  const slope = rampSlope(bank, x, z);
  board.vx = direction * board.speed / Math.hypot(1, slope);
  board.vy = board.vx * slope;
  for (let i = 0; i < 120; i++) {
    input.set("crouch", pump && direction * (board.x - center) < -.025);
    game.update(tick);
    assert.equal(board.mode, "ride");
    if (direction * (board.x - center) >= .085) return board.speed;
  }
  assert.fail("Failed to ride through the trough");
}

for (const direction of [-1, 1]) {
  const coast = bowl(direction, false);
  assert(bowl(direction, true) > coast + .2);
}

for (const portrait of [false, true]) {
  const tricks: string[] = [];
  const game = new SkateGame(testPark(portrait), event => {
    if (event.type === "trick") tricks.push(event.name);
    assert.notEqual(event.type, "pop");
  });
  const { board, input } = game;
  const push = pushCadence(input);
  Object.assign(board, { x: .939, z: .30, heading: Math.PI, yaw: Math.PI });
  for (let i = 0; i < 300 && board.x >= .26; i++) {
    push();
    input.set("crouch", board.x >= .81);
    game.update(tick);
  }
  assert(tricks.includes("Kicker Transfer"));
  assert.equal(board.pumpTime, 0);
}

console.log("PASS: timed pumps on both walls of a trough, coasting, quarter airs and reverse kicker transfers.");
