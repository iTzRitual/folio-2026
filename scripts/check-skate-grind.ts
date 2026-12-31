import { testPark } from "./skate-test-park";
import { pushCadence } from "./skate-test-drive";
import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { SKATE_SOLIDS } from "@/config/skateSolids";
import { TrickBook } from "@/lib/skate/book";
import { FlickPointer } from "@/lib/skate/gesture";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { SkateScore } from "@/lib/skate/score";
import { barClearance } from "./skate-mesh";
import { makeGrindLines } from "@/lib/skate/edges";
import { catchGrind } from "@/lib/skate/grind";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { angleTo } from "@/lib/skate/ride";

const { ride } = SKATE;
const { tick, cruise } = ride;

function session(portrait = false) {
  const events: SkateEvent[] = [];
  const game = new SkateGame(testPark(portrait), event => events.push(event));
  const { board, input, park } = game;
  const tricks = () => events.flatMap(event => event.type === "trick" ? [event.name] : []);
  const count = (type: SkateEvent["type"]) => events.filter(event => event.type === type).length;
  const step = () => game.update(tick);
  const until = (condition: () => boolean, target: string) => {
    for (let i = 0; i < 4 / tick; i++) {
      if (condition()) return;
      step();
    }
    assert.fail(`${target} not reached at ${JSON.stringify(board)}, ${tricks()}`);
  };
  function start(x: number, z: number, heading: number, y = park.groundHeight(x, z)) {
    Object.assign(board, {
      x, y, z, ground: y, heading, yaw: heading, speed: cruise,
      vx: cruise * Math.cos(heading), vz: -cruise * Math.sin(heading),
    });
  }
  input.set("up", true);
  return { game, park, board, input, start, step, until, tricks, count };
}

function lowRail(move: SkateFlick, portrait = false) {
  const run = session(portrait);
  const { input, park, board, until } = run;
  const rail = park.rails[0];
  until(() => board.x >= rail.x1 - BOARD_LENGTH, "takeoff");
  input.flick(move);
  until(() => board.mode === "grind", "landing on low rail");
  assert.equal(board.y, rail.y);
  assert(board.x > rail.x1 && board.x < rail.x2 && board.vx > 0);
  return run;
}

for (const portrait of [false, true]) {
  const { input, board, park, count, until } = session(portrait);
  const rail = park.rails[0];
  board.z = rail.z1;
  input.set("lip", true);
  until(() => {
    assert.equal(board.mode, "ride", "The elevated rail cannot pull the trucks off the desk");
    return board.x > rail.x2;
  }, "straight underpass");
  assert.equal(count("grind") + count("pop"), 0);

  for (const move of ["ollie", "shove"] as const) {
    const run = lowRail(move, portrait);
    const b = run.board;
    const slide = move === "shove";
    assert.deepEqual(run.tricks(), slide ? ["Pop Shove-it", "Boardslide"] : ["Ollie", "50-50 Grind"]);
    run.until(() => b.x >= (rail.x1 + rail.x2) / 2, "middle of the rail");
    assert.equal(b.mode, "grind");
    assert(Math.abs(b.z - rail.z1) < .001);
    assert(Math.abs(Math.cos(b.yaw) ** 2 - Number(!slide)) < .02);
    assert(run.count("hold") > 0);
    run.until(() => b.mode !== "grind", "natural exit");
    assert.equal(b.mode, "air");
    assert.equal(b.x, rail.x2);
    assert.equal(b.vy, 0, "Leaving the rail does not add upward velocity");
    assert(b.speed < cruise && b.speed > .75 * cruise);
    run.until(() => b.mode === "ride", "rolling after a drop");
    assert.equal(run.count("grind"), 1);
    assert.equal(run.count("pop"), 1);
    assert.equal(run.count("land"), 1);
    assert.equal(run.count("bail"), 0);
  }
}

