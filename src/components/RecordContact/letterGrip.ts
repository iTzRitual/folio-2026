import { MathUtils, Vector3 } from "three";
import { CONFIG } from "@/config/constants";

const paper = CONFIG.workstation.PAPER;
const across = new Vector3(0, 1, 0);
const joint = new Vector3(-9, 0, -27);

export function fingerClosure(progress: number) {
  return MathUtils.smootherstep(progress, paper.PINCH_START, paper.UNDER_EDGE);
}

export function shapeGrip(point: Vector3, closed: number) {
  const { x, y, z } = point;
  const thumb = MathUtils.smoothstep(z, -11, -2) * MathUtils.smoothstep(y, -50, -6) * (1 - MathUtils.smoothstep(x, -15, 0));
  const fingers = MathUtils.smoothstep(x, -26, 6) * (1 - MathUtils.smoothstep(y, 8, 16));
  const curl = closed * fingers * MathUtils.lerp(.47, .19, MathUtils.smoothstep(y, -42, 8));
  point.sub(joint).applyAxisAngle(across, -curl).add(joint);
  point.x += thumb * (8 + 19 * closed);
  point.y += thumb * (4 + 14 * closed);
  point.z += thumb * closed * 2;
  return point;
}
