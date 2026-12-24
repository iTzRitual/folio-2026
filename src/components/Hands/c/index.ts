import { MathUtils, Vector3, type Mesh, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { handMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const padRadius = .01;
const ignore = () => null;

function makeGrip(source: Object3D | undefined) {
  if (!source) throw new Error("Missing grip geometry");
  const model = source.clone(true);
  const material = handMaterial();
  let weights: number[] | undefined;
  model.traverse((part) => {
    part.raycast = ignore;
    const mesh = part as Mesh;
    if (mesh.isMesh) {
      mesh.material = material;
      if (mesh.morphTargetInfluences) weights = mesh.morphTargetInfluences;
    }
  });
  if (!weights) throw new Error("Missing finger poses");
  return { model, weights, dispose: () => material.dispose() };
}

function createPaper(source?: Object3D): PaperHand {
  const { model, weights, dispose } = makeGrip(source);
  const pivot = new Vector3();
  model.scale.setScalar(.001);
  model.visible = false;

  function pose(progress: number, aspect: number) {
    const reach = MathUtils.smootherstep(progress, paper.REACH_START, paper.TOUCH);
    model.visible = reach > 0;
    const slide = 1 - reach;
    const turn = 1 - MathUtils.smoothstep(progress, paper.WRIST_START + .014, paper.UNDER_EDGE + .009);
    const open = 1 - MathUtils.smoothstep(progress, paper.PINCH_START, paper.INSERT - .018);
    const settle = 1 - MathUtils.smootherstep(progress, paper.UNDER_EDGE, paper.LIFT_END);
    const narrow = 1 - MathUtils.smoothstep(aspect, .52, 1.42);
    const portrait = (1 - MathUtils.smoothstep(aspect, .94, 1.14)) * MathUtils.smootherstep(progress, paper.LIFT_START, paper.LIFT_END);
    const arc = 4 * open * (1 - open);
    const pitch = 2.04 * turn + .257 * arc + .018 * settle - .12 * slide;
    const yaw = -(.564 + .034 * narrow) * turn - .13 * slide;
    model.rotation.set(-.205 * turn - .095 * slide, pitch, yaw, "ZXY");
    pivot.set(0, 0, padRadius).applyQuaternion(model.quaternion);
    const touch = .000307 * MathUtils.smoothstep(pitch, 0, .26);
    model.position.set(
      -paperWidth / 2 + paper.GRIP_INSET - .382 * slide - .00094 * portrait,
      paper.GRIP_Y - .182 * slide + .00229 * portrait,
      padRadius + touch + .118 * slide + .017 * Math.sin(Math.PI * reach),
    ).sub(pivot);
    weights[0] = arc;
    weights[1] = open * (2 * open - 1);
  }

  return { model, pose, dispose };
}

function createPhone(source?: Object3D): PhoneHand {
  const { model, weights, dispose } = makeGrip(source);
  function hold(amount: number) {
    weights[0] = MathUtils.clamp(amount, 0, 1);
  }
  return { model, hold, dispose };
}

export const handSet: HandSet = {
  paperUrl: "/glbs/hands-c/paper.glb",
  phoneUrl: "/glbs/hands-c/phone.glb",
  createPaper,
  createPhone,
};
