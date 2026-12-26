import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SKATE_PARK } from "@/config/skatePark";
import { SkateGame } from "@/lib/skate/game";
import { FlickPointer } from "@/lib/skate/gesture";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { rampSlope } from "@/lib/skate/park";
import { SkateSession } from "@/lib/skate/session";
import { barClearance, rampClearance } from "./skate-mesh";

const { tick, gravity, cruise, dropIn } = SKATE.ride;

for (const portrait of [false, true]) {
  for (const [index, [start, z]] of [[-.364, .293], [.949, .299], [1.041, -.063], [-.574, -.5]].entries()) {
    const events: string[] = [];
    const game = new SkateGame(portrait, event => events.push(event.type === "trick" ? event.name : event.type));
    const { park, board: b, input } = game;
    const mode = () => b.mode;
    const quarter = park.ramps.filter(r => r.kind === "quarter")[index];
    const inside = start < 0 ? 1 : -1;
    const [lip, top] = inside > 0 ? quarter.profile[0] : quarter.profile.at(-1)!;
    const foot = inside > 0 ? quarter.right : quarter.left;
    const heading = inside > 0 ? Math.PI : 0;
    const y = park.groundHeight(start, z, .002);
    Object.assign(b, { x: start, z, y, ground: y, heading, yaw: heading, speed: cruise, vx: -inside * cruise });
    const mouse = new FlickPointer(input);
    const pad = new SkatePad(input, () => {}, () => {}, () => {});
    const sample = new PadSample();
    function control(drive: boolean, grip: boolean) {
      if (portrait) {
        sample.at += tick * 1000;
        sample.mask = grip ? 1 << 7 : 0;
        sample.leftY = drive ? -1 : 0;
        pad.apply(sample, false);
      } else {
        input.set("up", drive);
        mouse.sample(grip ? 2 : 0, 130, drive ? 80 : 160);
      }
    }
    const gap = () => barClearance(b.support, quarter.axis, lip, top, SKATE_PARK.copingRadius);
    function advance() {
      const { x, y, pitch } = b.support;
      game.update(tick);
      if (portrait) return;
      assert(Math.abs(b.pitch - pitch) < .16);
      assert(Math.hypot(b.support.x - x, b.support.y - y) < .008);
      assert(gap() >= -.00004 && rampClearance(quarter, b.support) >= -.00004);
    }
    control(true, true);
    for (let i = 0; i < 240 && b.mode === "ride"; i++) game.update(tick);
    assert.equal(mode(), "stall");
    assert(!game.saveCheckpoint());
    control(false, true);
    for (let i = 0; i < 40; i++) advance();
    assert(Math.abs(Math.abs(b.pitch) - dropIn.angle) < 1e-6);
    assert(Math.abs(gap()) < .0001);
    const pose = { ...b.support };
    for (let i = 0; i < 180; i++) game.update(tick);
    assert.deepEqual(b.support, pose);
    assert.equal(b.speed, 0);
    assert.deepEqual(events, []);
    if (portrait) {
      pad.reset();
      control(false, false);
      advance();
      assert.equal(mode(), "stall");
      control(false, true);
    }
    control(false, false);
    advance();
    assert.equal(mode(), "dropIn");
    for (let i = 0; i < 40 && input.onLip(); i++) advance();
    assert.equal(mode(), "ride");
    assert(b.vy < 0 && b.vx * inside > 0);
    assert(Math.abs(b.vy - b.vx * rampSlope(quarter, b.x, z)) < 1e-8);
    assert(Math.abs(b.speed ** 2 - 2 * gravity * (top - b.y)) < 1e-8);
    for (let i = 0; i < 120 && (b.x - foot) * inside < .006; i++) advance();
    assert(b.vx * inside > cruise && (b.x - foot) * inside >= .006);
    assert.deepEqual(events, ["Drop In", "land"]);
  }
}

for (const fps of [10, 30, 60, 120]) {
  const run = new SkateSession(false, undefined);
  const { board, input } = run.game;
  const mouse = new FlickPointer(input);
  const step = () => run.game.update(1 / fps);
  input.set("up", true);
  mouse.sample(2, 30, 40);
  for (let i = 0; i < 4 * fps; i++) step();
  assert(input.onLip());
  mouse.cancel();
  input.clear();
  for (let i = 0; i < fps; i++) step();
  assert(input.onLip());
  assert.match(run.rideState, /tap RMB/i);
  mouse.sample(2, 30, 40);
  input.set("crouch", true);
  for (let i = 0; i < fps / 2; i++) step();
  assert.equal(board.crouch, 1);
  assert.match(run.rideState, /release/i);
  mouse.sample(0, 30, 40);
  for (let i = 0; i < fps / 2; i++) {
    if (board.x < 1.21 && !input.onLip()) input.set("crouch", false);
    step();
  }
  assert.equal(board.mode, "ride");
  assert(board.vx < -.75 && board.pumpTime > 0);
  assert.deepEqual(run.score.tricks, ["Drop In"]);
  assert.equal(run.score.multiplier, 1);
}

{
  const game = new SkateGame(false, event => assert.equal(event.type, "reset"));
  const { input, board } = game;
  input.set("up", true);
  input.set("grind", true);
  for (let i = 0; i < 450 && !input.onLip(); i++) game.update(tick);
  assert(input.onLip());
  input.set("reset", true);
  game.update(tick);
  assert(!input.onLip());
  assert.equal(game.board.mode, "ride");
  assert.equal(board.x, game.park.spawn.x);
  for (let i = 0; i < 450 && board.y < .09; i++) game.update(tick);
  input.set("grind", true);
  game.update(tick);
  input.set("grind", false);
  assert(input.wants("grind") && !input.held("grind"));
  for (let i = 0; i < 15 && board.mode === "ride"; i++) game.update(tick);
  assert.equal(board.mode, "air");
  assert(board.vy > cruise * .9);
}

console.log("PASS: drop-ins on all quarters, coping contact, gravity, release, cancellation, resets and unassisted airs.");