for (const lip of [false, true]) {
  const { board, input, park, until, count } = session();
  const bar = park.rails[0];
  board.z = bar.z1 + .023;
  until(() => board.x > bar.x1 - BOARD_LENGTH, "off-centre takeoff");
  input.flick("kickflip");
  until(() => board.vy < 0, "descending near the rail");
  assert.equal(count("grind"), 0);
  input.set("lip", lip);
  until(() => board.mode !== "air", "catch window");
  assert.equal(board.mode, "ride", "A near miss must not snap even with the lip control held");
  assert.equal(count("grind"), 0);
}

for (const turn of ["left", "right"] as const) {
  const { input, board, until, step, count, park } = lowRail("ollie");
  input.set(turn, true);
  step();
  assert.equal(board.mode, "grind", "One steering sample is not a dismount");
  until(() => board.mode !== "grind", "steering off the rail");
  const sign = turn === "left" ? -1 : 1;
  assert(board.x < park.rails[0].x2 && board.vz * sign > .1);
  assert(Math.abs(board.yaw) < .1, "The deck eases towards the exit direction");
  assert.equal(board.vy, 0);
  assert.equal(count("pop"), 1);

  const run = session();
  const b = run.board;
  b.z = run.park.rails[0].z1 - sign * .015;
  const push = pushCadence(run.input);
  run.until(() => {
    push();
    return b.x > run.park.rails[0].x1 - 3 * BOARD_LENGTH;
  }, "rotating approach");
  run.input.set("up", true);
  run.input.set(turn, true);
  run.input.flick("kickflip");
  for (let i = 0; i < Math.round(.125 / tick); i++) run.step();
  run.input.set(turn, false);
  let previous = b.yaw;
  run.until(() => {
    assert(Math.abs(angleTo(previous, b.yaw)) < .1, "The board keeps its orientation when the trucks catch");
    previous = b.yaw;
    return b.mode === "grind";
  }, "rotated landing");
  assert.deepEqual(run.tricks(), ["Kickflip", "Boardslide"]);
}

{
  const { board, count, input, until, park } = lowRail("ollie");
  input.set("brake", true);
  until(() => board.mode !== "grind", "stall on rail");
  assert(board.speed < .09 && board.x < park.rails[0].x2);
  until(() => board.speed === 0, "complete stop");
  assert.equal(count("grind"), 1);
  assert.equal(count("pop"), 1);
}

{
  const { board, count, input, until, tricks, step } = lowRail("kickflip");
  input.set("right", true);
  input.flick("heelflip");
  step();
  assert(board.mode === "air" && board.vy > ride.ollie && board.vz > .1);
  assert(Math.abs(board.yaw) < .15);
  input.set("right", false);
  until(() => board.mode === "ride", "heelflip off the rail");
  assert.deepEqual(tricks(), ["Kickflip", "50-50 Grind", "Heelflip"]);
  assert.equal(count("pop"), 2);
}

for (const lip of [false, true]) {
  const { board, count, input, park, start, until, tricks } = session();
  const bar = park.rails[0];
  start((bar.x1 + bar.x2) / 2, bar.z1 - .09, -Math.PI / 2);
  input.set("lip", lip);
  input.flick("kickflip");
  until(() => board.z > bar.z1 && board.mode === "ride", "perpendicular rail hop");
  assert.deepEqual(tricks(), ["Kickflip", "Rail Hop"]);
  assert.equal(count("grind"), 0);
}

