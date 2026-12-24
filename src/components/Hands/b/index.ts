import { Euler, MathUtils, Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { CONFIG } from "@/config/constants";
import { applyReadingPose, paperDrag, paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { handMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const { degToRad, lerp, smootherstep, smoothstep } = MathUtils;
const anglesPerRadian = 18;
const names = ["Index", "Middle", "Ring", "Little"] as const;
const ignore = () => null;
const paperFingers = [
  {
    rest: [23, 45, 38], reach: [.5, 38, 19, -3.3],
    touch: [-.4, 29.5, 17, -2], drag: [-2.8, 25.5, 16, -.85],
    edge: [29.85, 73, 42.5, -19.7], raised: [28.5, 74.8, 39.6, -21.5],
  },
  {
    rest: [21, 45, 38], reach: [-.3, 42, 21, -1.2],
    touch: [-2.8, 36, 19, -.7], drag: [-3.4, 31.5, 18, -.4],
    edge: [41.5, 61, 35, -7.6], raised: [39.8, 61.5, 35, -8.5],
  },
  {
    rest: [21, 46, 39], reach: [.8, 52, 24, 1.3],
    touch: [-1.3, 40, 22, 1.3], drag: [-3, 32, 20, .8],
    edge: [54, 67.5, 34, 2], raised: [54.2, 68, 34.4, 2.3],
  },
  {
    rest: [20, 48, 39], reach: [1.8, 57, 32, 4.5],
    touch: [-3.5, 44, 26, 3.8], drag: [-4.5, 35, 23, 2.1],
    edge: [65.5, 61, 34, 11], raised: [66, 61.5, 33.5, 11.6],
  },
] as const;

const portraitIndex = [34.89, 67.45, 40.65, -18.55] as const;

function fingerAngle(finger: typeof paperFingers[number], channel: number, stretch: number, shift: number,
  wrap: number, bearing: number, portrait: number) {
  const approach = lerp(finger.reach[channel], finger.touch[channel], stretch);
  const sliding = lerp(approach, finger.drag[channel], shift);
  const raised = lerp(finger.raised[channel], portraitIndex[channel], portrait);
  return lerp(sliding, lerp(finger.edge[channel], raised, bearing), wrap);
}

function rig(source?: Object3D) {
  if (!source) throw new Error("Missing hand asset");
  const model = clone(source);
  const mesh = model.getObjectByProperty("isSkinnedMesh", true) as SkinnedMesh;
  const { skeleton } = mesh;
  const knuckle = new Vector3();
  const cushion = new Vector3();
  const material = handMaterial(knuckle, cushion);
  mesh.material = material;
  mesh.raycast = ignore;
  mesh.frustumCulled = false;
  const joint = (name: string) => skeleton.getBoneByName(name)!;
  const fingers = names.map(name => ({
    base: joint(name + "MCP"),
    middle: joint(name + "PIP"),
    tip: joint(name + "DIP"),
  }));
  const thumb = { root: joint("ThumbCMC"), base: joint("ThumbMCP"), tip: joint("ThumbIP") };

  return {
    model, mesh, thumb, fingers, wrist: joint("Wrist"),
    thumbCenter(anchor: Vector3) {
      knuckle.copy(thumb.base.position).applyQuaternion(thumb.root.quaternion)
        .add(thumb.root.position).add(thumb.root.parent!.position);
      return cushion.copy(anchor).applyQuaternion(thumb.tip.quaternion).add(thumb.tip.position)
        .applyQuaternion(thumb.base.quaternion).applyQuaternion(thumb.root.quaternion).add(knuckle);
    },
    dispose() {
      skeleton.dispose();
      material.dispose();
    },
  };
}

function padSupport(mesh: SkinnedMesh, center: Vector3) {
  const { position, skinIndex } = mesh.geometry.attributes;
  const tip = mesh.skeleton.bones.findIndex(bone => bone.name === "ThumbIP");
  const height = new Float32Array(Math.ceil(1.7 * anglesPerRadian) + 1);
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== tip || position.getX(i) < -5) continue;
    const x = position.getX(i) - center.x;
    const z = position.getZ(i) - center.z;
    for (let j = 0; j < height.length; j++) {
      const angle = j / anglesPerRadian;
      height[j] = Math.max(height[j], x * Math.sin(angle) - z * Math.cos(angle));
    }
  }
  return (turn: number) => {
    const t = Math.max(0, turn) * anglesPerRadian;
    const i = Math.floor(t);
    return lerp(height[i], height[i + 1], t - i) + .09;
  };
}

function createPaper(source?: Object3D): PaperHand {
  const { model, mesh, thumb, fingers, wrist, thumbCenter, dispose } = rig(source);
  const pad = new Vector3(1.43, -4.41, 8.5);
  const support = padSupport(mesh, pad);
  const anchor = pad.clone().sub(thumb.tip.getWorldPosition(new Vector3()));
  const offset = new Vector3();
  const axes = new Euler(0, 0, 0, "YXZ");
  const metacarpus = new Quaternion();
  const saddle = new Quaternion();
  const phalanx = new Quaternion();
  model.scale.setScalar(.001);
  model.visible = false;
  let previousProgress = -1;
  let previousAspect = -1;

  function pose(progress: number, aspect: number) {
    if (progress === previousProgress && aspect === previousAspect) return;
    previousProgress = progress;
    previousAspect = aspect;
    model.visible = progress > paper.REACH_START;
    if (!model.visible) return;
    const reach = smootherstep(progress, paper.REACH_START, paper.TOUCH);
    const slide = 1 - reach;
    const drag = paperDrag(progress);
    const narrow = 1 - smoothstep(aspect, .52, 1.42);
    const roll = smootherstep(progress, .529, paper.UNDER_EDGE);
    const open = 1 - smootherstep(progress, paper.WRIST_START, paper.UNDER_EDGE);
    const seat = smootherstep(progress, paper.LIFT_START, .864);
    const pinch = smootherstep(progress, .583, paper.UNDER_EDGE);
    const turn = 1.56 + .08 * slide - .17 * drag - 1.39 * roll;
    const yaw = -.38 * (1 - roll) ** 2.45 - .18 * slide + degToRad(-10.5 + (9.7 + 1.15 * narrow) * seat) * pinch;
    const closure = degToRad(pinch);
    metacarpus.setFromEuler(axes.set(
      closure * lerp(-17.8, -15.6 - 3.1 * narrow, seat),
      closure * lerp(-40.5, -38.1, seat),
      closure * lerp(10.4, 9.6 + 5.05 * narrow, seat),
    ));
    saddle.setFromEuler(axes.set(
      closure * lerp(-27.5, -28.8 - 5.3 * narrow, seat),
      closure * lerp(-2.9, -3.7, seat),
      closure * lerp(-27.8, -26.9, seat),
    ));
    phalanx.setFromEuler(axes.set(
      closure * lerp(.5, 0, seat),
      closure * lerp(-3.3, -3.1, seat) + .092 * open - .08 * slide,
      closure * lerp(-10.3, -9.5, seat),
    ));
    model.rotation.set(0, turn, yaw, "ZYX");
    model.quaternion.multiply(metacarpus);
    thumb.root.quaternion.copy(metacarpus).invert().multiply(saddle);
    thumb.base.quaternion.copy(saddle).invert().multiply(phalanx);
    thumb.tip.quaternion.copy(phalanx).invert();
    wrist.rotation.set(.068 * pinch, 0, .062 * open - .105 * slide, "ZYX");

    for (let i = 0; i < fingers.length; i++) {
      const { base, middle, tip } = fingers[i];
      const finger = paperFingers[i];
      const portrait = i === 0 ? narrow : 0;
      const wrap = smootherstep(progress, .586 - .009 * i, paper.UNDER_EDGE);
      const bend = smootherstep(progress, .58 - .009 * i, .648 + .002 * i);
      const bearing = i ? smootherstep(progress, paper.LIFT_START + .008 * i, .864 + .01 * i) : seat;
      const stretch = smootherstep(progress, paper.REACH_START + .02, paper.TOUCH + .006 * i);
      const shift = smootherstep(progress, paper.TOUCH + .012 * i, .515 + .004 * i);
      const metacarpal = fingerAngle(finger, 0, stretch, shift, wrap, bearing, portrait);
      const proximal = fingerAngle(finger, 1, stretch, shift, bend, bearing, portrait);
      const distal = fingerAngle(finger, 2, stretch, shift, bend, bearing, portrait);
      const spread = fingerAngle(finger, 3, stretch, shift, wrap, bearing, portrait);
      base.rotation.set(0, -degToRad(spread), degToRad(finger.rest[0] - metacarpal));
      middle.rotation.z = degToRad(finger.rest[1] - proximal);
      tip.rotation.z = degToRad(finger.rest[2] - distal);
    }

    offset.copy(thumbCenter(anchor)).applyQuaternion(model.quaternion);
    model.position.set(
      -paperWidth / 2 + paper.GRIP_INSET - .37 * slide,
      paper.GRIP_Y - .19 * slide,
      support(turn) * .001 + .12 * slide + .015 * Math.sin(Math.PI * reach),
    ).addScaledVector(offset, -.001);
    applyReadingPose(model.position, "b", aspect, progress);
  }
  return { model, pose, dispose };
}

function createPhone(source?: Object3D): PhoneHand {
  const { model, thumb, fingers, wrist, thumbCenter, dispose } = rig(source);

  const pad = new Vector3(-3.9, 9.7, -3.2);
  let lastAmount = -1;
  function hold(amount: number) {
    if (lastAmount === amount) return;
    lastAmount = amount;
    const loose = 1 - smoothstep(amount, 0, 1);
    thumb.root.rotation.set(-.026 * loose, -.024 * loose, .023 * loose);
    thumb.base.rotation.set(.018 * loose, .046 * loose, -.066 * loose);
    thumb.tip.rotation.set(.043 * loose, .04 * loose, -.012 * loose);
    thumbCenter(pad);
    wrist.rotation.z = .07 * loose;
    for (let i = 0; i < fingers.length; i++) {
      const { base, middle, tip } = fingers[i];
      const opening = 1 - smoothstep(amount, .055 * i, 1 - .04 * i);
      base.rotation.set(0, -.004 * opening, (.031 - i * .013) * opening);
      middle.rotation.y = -.007 * opening;
      tip.rotation.set((i * .048 - .056) * opening, .009 * opening, 0);
    }
  }
  hold(0);
  return { model, hold, dispose };
}

export const handSet: HandSet = {
  paperUrl: "/glbs/hands-b/paper.glb",
  phoneUrl: "/glbs/hands-b/phone.glb",
  createPaper,
  createPhone,
};
