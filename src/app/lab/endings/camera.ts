import { MathUtils, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import type { Journey } from "@/context/SceneJourneyContext";
import type { StudyId } from "./studies";

export function createMove(id: StudyId) {
  const facing = new Quaternion();
  const destination = new Vector3();
  return (t: number, ...[camera, , , width]: Parameters<Journey["frame"]>) => {
    if (t <= 0) return;
    if (id === "arcade") {
      const push = MathUtils.smootherstep(t, 0, .63);
      const height = width / Math.max(camera.aspect, CONFIG.workstation.PLANE_ASPECT);
      const fill = height / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
      destination.set(0, 0, CONFIG.workstation.PLANE_Z + fill * .87);
      camera.position.lerp(destination, push);
      camera.quaternion.slerp(facing, MathUtils.smoothstep(t, 0, .46));
    }
  };
}
