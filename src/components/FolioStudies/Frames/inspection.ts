import { MathUtils } from "three";
import { framePoses } from "@/config/studyFrames";

const print = framePoses.print;

export function lensInspection() {
  let lastX = 0;
  let lastY = 0;
  let lastProject = -1;
  let following = false;

  return (project: number, x: number, y: number, localX: number, localY: number, width: number) => {
    const distance = Math.max(Math.abs(localX - print.left), Math.abs(localY - print.top) * print.aspect);
    const reach = 1 - MathUtils.smoothstep(2 * distance / width, ...print.hover);
    const moved = x !== lastX || y !== lastY;
    following = project >= 0 && project === lastProject && reach > 0 && (following || moved);
    lastX = x;
    lastY = y;
    lastProject = project;
    return following ? reach : 0;
  };
}