for (const portrait of [false, true]) {
  const { park, start, board, until, count, tricks } = session(portrait);
  const bank = makeGrindLines(park).find(line => line.name === "Bank Edge" && line.inside === -1 && line.start < 0)!;
  start(bank.start - BOARD_LENGTH, bank.cross, 0);
  until(() => board.mode === "grind", "bank rim from the run-up");
  const entry = board.speed;
  let previous = board.x, min = entry, uphill = false, downhill = false;
  until(() => {
    if (board.mode !== "grind") return true;
    assert.equal(board.y, bank.heightAt(board.x));
    assert(Math.abs(board.speed - Math.hypot(board.vx, board.vy, board.vz)) < 1e-8);
    assert(board.x >= previous && board.x - previous <= tick * ride.turbo);
    previous = board.x;
    min = Math.min(min, board.speed);
    uphill ||= board.pitch > .35;
    downhill ||= board.pitch < -.35;
    return false;
  }, "bank exit");
  assert(uphill && downhill && min < entry && board.speed > entry);
  assert.equal(board.mode, "ride");
  assert.equal(board.x, bank.end);
  assert.deepEqual(tricks(), ["50-50 Grind"]);
  assert.equal(count("pop"), 0);
  assert.equal(count("land"), 1);
}

{
  const { park, start, board, input } = session();
  const rim = makeGrindLines(park).find(line => line.name === "Kicker Coping")!;
  const along = (rim.start + rim.end) / 2;
  start(rim.cross, along, -Math.PI / 2, rim.heightAt(along));
  for (const mode of ["air", "ride"] as const) {
    board.mode = mode;
    board.vy = mode === "air" ? -cruise : 0;
    for (const [pitch, roll] of [[-.63, -1.37], [.9, 0], [0, Math.PI]]) {
      Object.assign(board, { pitch, roll });
      assert.equal(catchGrind([rim], board, input, false), undefined);
    }
    board.roll = board.pitch = 0;
    assert.equal(catchGrind([rim], board, input, false)?.line, rim);
  }
}

{
  const { park, start, board, count, until } = session();
  const coping = makeGrindLines(park).find(line => line.name === "Kicker Coping")!;
  start(coping.cross, coping.start + BOARD_LENGTH / 2, -Math.PI / 2);
  until(() => board.z > coping.end - BOARD_LENGTH, "transverse coping");
  assert.equal(board.mode, "grind");
  assert.equal(board.y, coping.heightAt(board.z));
  assert(Math.abs(board.vx) < .001 && board.vz > 0);
  assert.equal(count("pop"), 0);
}

{
  const { park, start, board, count, until } = session();
  const wall = makeGrindLines(park).find(line => line.name === "Wall Edge")!;
  start(wall.cross, wall.end + BOARD_LENGTH / 2, Math.PI / 2);
  until(() => board.mode === "grind", "curved wall edge");
  until(() => board.z <= wall.start + .01, "steep part of the wall edge");
  assert.equal(board.mode, "grind");
  assert(board.vz < 0 && board.pitch > .6 && board.vy > 0 && board.speed < cruise);
  assert.equal(count("pop"), 0);
}

{
  const { park, start, board, input, step, until } = session();
  const wall = makeGrindLines(park).find(line => line.name === "Wall Edge")!;
  start(wall.cross, wall.start + .003, -Math.PI / 2);
  until(() => board.mode === "grind", "downhill on a wall edge");
  input.set("brake", true);
  const speed = board.speed;
  step();
  assert(board.braking && board.vy < 0 && board.speed < speed, "Braking still slows a steep descent");
}

{
  const { park, start, board, count, until } = session();
  const bridge = makeGrindLines(park).find(line => line.name === "Bridge Edge" && line.start > 0)!;
  const x = (bridge.start + bridge.end) / 2;
  start(x, bridge.cross, 0, 0);
  until(() => board.x > x + 2 * BOARD_LENGTH, "passing under the bridge rim");
  assert.equal(count("grind"), 0);
  assert.equal(board.y, 0);
}

