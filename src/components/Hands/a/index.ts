import { MathUtils, Vector3, type Mesh, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { applyReadingPose, paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { gripMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const up = new Vector3(0, 1, 0);
const pivot = new Vector3().copy(paper.THUMB_HINGE);

export function prepareGrip(source?: Object3D) {
  const mesh = source?.getObjectByName("Grip") as Mesh | undefined;
  if (!mesh?.morphTargetInfluences) throw new Error("Missing grip mesh");
  const model = mesh.clone();
  const material = gripMaterial();
  model.raycast = () => null;
  model.material = material;
  return { model, weights: model.morphTargetInfluences!, dispose: () => material.dispose() };
}

function createPaper(source?: Object3D): PaperHand {
  const { model, weights, dispose } = prepareGrip(source);
  const pad = new Vector3();
  model.scale.setScalar(.001);

  function pose(progress: number, aspect: number) {
    const reach = MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const slide = 1 - reach;
    const open = 1 - MathUtils.smootherstep(progress, paper.WRIST_START, paper.UNDER_EDGE);
    const pinch = 1 - MathUtils.smootherstep(progress, paper.PINCH_START, paper.UNDER_EDGE);
    const angle = paper.THUMB_ABDUCTION * pinch;
    const settle = MathUtils.smootherstep(progress, paper.LIFT_START, paper.SETTLE_AT);
    const rest = MathUtils.lerp(paper.PORTRAIT_WRIST, paper.REST_WRIST, MathUtils.smoothstep(aspect, .52, 1.42));
    model.rotation.set(
      paper.DRAG_ROLL * open + .08 * slide,
      paper.DRAG_PITCH * open + angle - .14 * slide,
      paper.DRAG_YAW * open - .15 * slide + rest * settle,
      "ZYX",
    );
    pad.set(0, 0, paper.THUMB_RADIUS).sub(pivot).applyAxisAngle(up, -angle).add(pivot).applyQuaternion(model.quaternion);
    model.position.set(
      -paperWidth / 2 + paper.GRIP_INSET - .37 * slide,
      paper.GRIP_Y - .19 * slide,
      paper.THUMB_RADIUS + .12 * slide + .015 * Math.sin(Math.PI * reach),
    ).sub(pad);
    applyReadingPose(model.position, "a", aspect, progress);
    weights[0] = 4 * pinch * (1 - pinch);
    weights[1] = pinch * (2 * pinch - 1);
    weights[2] = settle;
  }
  return { model, pose, dispose };
}

function createPhone(source?: Object3D): PhoneHand {
  const { model, weights, dispose } = prepareGrip(source);
  return { model, dispose, hold(amount) { weights[0] = amount; } };
}

export const handSet: HandSet = {
  paperUrl: paper.HAND_URL,
  phoneUrl: CONFIG.mobile.PHONE.MODEL_URL,
  createPaper,
  createPhone,
};
