import { CONFIG } from "@/config/constants";
import type { RecordFrame } from "@/config/recordFrame";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Camera, type Group, type Mesh } from "three";

export const sheetWidth = 595;
export const sheetHeight = Math.round(sheetWidth * 297 / 210);
export const paperWidth = .21;
export const paperHeight = .297;
const paper = CONFIG.workstation.PAPER;
export const paperEdgeX = -(CONFIG.workstation.CABINET_SIZE.x - paperWidth) / 2 - paper.OVERHANG;

export function paperProgress(progress: number, phoneTime: number) {
  const putDown = Math.min(1, phoneTime / CONFIG.workstation.MESSAGES.MOBILE.PAPER_DOWN);
  return Math.min(progress, MathUtils.lerp(1, paper.REACH_START, putDown));
}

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

export function applyReadingPose(position: Vector3, aspect: number, progress: number) {
  const { LANDSCAPE, PORTRAIT, PORTRAIT_ASPECT, NARROW_ASPECT, NARROW_OFFSET } = paper.READING_GRIP;
  const [x, y] = aspect < PORTRAIT_ASPECT ? PORTRAIT.offset : LANDSCAPE.offset;
  const narrow = MathUtils.clamp(MathUtils.inverseLerp(NARROW_ASPECT[1], NARROW_ASPECT[0], aspect), 0, 1);
  const lift = paperLift(progress);
  position.x += lift * x;
  position.y += lift * (y + narrow * NARROW_OFFSET);
}

export function createReadingGrip() {
  const { LANDSCAPE, PORTRAIT, PORTRAIT_ASPECT, DAMPING } = paper.READING_GRIP;
  let height = 0;
  return (position: Vector3, aspect: number, lift: number, index: number, dt: number, reduced: boolean) => {
    const { x, pages } = aspect < PORTRAIT_ASPECT ? PORTRAIT : LANDSCAPE;
    const target = pages[index] ?? pages[0];
    height = reduced || !lift ? target : MathUtils.damp(height, target, DAMPING, dt);
    position.set(lift * x, lift * height, 0);
  };
}

export function createLetterPose() {
  const relative = new Matrix4();
  const tilt = new Quaternion();
  const target = new Vector3();
  const rotation = new Quaternion();
  const euler = new Euler();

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
