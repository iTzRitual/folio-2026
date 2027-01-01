import assert from "node:assert/strict";
import { FRONT_BOWL } from "@/config/skatePipe";
import { lineFrame, makeGrindLines, type GrindLine } from "@/lib/skate/edges";
import { SkateGame } from "@/lib/skate/game";
import { H } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { ride } from "@/lib/skate/ride";
import { supportPose } from "@/lib/skate/support";

const park = createPark(false);
const lines = makeGrindLines(park).filter(line => line.airOnly);
const game = new SkateGame(park, () => {});
const { board, input } = game;

type Jump = { speed?: number; lead?: number; target?: number; charge?: number; angle?: number };

function run(line: GrindLine, sign: -1 | 1, { speed = ride.cruise, lead = .33, target = .16, charge = 0, angle = 0 }: Jump) {
  const aim = line.positionAt(line.length * (sign > 0 ? target : 1 - target));
  const { cross, dx, dz } = lineFrame(line, aim);
  const heading = Math.atan2(-sign * dz, sign * dx) + angle;
  const vx = speed * Math.cos(heading), vz = -speed * Math.sin(heading);
  const x = (line.axis === "x" ? aim : cross) - lead * vx;
  const z = (line.axis === "z" ? aim : cross) - lead * vz;
  const ceiling = line.ramp!.base[0] || line.ramp!.mega ? Infinity : park.gallery!.bottom;
  const y = park.groundHeight(x, z, ceiling);
  const label = `${line.name} ${sign}`;
  assert(park.supported(x, z, y), label);
  game.reset();
  Object.assign(board, { x, y, z, ground: y, heading, yaw: heading, speed, vx, vz, charge });
  supportPose(park, board, heading, 0, 0, undefined, board.support);
  input.set("up", true);
  input.flick("ollie");
  let length = 0;
  for (let i = 0; i < 95; i++) {
    const { x, y, z, mode } = board;
    game.update(ride.tick);
    if (board.mode !== "grind") {
      if (board.mode !== "air") break;
      continue;
    }
    const p = game.grindPoint!;
    const s = p[line.axis];
    if (s < line.start || s > line.end || Math.abs(p.y - line.heightAt(s)) > 1e-8 ||
      Math.abs(p[line.axis === "x" ? "z" : "x"] - lineFrame(line, s).cross) > 1e-8) break;
    if (mode === "grind") length += Math.hypot(board.x - x, board.y - y, board.z - z);
    if (length > H(.25)) return;
  }
  assert.fail(`${label} travelled ${length / H(1)} m`);
}

const deck = { speed: .22, target: .45 };
const high = { lead: .27 };
const arch = { charge: 1, lead: .27, target: .38 };
const jumps: Record<string, [Jump, Jump]> = {
  "Pocket Entry": [{}, { lead: .29, speed: .32 }],
  "Pocket Cut": [{}, { lead: .39 }],
  "Pocket Deck": [{ charge: 1 }, {}],
  "Corner Return": [{ charge: 1 }, { speed: .22 }],
  "Vert Deck": [deck, deck],
  "Vert Return": [{ lead: .37, angle: -.56 }, { angle: -.48 }],
  "Vert Cut": [{}, { lead: .44, speed: .22 }],
  "Vert Shoulder": [{}, { lead: .39 }],
  "Channel Ledge": [deck, deck],
  "Mega Lip": [{ target: .275 }, {}],
  "Mega Shoulder": [{ target: .275, lead: .27 }, { speed: .16, target: .45, lead: .45, charge: 1 }],
  "Kicker Edge": [{ lead: .5, charge: 1 }, { speed: .16, target: .65 }],
  "Extension Ledge": [{ speed: .29, charge: 1, lead: .34 }, {}],
  "Plaza Ledge": [{ charge: 1, lead: .39 }, {}],
  "A-Frame Ridge": [{ speed: .33 }, {}],
  "High Return": [high, high],
  "Tunnel Bank": [{ ...deck, lead: .5, charge: 1 }, {}],
  "Tunnel Rim": [arch, arch],
};

let passes = 0;
for (const line of lines) {
  const [reverse, forward] = jumps[line.name] ?? [{}, {}];
  const pad = line.name === "Pad Return" && line.inside === -1;
  const landing = line.name === "Stair Nosing" && line.cross === park.gaps[0].right;
  run(line, -1, pad ? { charge: 1, lead: .45 } : reverse);
  run(line, 1, landing ? { lead: .27 } : forward);
  const s = line.positionAt(line.length / 2);
  const { cross, dx, dz } = lineFrame(line, s);
  const inset = cross + line.inside! * H(.05);
  const x = line.axis === "x" ? s : inset, z = line.axis === "x" ? inset : s;
  const y = park.groundHeight(x, z, line.heightAt(s) + H(.35));
  for (const sign of [-1, 1]) {
    game.reset();
    const heading = Math.atan2(-sign * dz, sign * dx);
    const speed = .22;
    Object.assign(board, { x, y, z, ground: y, heading, yaw: heading, speed, vx: dx * speed * sign, vz: dz * speed * sign });
    supportPose(park, board, heading, 0, 0, undefined, board.support);
    input.set("up", true);
    for (let i = 0; i < 7; i++) {
      game.update(ride.tick);
      assert.equal(board.mode, "ride", `${line.name} rolling ${sign}`);
    }
    assert(Math.hypot(board.x - x, board.z - z) > H(.12), line.name);
    passes++;
  }
}
console.log({ layout: FRONT_BOWL ? "front" : "side", ollies: lines.length * 2, rolling: passes });
