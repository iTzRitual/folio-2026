import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

const W = CONFIG.workstation;

export function createActionMotion() {
  let elapsed = 0;
  const frame = { presence: 0, offset: 0 };
  return (progress: number, exit: number, dt: number, reduced: boolean) => {
    const position = MathUtils.smoothstep(progress, W.CONTACT_ACTIONS_ENTER, W.PAPER.LIFT_END);
    const leave = MathUtils.smoothstep(exit, 0, W.CONTACT_ACTIONS_EXIT);
    if (!position || leave === 1) elapsed = 0;
    else if (position === 1) elapsed += Math.min(dt, .05);
    const enter = reduced ? 1 : MathUtils.smoothstep(elapsed, 0, W.CONTACT_ACTIONS_DURATION);
    frame.presence = Math.min(enter, position) * (1 - leave);
    frame.offset = reduced ? 0 : -W.CONTACT_ACTIONS_FLOAT * frame.presence *
      Math.sin(2 * Math.PI * Math.max(0, elapsed - W.CONTACT_ACTIONS_DURATION) / W.CONTACT_ACTIONS_PERIOD);
    return frame;
  };
}
