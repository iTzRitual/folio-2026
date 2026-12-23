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
  return MathUtils.lerp(paper.REST_ANGLE - .81 * narrow, paper.EDGE_YAW - .125 * narrow, drag);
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
  const wrist = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -paper.WRIST_TURN);

  return (page: Group, hand: Group, shadow: Mesh, camera: Camera, w: number, h: number, progress: number, lift: number, framing: RecordFrame, lower = 0, drift = 0) => {
    const narrow = 1 - MathUtils.smoothstep(w / h, .52, 1.42);
    const reach = MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const drag = paperDrag(progress);
    const edge = MathUtils.smootherstep(progress, paper.UNDER_EDGE, paper.INSERT);
    const pitch = edge * (1 - MathUtils.smootherstep(lift, .1, .52)) * paper.EDGE_ANGLE;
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
    const clear = MathUtils.smootherstep(progress, paper.DRAG_END - .012, paper.CLEAR_EDGE);
    const flip = MathUtils.smootherstep(progress, paper.DRAG_END - .012, paper.UNDER_EDGE - .009);
    const lowerHand = MathUtils.smootherstep(progress, paper.CLEAR_EDGE - .016, paper.UNDER_EDGE - .006);
    const tuck = MathUtils.smootherstep(progress, paper.CLEAR_EDGE + .012, paper.UNDER_EDGE + .012);
    const insert = MathUtils.smootherstep(edge, .22, 1);
    const extension = MathUtils.lerp(MathUtils.lerp(paper.DRAG_REACH, paper.CLEAR_REACH, clear), paper.FINGERTIP_REACH, tuck);
    hand.position.set(-paperWidth / 2 + .032 - .004 * narrow - .37 * slide - extension * (1 - insert),
      -.011 - .19 * slide - .025 * (1 - flip),
      .089 * slide + MathUtils.lerp(paper.DRAG_HEIGHT, -.002, lowerHand) + paper.WRIST_ARC * Math.sin(Math.PI * flip));
    hand.rotation.set(paper.DRAG_ROLL * (1 - flip), paper.DRAG_PITCH * (1 - flip),
      paper.WRIST_TURN - .21 - .19 * slide - .16 * (1 - flip), "ZYX");
    hand.quaternion.multiply(wrist);
    page.translateX(paperWidth / 2);
    page.rotateY(pitch);
    page.translateX(-paperWidth / 2);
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
