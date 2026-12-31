import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { CV_TURN } from "@/config/cvTurn";
import { paperWidth } from "./letterPose";
import { createPageMotion } from "./pageMotion";

const f = CV_TURN.flick;
const { smoothstep, smootherstep } = MathUtils;
const strike = (f.lift + f.strike) / 2;

function swing(t: number) {
  return f.prep * smoothstep(t, 0, f.lift)
    - (1 + f.prep) * smootherstep(t, f.lift, f.strike)
    + (1 + f.follow) * smoothstep(t, f.strike, f.release)
    - f.follow * smoothstep(t, f.release, f.settle);
}

export function createWristFlick() {
  return createPageMotion(f.duration, {
    leaf: null, grip: 1,
    move(book, paper, from, to, t, forward, height) {
      const direction = forward ? 1 : -1;
      const amplitude = MathUtils.lerp(f.compact, 1, smoothstep(height, ...f.height));
      const wrist = amplitude * swing(t);
      const edge = amplitude * swing(t - f.lag);
      const flex = wrist - edge;
      const speed = 1 - smootherstep(Math.abs(t - strike), 0, strike - f.lift);
      const pinch = smoothstep(t, 0, f.lift) * (1 - smoothstep(t, strike, f.release));
      const roll = direction * wrist;
      const draw = smoothstep(t, f.draw, f.strike - f.lag * .5) * (1 - smoothstep(t, f.strike, f.settle));
      const pull = direction < 0 ? f.returnPull : f.pull;
      book.rotation.set(-f.pitch * wrist, -f.yaw * roll * (direction < 0 ? f.returnYaw : 1), f.roll * roll * (direction < 0 ? f.returnRoll : 1));
      book.position.set(paperWidth / 2, 0, 0).applyQuaternion(book.quaternion);
      book.position.x -= paperWidth / 2 + f.slide * wrist;
      book.position.y += f.dip * wrist;
      book.position.z -= f.travel * flex + pull * draw;
      paper.flex(-f.bend * direction * flex, f.twist * flex, amplitude * f.shutter * speed);
      paper.setPrint(t >= strike ? to : from);
      this.grip = CONFIG.workstation.PAPER.SETTLE_AT - f.grip * pinch;
    },
  });
}
