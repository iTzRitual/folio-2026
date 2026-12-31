import { MathUtils } from "three";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import type { Bend, PlanPoint, Point, Profile, Ramp } from "./course";
import { H, stripBox } from "./klodzkoPlan";
import { parkFrame, pipeFrame, shellSection, shellSegments, shellSide, skylight } from "./pipePlan";

export function pipeBank(): Ramp {
  const { bank, shell } = SKATE_PIPE;
  const { z, left, right } = skylight;
  const shoulder = shellSegments(shell.opening, shellSide);
  const join = Math.round(shoulder * bank.junction);
  const crown = shellSegments(-shell.opening, shell.opening);
  const arch: Point[] = [];
  function arc(start: number, end: number, count: number, first: number, last: number) {
    for (let i = first; i <= last; i++) {
      const { height, across } = shellSection(MathUtils.lerp(start, end, i / count), 1);
      arch.push([across, height]);
    }
  }
  arc(-shellSide, -shell.opening, shoulder, join, shoulder);
  arc(-shell.opening, shell.opening, crown, 1, crown);
  arc(shell.opening, shellSide, shoulder, 1, shoulder - join);

  const [seam, high] = arch[0], [next, y] = arch[1];
  const base = H(ALAMOSA_DECK);
  const toe = -H(bank.reach), run = seam - toe, tangent = (y - high) / (next - seam);
  const slope = Array.from({ length: bank.steps }, (_, i): Point => {
    const t = i / bank.steps;
    const rise = (high - base) * (3 - 2 * t) + tangent * run * (t - 1);
    return [toe + run * t, base + t * t * rise];
  });
  const start = left + H(shell.rim), end = start + H(bank.width);
  const point = (x: number, u: number): PlanPoint => [parkFrame.x(x, z - u), parkFrame.z(x, z - u)];
  function section(profile: Profile, roof: boolean): Ramp {
    const bend: Bend = {
      frame: (x, v) => ({ u: z - pipeFrame.z(x, v), dx: -pipeFrame.dz(1, 0), dz: -pipeFrame.dz(0, 1) }),
      includes(x, v) {
        const u = z - pipeFrame.z(x, v), a = pipeFrame.x(x, v);
        if (u < toe || u > profile.at(-1)![0]) return false;
        return roof && u >= seam ? a >= left && a <= right : a >= start && a <= end;
      },
      rows: u => roof && u >= seam ? [point(right, u), point(left, u)] : [point(end, u), point(start, u)],
    };
    return {
      kind: "bank", axis: "z", drop: 0, finish: "deck", profile, base: profile.map(() => 0),
      ...stripBox(profile, bend), bend,
    };
  }
  return { ...section([...slope, ...arch], true), approach: section([...slope, arch[0]], false) };
}
