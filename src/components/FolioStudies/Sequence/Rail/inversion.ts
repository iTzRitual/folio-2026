import { MathUtils } from "three";
import { RAIL } from "@/config/studyRail";

const I = RAIL.invert;

export function createInversion() {
  let wait = 0;
  let amount = 0;

  function reset() {
    wait = amount = 0;
    return 0;
  }

  function update(speed: number, elapsed: number, reduced: boolean) {
    if (reduced) return reset();
    const dt = MathUtils.clamp(elapsed, 0, RAIL.motion.maxDt);
    const energy = MathUtils.smoothstep(Math.abs(speed), I.engage, I.peak);
    const build = energy >= amount;
    if (build) wait = I.delay;
    else wait = Math.max(0, wait - dt);
    if (build || !wait) amount = MathUtils.damp(amount, energy, build ? I.attack : I.release, dt);
    if (amount < RAIL.motion.stop) amount = 0;
    return MathUtils.smoothstep(amount, 0, .925);
  }

  return { update, reset };
}
