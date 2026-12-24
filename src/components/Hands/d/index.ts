import { MathUtils, Vector3, type Mesh, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { applyReadingPose, paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { gloveMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const { smoothstep, smootherstep } = MathUtils;
const padRadius = .0122;
const ignore = () => null;

function glove(source: Object3D | undefined, phone: boolean) {
  const mesh = source?.getObjectByName("Glove") as Mesh | undefined;
  if (mesh?.morphTargetInfluences?.length !== (phone ? 1 : 4)) throw new Error("Missing glove poses");
  const model = mesh.clone();
  const material = gloveMaterial(phone, model.matrix);
  model.material = material;
  model.raycast = ignore;
  return { model, weights: model.morphTargetInfluences!, dispose: () => material.dispose() };
}

function createPaper(source?: Object3D): PaperHand {
  const { model, weights, dispose } = glove(source, false);
  const pivot = new Vector3();
  model.scale.setScalar(.001);
  model.visible = false;

  function pose(progress: number, aspect: number) {
    const reach = smootherstep(progress, paper.REACH_START, paper.TOUCH);
    model.visible = reach > 0;
    const slide = 1 - reach;
    const open = 1 - smoothstep(progress, paper.PINCH_START - .005, paper.UNDER_EDGE);
    const turn = 1 - smoothstep(progress, paper.WRIST_START + .042, paper.UNDER_EDGE);
    const approach = 1 - smootherstep(progress, paper.WRIST_START - .024, paper.UNDER_EDGE - .053);
    const sweep = 1 - smoothstep(progress, paper.WRIST_START + .014, paper.UNDER_EDGE - .026);
    const arc = 4 * open * (1 - open);
    const lift = smootherstep(progress, paper.LIFT_START, paper.SETTLE_AT);
    const wide = smoothstep(aspect, .87, 1.64);
    const rest = .05 - .09 * wide;
    model.rotation.set(
      .06 * open + .052 * approach - .205 * arc - .085 * slide,
      1.74 * turn + .55 * approach + .19 * arc - .13 * slide,
      -.495 * sweep - .155 * slide + rest * lift,
      "ZXY",
    );
    pivot.set(0, 0, padRadius).applyQuaternion(model.quaternion);
    model.position.set(
      -paperWidth / 2 + paper.GRIP_INSET - .375 * slide,
      paper.GRIP_Y - .18 * slide + .00105 * lift * (1 - wide),
      padRadius + .00033 + .12 * slide + .016 * Math.sin(Math.PI * slide),
    ).sub(pivot);
    applyReadingPose(model.position, "d", aspect, progress);
    const press = smootherstep(progress, paper.TOUCH - .049, paper.TOUCH + .012) * sweep;
    const spread = open * (1 - .24 * slide);
    weights[0] = 4 * spread * (1 - spread);
    weights[1] = spread * (2 * spread - 1);
    weights[2] = wide * lift;
    weights[3] = .57 * press + lift * (.36 + 3.14 * (1 - lift));
  }
  return { model, pose, dispose };
}

function createPhone(source?: Object3D): PhoneHand {
  const { model, weights, dispose } = glove(source, true);
  function hold(amount: number) {
    weights[0] = smoothstep(amount, 0, 1);
  }
  return { model, hold, dispose };
}

export const handSet: HandSet = {
  paperUrl: "/glbs/hands-d/paper.glb",
  phoneUrl: "/glbs/hands-d/phone.glb",
  createPaper,
  createPhone,
};
