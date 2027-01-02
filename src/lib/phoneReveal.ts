import { MathUtils } from "three";

import { CONFIG } from "@/config/constants";

const phone = CONFIG.mobile.PHONE;

export function staticPhoneFrame(progress: number) {
  return progress < phone.REST / 2 ? 0 : progress < (1 + phone.REST) / 2 ? phone.REST : 1;
}

export function workstationReveal(progress: number, reducedMotion: boolean) {
  return reducedMotion ? Number(progress >= CONFIG.workstation.BROWSER_REVEAL_START) : progress;
}

export function phonePose(reveal: number, aspect: number, fov: number) {
  const pull = MathUtils.smootherstep(reveal, phone.PULL_START, phone.PULL_END);
  const lower = MathUtils.smootherstep(reveal, phone.LOWER_START, phone.HIDE_AT);
  const settle = MathUtils.smoothstep(reveal, 0.25, 0.85);
  const slope = 2 * Math.tan(MathUtils.degToRad(fov) / 2);
  const landscape = aspect > 1;
  const arc = landscape ? 4 * lower * (1 - lower) : 0;
  const w = landscape ? phone.DISPLAY_HEIGHT : phone.DISPLAY_WIDTH;
  const h = landscape ? phone.DISPLAY_WIDTH : phone.DISPLAY_HEIGHT;
  const start = Math.min(h, w / aspect);
  const end = Math.max(h / 0.53, w / (0.54 * aspect));
  const height = MathUtils.lerp(start, end, pull) * (1 + lower * 0.14);
  return {
    height,
    x: height * aspect * (-0.046 * pull + 0.305 * lower - phone.GRIP.ARC * arc),
    y: height * (0.046 * pull - 0.046 * settle - 0.865 * lower),
    distance: height / slope,
    pitch: -0.062 * pull - 0.68 * lower,
    yaw: -0.115 * pull + 0.51 * lower,
    roll: 0.079 * pull - 0.435 * lower + phone.GRIP.ROLL * arc - (landscape ? Math.PI / 2 : 0),
    show: MathUtils.smoothstep(reveal, phone.PULL_START, 0.26),
    focus: 1 - MathUtils.smoothstep(reveal, phone.PULL_END, 0.87),
  };
}
