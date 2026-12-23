import { CONFIG } from "@/config/constants";
import type { RecordFrame } from "@/config/recordFrame";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Camera, type Group, type Mesh } from "three";

export const sheetWidth = 595;
export const sheetHeight = Math.round(sheetWidth * 297 / 210);
export const paperWidth = .21;
export const paperHeight = .297;
const paper = CONFIG.workstation.PAPER;
export const paperEdgeX = -(CONFIG.workstation.CABINET_SIZE.x - paperWidth) / 2 - paper.OVERHANG;

export function paperDrag(progress: number) {
  return MathUtils.smootherstep(progress, paper.TOUCH, paper.DRAG_END);
}

export function paperAngle(aspect: number, drag: number) {
  const narrow = 1 - MathUtils.smoothstep(aspect, .52, 1.42);
  return MathUtils.lerp(paper.REST_ANGLE, paper.EDGE_YAW - .125 * narrow, drag);
}

export function edgeTilt(progress: number, lift: number) {
  const edge = MathUtils.smootherstep(progress, paper.UNDER_EDGE, paper.INSERT);
  return edge * (1 - MathUtils.smootherstep(lift, .1, .52)) * paper.EDGE_ANGLE;
}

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
  const pad = new Vector3();
  const touchPad = new Vector3(.0467, .0337, -.0079);
  const holdPad = new Vector3(.0441, .0314, -.0067);
  const wrist = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -paper.WRIST_TURN);

  return (page: Group, hand: Group, shadow: Mesh, camera: Camera, w: number, h: number, progress: number, lift: number, framing: RecordFrame, lower = 0, drift = 0) => {
    const reach = MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const drag = paperDrag(progress);
    const pitch = edgeTilt(progress, lift);
    page.position.set(MathUtils.lerp(paper.REST_X, paperEdgeX, drag), paper.REST_HEIGHT, paper.REST_Z);
    page.rotation.set(-Math.PI / 2, paperAngle(w / h, drag), 0, "YXZ");
    page.scale.setScalar(1);
    shadow.visible = lift < CONFIG.workstation.PAPER.SHADOW_END;
    if (shadow.visible) {
      shadow.position.copy(page.position);
      shadow.position.y = CONFIG.workstation.CONTACT_SHADOW_OFFSET;
      shadow.rotation.set(-Math.PI / 2, 0, 0);
    }
    hand.visible = reach > 0;
    if (!reach) return;
    const slide = 1 - reach;
    const lowerWrist = MathUtils.smootherstep(progress, paper.WRIST_START, paper.DRAG_END);
    const scoop = MathUtils.smootherstep(progress, paper.PINCH_START, paper.UNDER_EDGE);
    const squeeze = MathUtils.smootherstep(progress, paper.DRAG_END, paper.UNDER_EDGE);
    const roll = MathUtils.lerp(paper.DRAG_ROLL, paper.GRIP_ROLL, lowerWrist);
    const lean = MathUtils.lerp(paper.DRAG_PITCH, paper.SCOOP_PITCH, lowerWrist) + (paper.GRIP_PITCH - paper.SCOOP_PITCH) * squeeze;
    const turn = MathUtils.lerp(paper.DRAG_YAW, paper.GRIP_YAW, scoop);
    hand.rotation.set(roll + .08 * slide, lean - .24 * slide, turn - .15 * slide, "ZYX");
    hand.quaternion.multiply(wrist);
    pad.lerpVectors(touchPad, holdPad, lowerWrist).applyQuaternion(hand.quaternion);
    hand.position.set(-paperWidth / 2 + paper.GRIP_INSET - .37 * slide,
      paper.GRIP_Y - .19 * slide, .0002 + .12 * slide + .015 * Math.sin(Math.PI * reach)).sub(pad);
    if (pitch) {
      const pivot = paper.EDGE_SUPPORT - paperWidth / 2 + (paperWidth - paper.EDGE_SUPPORT) * Math.tan(pitch / 2) / pitch;
      page.translateX(pivot);
      page.rotateY(pitch);
      page.translateX(-pivot);
    }
    if (!lift) return;

    relative.copy(page.parent!.matrixWorld).invert().multiply(camera.matrixWorld);
    const portrait = Number(w / h < 1.04);
    const bottom = h - paper.PAGER_SPACE;
    const room = Math.max(0, bottom - (portrait ? h * .43 : 18));
    const sheet = Math.min(room * sheetWidth / sheetHeight, portrait ? Math.min(w * .817, h * .36, 480) : Math.min(w * .318, h * .56, 510)) * framing.paperScalePercent / 100;
    const cx = MathUtils.lerp(w * .258, w * .533, portrait) + w * (framing.paperXPercent / 100 - .13 * lower);
    const center = Math.min(portrait ? h : h * .495, bottom - sheet * sheetHeight / (2 * sheetWidth));
    const cy = center + h * (framing.paperYPercent / 100 + 1.16 * lower - CONFIG.scrollLoop.DRIFT_LIFT * drift);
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
