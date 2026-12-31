import assert from "node:assert/strict";
import { makeGrindLines, type GrindLine } from "@/lib/skate/edges";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import type { SkateFlick } from "@/lib/skate/input";
import { createPark } from "@/lib/skate/park";
import { ride } from "@/lib/skate/ride";

const park = createPark(false);
const lines = makeGrindLines(park);
const { cruise, tick } = ride;
const flat = lines.find(line => line.name === "Flat Rail")!;
const high = lines.find(line => line.name === "Pad Rail")!;
const down = lines.find(line => line.name === "Down Rail")!;
const pad = lines.find(line => line.name === "Manual Pad")!;
const lip = lines.find(line => line.name === "Bank Lip")!;

type Approach = {
  gap?: number;
  angle?: number;
  run?: number;
  inset?: number;
  move?: SkateFlick | "roll";
};

function approach(line: GrindLine, sign: number, options: Approach) {
  const { gap = 0, angle = 0, run = .122, inset = .04, move = "ollie" } = options;
  const yaw = (sign < 0 ? Math.PI : 0) - sign * angle * Math.PI / 180;
  const x = (sign > 0 ? line.start : line.end) + sign * inset - run * Math.cos(yaw);
  const z = line.cross + gap + run * Math.sin(yaw);
  const events: SkateEvent[] = [];
  const game = new SkateGame({ ...park, spawn: { x, z, yaw } }, event => events.push(event));
  const { board, input } = game;
  Object.assign(board, { speed: cruise, vx: cruise * Math.cos(yaw), vz: -cruise * Math.sin(yaw) });
  input.set("up", true);
  if (move !== "roll") input.flick(move);
  const label = JSON.stringify([line.name, sign, options]);
  for (let i = 0; i < 80; i++) {
    const { vy, y } = board;
    game.update(tick);
    if (board.mode === "grind") {
      assert(vy <= 0 && y <= line.heightAt(board.x) + .008, label);
      break;
    }
  }
  return { game, board, input, events, label };
}

function stick(line: GrindLine, sign: number, options: Approach, trick?: string) {
  const run = approach(line, sign, options);
  const { board, events, game, label } = run;
  assert.equal(board.mode, "grind", label);
  assert.equal(events.filter(event => event.type === "grind").length, 1, label);
  if (trick) assert.equal(events.filter(event => event.type === "trick").at(-1)?.name, trick, label);
  const start = board.x;
  for (let i = 0; i < 12; i++) {
    game.update(tick);
    assert.equal(board.mode, "grind", label);
    assert.equal(game.grindPoint?.z, line.cross, label);
  }
  assert((board.x - start) * sign > .02, label);
  return run;
}

for (const sign of [-1, 1]) {
  const { board, input, game, events } = stick(flat, sign, { gap: .019 }, "50-50 Grind");
  input.set("right", true);
  game.update(tick);
  input.set("right", false);
  for (let i = 0; i < 45; i++) game.update(tick);
  assert.equal(board.mode, "ride");
  assert(board.vz * sign > 0);
  assert.equal(events.filter(event => event.type === "grind").length, 1);

  stick(flat, sign, { gap: -.012, angle: 36 }, "Nosegrind");
  stick(flat, sign, { gap: .012, angle: 36 }, "5-0 Grind");
  stick(down, sign, { gap: .007, angle: 34, run: sign > 0 ? .119 : .098 });
  stick(high, sign, { move: "kickflip", angle: 32, run: .129 }, "50-50 Grind");
  stick(high, sign, { move: "tre" }, "Boardslide");
  stick(pad, sign, { gap: .012 }, "50-50 Grind");
  stick(pad, sign, { inset: -.01, run: .125 }, "Nosegrind");
  stick(pad, sign, { gap: .016, move: "shove", run: .167 }, "Boardslide");
  stick(pad, sign, { gap: -.02, angle: -20, move: "shove", run: .167 }, "Boardslide");
  stick(pad, sign, { gap: sign * .026, move: "shove", run: .167 }, "Noseslide");
  stick(pad, sign, { gap: -sign * .026, move: "shove", run: .167 }, "Tailslide");

  for (const options of [
    { move: "roll", gap: .013 }, { gap: .023 }, { gap: .03, angle: 40 },
    { gap: .012, angle: -55, inset: .075 }, { angle: 90, inset: .075 },
  ] as const) {
    const pass = approach(flat, sign, options);
    assert(!pass.events.some(event => event.type === "grind"), pass.label);
  }
  const short = approach(high, sign, {});
  assert(!short.events.some(event => event.type === "grind"), short.label);
  const bank = approach(lip, sign, { angle: -35, inset: lip.length / 2, run: .149 });
  assert(!bank.events.some(event => event.type === "grind"), bank.label);
}

for (const hubba of lines.filter(line => line.name === "Stair Hubba")) {
  stick(hubba, -1, { gap: hubba.inside! * .004 });
}

console.log("PASS: Street rail and ledge catches, automatic truck and tip selection, clean exits and missed approaches.");
