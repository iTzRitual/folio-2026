import { MathUtils, type Mesh, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { applyReadingPose, paperWidth } from "../RecordContact/letterPose";
import { gripMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;

function prepareGrip(source: Object3D, subject: "paper" | "phone") {
  const mesh = source.getObjectByName("Grip") as Mesh | undefined;
  if (!mesh?.isMesh || !mesh.morphTargetInfluences) throw new Error("Missing grip mesh");
  const model = mesh.clone();
  const material = gripMaterial(subject);
  model.raycast = () => null;
  model.material = material;
  return { model, weights: model.morphTargetInfluences!, dispose: () => material.dispose() };
}

function interpolate(weights: number[], frame: number) {
  const index = Math.floor(frame);
  const t = frame - index;
  const t2 = t * t;
  const t3 = t * t2;
  const last = weights.length - 1;
  weights.fill(0);
  if (index > 1) weights[index - 2] = t2 - .5 * (t + t3);
  if (index > 0) weights[index - 1] = 1 - 2.5 * t2 + 1.5 * t3;
  weights[Math.min(index, last)] += .5 * t + 2 * t2 - 1.5 * t3;
  weights[Math.min(index + 1, last)] += .5 * (t3 - t2);
}

export function createPaper(source: Object3D) {
  const { model, weights, dispose } = prepareGrip(source, "paper");
  const pinch = model.morphTargetDictionary?.Pinch;
  const turnFrames = pinch === undefined ? weights.length : pinch + 1;
  model.scale.setScalar(.001);

  function pose(progress: number, aspect: number) {
    const slide = 1 - MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const turn = MathUtils.smootherstep(progress, paper.PINCH_START, paper.LIFT_START);
    const settle = MathUtils.smootherstep(progress, paper.LIFT_START, paper.SETTLE_AT);
    interpolate(weights, turn * turnFrames + settle * (weights.length - turnFrames));
    const wide = MathUtils.smoothstep(aspect, .52, 1.42);
    model.rotation.set(.08 * slide, -.14 * slide, -.15 * slide - .07 * wide * settle, "ZYX");
    model.position.set(
      -paperWidth / 2 - .37 * slide,
      paper.GRIP_Y - .19 * slide,
      .12 * slide + .015 * Math.sin(Math.PI * slide),
    );
    applyReadingPose(model.position, aspect, progress);
  }
  return { model, pose, dispose };
}

export function createPhone(source: Object3D) {
  const { model, weights, dispose } = prepareGrip(source, "phone");
  return { model, dispose, hold(amount: number) { weights[0] = amount; } };
}
