import { CONFIG } from "@/config/constants";
import type { RecordFrame } from "@/config/recordFrame";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Camera, type Group, type Mesh } from "three";

export const sheetWidth = 595;
export const sheetHeight = Math.round(sheetWidth * 297 / 210);
export const paperWidth = .21;
export const paperHeight = .297;

export function paperLift(progress: number) {
  const { LIFT_START, LIFT_END } = CONFIG.workstation.PAPER;
  return MathUtils.smootherstep(progress, LIFT_START, LIFT_END);
}

export function createLetterPose() {
  const relative = new Matrix4();
  const tilt = new Quaternion();
  const target = new Vector3();
  const rotation = new Quaternion();
  const euler = new Euler();
  const origin = new Vector3(-.212, .009, .025);

  return (page: Group, hand: Group, shadow: Mesh, camera: Camera, w: number, h: number, progress: number, lift: number, framing: RecordFrame, lower = 0, drift = 0) => {
    const narrow = 1 - MathUtils.smoothstep(w / h, .52, 1.42);
    const reach = MathUtils.smootherstep(progress, .49, .69);
    page.position.copy(origin);
    page.rotation.set(-Math.PI / 2, -.49 - .81 * narrow, 0, "YXZ");
    page.scale.setScalar(1);
    shadow.visible = lift < CONFIG.workstation.PAPER.SHADOW_END;
    if (shadow.visible) {
      shadow.position.copy(origin);
      shadow.position.y = CONFIG.workstation.CONTACT_SHADOW_OFFSET;
      shadow.quaternion.copy(page.quaternion);
    }
    hand.visible = reach > 0;
    if (!reach) return;
    const slide = 1 - reach;
    hand.position.set(-paperWidth / 2 + .032 - .004 * narrow - .42 * slide, -.011 - .19 * slide, .06 * slide ** 3 - .002);
    hand.rotation.z = -.21 - .19 * slide;
    if (!lift) return;

    relative.copy(page.parent!.matrixWorld).invert().multiply(camera.matrixWorld);
    const portrait = Number(w / h < 1.04);
    const sheet = MathUtils.lerp(Math.min(w * .318, h * .56, 510), Math.min(w * .817, h * .36, 480), portrait) * framing.paperScalePercent / 100;
    const cx = MathUtils.lerp(w * .258, w * .533, portrait) + w * (framing.paperXPercent / 100 - .13 * lower);
    const cy = MathUtils.lerp(h * .495, h * .957 - sheet * sheetHeight / (2 * sheetWidth), portrait) + h * (framing.paperYPercent / 100 + 1.16 * lower - CONFIG.scrollLoop.DRIFT_LIFT * drift);
    const distance = .29;
    const pixel = 2 * distance / (h * camera.projectionMatrix.elements[5]);
    const depth = relative.getMaxScaleOnAxis();
    target.set((cx - w / 2) * pixel, (h / 2 - cy) * pixel, -distance)
      .divideScalar(depth).applyMatrix4(relative);
    rotation.setFromRotationMatrix(relative.extractRotation(relative));
    tilt.setFromEuler(euler.set(-.34 * lower, -.19 * lower, .21 * lower + .041 - portrait * .014 + MathUtils.degToRad(framing.paperRoll + CONFIG.scrollLoop.DRIFT_TILT * drift), "ZXY"));
    rotation.multiply(tilt);
    page.position.lerp(target, lift);
    page.position.y += .079 * Math.sin(Math.PI * lift);
    page.quaternion.slerp(rotation, lift);
    page.scale.setScalar(MathUtils.lerp(1, sheet * pixel / paperWidth, lift));
  };
}