for (const pad of [false, true]) {
  for (const reverse of [false, true]) {
    for (const move of ["ollie", "shove", "kickflip"] as const) {
      for (const weight of [-1, 1]) {
        const { input, park, board, start, step, count, until, tricks } = session(pad);
        const rail = park.rails[0];
        const slide = move !== "ollie";
        const trick = slide ? weight > 0 ? "Noseslide" : "Tailslide" : weight > 0 ? "Nosegrind" : "5-0 Grind";
        const offset = move === "shove" ? .028 : .003;
        start(reverse ? rail.x2 + BOARD_LENGTH : rail.x1 - BOARD_LENGTH, rail.z1 + offset, reverse ? Math.PI : 0);
        input.flick(move);
        input.set("left", move === "kickflip");
        for (let i = 0; i < 15; i++) step();
        input.set("left", false);
        assert.equal(board.mode, "air");
        const pointer = new FlickPointer(input);
        const controller = new SkatePad(input, () => {}, () => {}, () => {});
        const sample = new PadSample();
        if (pad) {
          sample.ry = -weight;
          controller.apply(sample, false);
        } else {
          pointer.sample(1, 140, 180, undefined, 0);
          pointer.sample(1, 140, 180 - 64 * weight, undefined, 40);
        }
        until(() => board.mode === "grind", trick + " entry");
        assert.equal(tricks().at(-1), trick);
        assert.equal(input.trace.label, trick);
        assert.equal(input.trace.phase, "released");
        assert(!input.charging);
        if (pad) {
          sample.ry = 0;
          sample.at = 180;
          controller.apply(sample, false);
        } else pointer.sample(0, 140, 180 - 64 * weight, undefined, 180);
        assert(!input.trick, "Releasing the held end must not pop the board");
        for (let i = 0; i < 28; i++) {
          step();
          assert.equal(board.mode, "grind");
          const gap = barClearance(board.support, "z", rail.z1, rail.y, SKATE_SOLIDS.rail.radius);
          assert(gap > -.0004, trick + " intersects the bar by " + -gap);
          if (i === 27) assert(gap < .0004, trick + " floats above the bar by " + gap);
        }
        assert(Math.abs(Math.cos(board.yaw) ** 2 - Number(!slide)) < .02);
        if (slide) assert(Math.abs(board.z - rail.z1) > BOARD_LENGTH * .375);
        else assert(Math.abs(board.z - rail.z1) < .001);
        assert.equal(Math.sign(board.pitch), weight * (move === "shove" ? 1 : -1));
        until(() => board.mode === "ride", trick + " exit");
        assert.equal(count("grind"), 1);
        assert.equal(count("land"), 1);
        assert.equal(count("pop"), 1);
        assert.equal(count("bail"), 0);
        assert.equal(Math.sign(board.vx), reverse ? -1 : 1);
        assert(!input.railWeight);
      }
    }
  }
}

{
  const book = new TrickBook();
  const score = new SkateScore({ score: 0, line: "" }, (_, tricks) => book.bank(tricks));
  const game = new SkateGame(testPark(false), event => score.accept(event));
  const { board, input, park } = game;
  input.set("up", true);
  for (let i = 0; i < 250 && board.x < park.rails[0].x1 - BOARD_LENGTH; i++) game.update(tick);
  input.flick("ollie");
  game.update(tick);
  const drag = new FlickPointer(input);
  drag.sample(1, 120, 120);
  drag.sample(1, 120, 40);
  for (let i = 0; i < 90 && board.mode !== "grind"; i++) game.update(tick);
  drag.sample(0, 120, 40);
  assert.deepEqual(score.tricks, ["Ollie", "Nosegrind"]);
  for (let i = 0; i < 40 && board.x < park.rails[0].x2 - BOARD_LENGTH; i++) game.update(tick);
  input.flick("heelflip");
  for (let i = 0; i < 190; i++) {
    game.update(tick);
    score.update(tick);
  }
  assert.equal(score.multiplier, 3);
  assert.equal(score.best.line, "Ollie + Nosegrind + Heelflip");
  assert(book.landed.has("Nosegrind"));
}

console.log("PASS: automatic and weighted grinds, tip slides, bar clearance, trick release, scoring and curved edges.");
