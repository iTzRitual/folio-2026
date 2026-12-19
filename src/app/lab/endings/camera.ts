import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import type { Journey } from "@/context/SceneJourneyContext";
import { workstationToScreen } from "@/lib/workstationFrame";
import type { StudyId } from "./studies";

export function createMove(id: StudyId) {
  const facing = new Quaternion();
  const destination = new Vector3();
  const aim = new Vector3();
  const axis = new Matrix4();
  const W = CONFIG.workstation;
  return (t: number, ...[camera, crt, settings, width, portrait]: Parameters<Journey["frame"]>) => {
    if (t <= 0) return;
    if (id === "arcade") {
      const push = MathUtils.smootherstep(t, 0, .63);
      const height = width / Math.max(camera.aspect, W.PLANE_ASPECT);
      const fill = height / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
      destination.set(0, 0, W.PLANE_Z + fill * .87);
      camera.position.lerp(destination, push);
      camera.quaternion.slerp(facing, MathUtils.smoothstep(t, 0, .46));
      return;
    }
    if (id !== "window" && id !== "keys") return;
    const w = settings.workstation;
    const transform = workstationToScreen(crt, portrait ? { ...w, monitorYaw: 0 } : w);
    const project = (v: Vector3) => {
      v.y += crt.supportY + w.deskPosition.y;
      v.applyMatrix4(transform).multiplyScalar(width / crt.screenWidth);
      v.z += W.PLANE_Z;
    };
    if (id === "window") {
      const window = w.windowPosition;
      const pan = MathUtils.smootherstep(t, 0, .5);
      const push = MathUtils.smootherstep(t, .15, .66);
      destination.set(window.x + .09, window.y - .108, window.z + .035);
      aim.set(window.x - .14, window.y - .065, window.z - 1);
      project(destination);
      project(aim);
      camera.position.x = MathUtils.lerp(camera.position.x, destination.x, pan);
      camera.position.y = MathUtils.lerp(camera.position.y, destination.y, pan);
      camera.position.z = MathUtils.lerp(camera.position.z, destination.z, push);
      axis.lookAt(camera.position, aim, camera.up);
      camera.quaternion.slerp(facing.setFromRotationMatrix(axis), MathUtils.smoothstep(t, 0, .33));
    }
    if (id === "keys") {
      const at = w.keyboardPosition;
      const x = at.x + (portrait ? CONFIG.mobile.DESK.KEYBOARD_OFFSET_X : 0);
      const dive = MathUtils.smootherstep(t, 0, .61);
      destination.set(x, .12, at.z + .012);
      aim.set(x, 0, at.z);
      project(destination);
      project(aim);
      camera.position.lerp(destination, dive);
      camera.position.y += .22 * width * Math.sin(dive * Math.PI);
      axis.lookAt(camera.position, aim, camera.up);
      camera.quaternion.slerp(facing.setFromRotationMatrix(axis), MathUtils.smoothstep(t, 0, .44));
    }
  };
}
