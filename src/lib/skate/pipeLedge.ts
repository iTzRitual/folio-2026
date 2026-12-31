import { MathUtils } from "three";
import { SKATE_BOWL } from "@/config/skateBowl";
import { KLODZKO } from "@/config/skateKlodzko";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import { profileHeight, type Point, type Rail, type Ramp } from "./course";
import { clip, H, stripBox, X, Z } from "./klodzkoPlan";
import { parkFrame, pipeFrame, shellSection, shellSegments, shellSide, skylight } from "./pipePlan";
import { groundAt } from "./terrain";

export function addPipeLedge(ramps: Ramp[], rails: Rail[]) {
  const { ledge, shell } = SKATE_PIPE;
  const { x, z, left, right } = skylight;
  const base = H(ALAMOSA_DECK), height = base + H(ledge.rise);
  const count = shellSegments(shell.opening, shellSide);
  const curve = Array.from({ length: count + 1 }, (_, i): Point => {
    const angle = MathUtils.lerp(shellSide, shell.opening, i / count);
    const { height, across } = shellSection(angle, 1);
    return [height, across];
  });
  const reach = profileHeight(curve, height);
  const lip = parkFrame.z(left, z + reach) - H(ledge.depth);
  const end = parkFrame.x(right, z + reach) + H(shell.bevel);
  const start = parkFrame.x(left, z + reach) - H(shell.bevel);
  const bankRight = start - H(shell.rim), bankLeft = bankRight - H(ledge.width);

  function slope(from: number, run: number) {
    const steps = KLODZKO.blendSegments;
    return Array.from({ length: steps + 1 }, (_, i): Point => {
      const t = i / steps;
      return [from + H(run) * t, MathUtils.lerp(base, height, MathUtils.smoothstep(t, 0, 1))];
    });
  }

  const toe = X(KLODZKO.plaza.left);
  const top = slope(toe, ledge.exit);
  top.push([start, height]);
  const wall = top.map(([u, y]): Point => [u, z + (profileHeight(curve, y) - pipeFrame.dz(u - x, 0)) / pipeFrame.dz(0, 1)]);
  const apron = Z(SKATE_BOWL.apron.knee[1]);
  const bend = clip(u => MathUtils.lerp(apron, lip, Math.min(1, (u - toe) / (top[2][0] - toe))),
    u => profileHeight(wall, u), "x");
  ramps.push({
    kind: "bank", axis: "x", drop: 0, finish: "deck", profile: top, base: top.map(() => 0),
    ...stripBox(top, bend), bend,
  });

  const bank = slope(lip - H(ledge.landing + ledge.run), ledge.run);
  bank.push([lip, height]);
  ramps.push({
    kind: "bank", axis: "z", drop: 0, finish: "bank", profile: bank, base: bank.map(() => 0),
    left: bankLeft, right: bankRight, back: bank[0][0], front: lip,
  });

  const { width, inset, rise, posts } = ledge.rail;
  const edge = lip + H(inset), y = height + H(rise);
  rails.push({
    name: "Tunnel Rail", x1: end, x2: bankLeft, z1: edge, z2: edge, y, base: groundAt(ramps, end, edge),
    profile: [[end, y], [bankLeft, y]], width: H(width), bars: 1, posts,
  });
}
