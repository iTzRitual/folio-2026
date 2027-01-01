import assert from "node:assert/strict";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { lineFrame, makeGrindLines, type GrindLine } from "@/lib/skate/edges";
import { catchGrind, engageGrind } from "@/lib/skate/grind";
import { SkateInput } from "@/lib/skate/input";
import { createPark } from "@/lib/skate/park";
import { ride, spawnBoard } from "@/lib/skate/ride";

const park = createPark(false);
const lines = makeGrindLines(park);
const rail = lines.find(line => line.name === "Flat Rail")!;
const pad = lines.find(line => line.name === "Manual Pad")!;
const input = new SkateInput();
const radians = Math.PI / 180;

function land(line: GrindLine, direction: number, turn: number, travel: number, speed: number,
  gap: number, height: number, vy: number, inset = line.length / 2, stance = 0, pitch = 0) {
  const b = spawnBoard(park);
  const heading = (direction > 0 ? 0 : Math.PI) + turn * radians;
  const vx = direction * speed * Math.cos(travel * radians), vz = speed * Math.sin(travel * radians);
  const x = (direction > 0 ? line.start : line.end) + direction * inset;
  const elapsed = height < 0 && vy < 0 ? height / vy : 0;
  Object.assign(b, {
    mode: "air", x: x + vx * elapsed, z: line.cross + gap + vz * elapsed, y: line.heightAt(x) + height,
    vx, vy, vz, speed, heading, yaw: heading + stance, pitch,
  });
  const grind = catchGrind([line], b, input, false, false, stance);
  return grind && engageGrind(grind, b, park, false, stance).name;
}

const results = {
  behindRearWheel: { correct: 0, total: 0, missed: 0, boardslide: 0 },
  pastFrontWheel: { correct: 0, total: 0, missed: 0, boardslide: 0 },
  tips: { correct: 0, total: 0, missed: 0, boardslide: 0 },
  trucks: { correct: 0, total: 0, missed: 0, boardslide: 0 },
  center: { correct: 0, total: 0, missed: 0, boardslide: 0 },
  clear: { correct: 0, total: 0, missed: 0, boardslide: 0 },
};
let failure = "";
for (const line of [rail, pad]) for (const direction of [-1, 1]) {
  for (const turn of [-90, -70, -55, -45, 45, 55, 70, 90]) for (const travel of [-48, -30, 0, 30, 48]) {
    for (const speed of [.22, ride.cruise, ride.turbo]) for (const [height, vy] of [[.001, -.25], [-.001, -.36], [-.0045, -.72]]) {
      for (const [group, along, expected] of [
        ["behindRearWheel", -.0205, "Tailslide"],
        ["pastFrontWheel", BOARD_SHAPE.front + BOARD_SHAPE.radius + BOARD_SHAPE.unit, "Noseslide"],
        ["tips", -.028, "Tailslide"], ["tips", .028, "Noseslide"],
        ["trucks", BOARD_SHAPE.rear, "5-0 Grind"], ["trucks", BOARD_SHAPE.front, "Nosegrind"],
        ["center", 0, Math.abs(turn) >= 70 ? "Boardslide" : "50-50 Grind"],
        ["clear", -.052, undefined], ["clear", .052, undefined],
      ] as const) {
        if ((group === "behindRearWheel" || group === "pastFrontWheel") && Math.abs(turn) !== 90) continue;
        const gap = direction * along * Math.sin(turn * radians);
        const actual = land(line, direction, turn, travel, speed, gap, height, vy);
        const result = results[group];
        result.total++;
        if (actual === expected) result.correct++;
        else {
          if (!actual) result.missed++;
          if (actual === "Boardslide") result.boardslide++;
          failure ||= JSON.stringify({ line: line.name, direction, turn, travel, speed, height, vy, along, expected, actual });
        }
      }
    }
  }
}
console.table(results);
assert(!failure, failure);

for (const stance of [0, Math.PI]) {
  const truck = stance ? -BOARD_SHAPE.rear : BOARD_SHAPE.front;
  for (const pitch of [-.24, 0, .24]) for (const line of [rail, pad]) {
    for (const direction of [-1, 1]) for (const turn of [-90, -80, 80, 90]) {
      const touch = (along: number) => land(line, direction, turn, 30, ride.cruise,
        direction * along * Math.cos(pitch) * Math.sin(turn * radians), -.001, -.36, line.length / 2, stance, pitch);
      assert.equal(touch(0), "Boardslide");
      assert.equal(touch(truck), "Nosegrind");
      assert.equal(touch(truck + BOARD_SHAPE.radius + BOARD_SHAPE.unit), "Noseslide");
      assert.equal(touch(BOARD_SHAPE.tip.x), "Noseslide");
    }
  }
}

for (const direction of [-1, 1]) {
  const edge = (turn: number, gap: number, inset: number) =>
    land(rail, direction, turn, 0, ride.cruise, direction * gap, 0, -.3, inset);
  assert.equal(edge(0, 0, -.028), "Nosegrind");
  assert.equal(edge(45, .020, -.018), "Noseslide");
  assert.equal(edge(135, -.020, -.018), "Tailslide");
  assert.equal(edge(90, -.028, -.018), undefined);
  assert.equal(edge(0, 0, -.037), undefined);

  const curve = lines.find(line => line.name === "Corner Ledge")!;
  const z = curve.positionAt(curve.length / 2);
  const { cross, dx, dz } = lineFrame(curve, z);
  const heading = Math.atan2(-dz, dx) + direction * Math.PI / 2;
  const b = spawnBoard(park);
  Object.assign(b, {
    x: cross + direction * .028 / dz, y: curve.heightAt(z), z, heading, yaw: heading + Math.PI,
    vx: direction * ride.cruise * dx, vz: direction * ride.cruise * dz, vy: -.3, mode: "air",
  });
  const grind = catchGrind([curve], b, input, false, false, Math.PI);
  assert(grind);
  assert.equal(engageGrind(grind, b, park, false, Math.PI).name, "Tailslide");
}

for (const action of ["manual", "lip"] as const) {
  input.set(action, true);
  assert.equal(land(rail, 1, 90, 60, .22, -.028, 0, -.3), "Tailslide");
  assert.equal(land(rail, 1, 90, 62, ride.cruise, -.028, 0, -.3), undefined);
  assert.equal(land(rail, 1, 90, 55, ride.cruise, -.028, .004, -.3), undefined);
  assert.equal(land(rail, 1, 90, 55, ride.cruise, -.028, 0, .3), undefined);
  assert.equal(land(rail, 1, 90, 55, ride.cruise, -.028, -.01, -.3), undefined);
  input.set(action, false);
  assert.equal(land(rail, 1, 90, 55, ride.cruise, -.028, 0, -.3), undefined);
}
console.log("PASS: truck, center and tip contact, finite rail ends, descent and release gates.");
