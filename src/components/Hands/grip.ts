import { MathUtils, type Mesh, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { applyReadingPose, paperWidth } from "../RecordContact/letterPose";
import { gripMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const hand = paper.HAND;
const keyframes = [
  [hand.RELAXED, 0],
  [hand.SPREAD, .56],
  [paper.TOUCH, 0],
  [hand.LOAD, .96],
  [paper.DRAG_END, 0],
  [hand.RELEASE, 1],
  [hand.SWEEP, .9],
  [hand.TURN, 1],
  [hand.HOOK, 1],
  [hand.INSERT, 1],
  [paper.UNDER_EDGE, .28],
  [hand.SUPPORT, .94],
  [paper.SETTLE_AT, 0],
] as const;

function prepareGrip(source: Object3D, subject: "paper" | "phone") {
  const mesh = source.getObjectByName("Grip") as Mesh | undefined;
  if (!mesh?.isMesh || !mesh.morphTargetInfluences) throw new Error("Missing grip mesh");
  const model = mesh.clone();
  const material = gripMaterial(subject);
  model.raycast = () => null;
  model.material = material;
  return { model, weights: model.morphTargetInfluences!, dispose: () => material.dispose() };
}

function poseWeights(weights: number[], progress: number) {
  const last = keyframes.length - 1;
  let i = 0;
  while (i < last - 1 && progress >= keyframes[i + 1][0]) i++;
  const [start, outgoing] = keyframes[i];
  const [end, incoming] = keyframes[i + 1];
  const span = end - start;
  const u = MathUtils.clamp((progress - start) / span, 0, 1);
  const t = u * u * (3 - 2 * u);
  weights.fill(0);
  weights[i] = 1 - t;
  weights[i + 1] = t;
  if (outgoing) {
    const exit = outgoing * u * (1 - u) ** 2 * span / (end - keyframes[i - 1][0]);
    weights[i - 1] -= exit;
    weights[i + 1] += exit;
  }
  if (incoming) {
    const enter = incoming * u * u * (1 - u) * span / (keyframes[i + 2][0] - start);
    weights[i] += enter;
    weights[i + 2] -= enter;
  }
}

export function createPaper(source: Object3D) {
  const { model, weights, dispose } = prepareGrip(source, "paper");
  model.scale.setScalar(.001);

  function pose(progress: number, aspect: number, cameraProgress = progress) {
    const remaining = 1 - MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const slide = MathUtils.lerp(remaining, remaining * remaining, hand.REACH_EASE);
    const settle = MathUtils.smootherstep(progress, paper.LIFT_START, paper.SETTLE_AT);
    const wide = MathUtils.smoothstep(aspect, .52, 1.42);
    const arc = Math.sin(Math.PI * slide);
    const swap = MathUtils.smootherstep(cameraProgress, ...hand.CAMERA_BLEND);
    const open = (1 - swap) * (1 - MathUtils.smootherstep(progress, paper.DRAG_END, hand.TURN));
    const landscape = MathUtils.smoothstep(aspect, ...hand.SWAP_ASPECT);
    const retreat = MathUtils.lerp(remaining, 1 - MathUtils.smoothstep(progress, paper.REACH_START, paper.TOUCH), landscape);
    const swapX = MathUtils.lerp(...hand.SWAP_X, landscape) * retreat;
    const swapY = MathUtils.lerp(...hand.SWAP_Y, landscape) * retreat;
    const reachX = MathUtils.lerp(hand.REACH_X * slide * slide - hand.ARC_X * arc, swapX, swap);
    const reachY = MathUtils.lerp(hand.REACH_Y * slide + hand.ARC_Y * arc, swapY, swap);
    const scoop = MathUtils.smootherstep(progress, paper.PINCH_START, paper.UNDER_EDGE) * (1 - settle);
    const pressYaw = MathUtils.lerp(hand.PRESS_YAW[0], hand.PRESS_YAW[1], wide);
    const pinchYaw = MathUtils.lerp(hand.PINCH_YAW[0], hand.PINCH_YAW[1], wide);
    poseWeights(weights, progress);
    model.rotation.z = pressYaw * open + hand.REACH_YAW * slide + pinchYaw * scoop + hand.READ_YAW * wide * settle;
    model.position.set(
      -paperWidth / 2 + hand.PRESS_X * open - reachX,
      paper.GRIP_Y - reachY,
      hand.REACH_Z * slide + hand.ARC_Z * arc,
    );
    applyReadingPose(model.position, aspect, progress);
  }
  return { model, pose, dispose };
}

export function createPhone(source: Object3D) {
  const { model, weights, dispose } = prepareGrip(source, "phone");
  return { model, dispose, hold(amount: number) { weights[0] = amount; } };
}
