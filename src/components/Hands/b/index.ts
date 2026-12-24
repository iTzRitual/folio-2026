import { Euler, MathUtils, Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { CONFIG } from "@/config/constants";
import { paperDrag, paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { handMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const { degToRad, lerp, smootherstep, smoothstep } = MathUtils;
const anglesPerRadian = 18;
const names = ["Index", "Middle", "Ring", "Little"] as const;
const ignore = () => null;
const paperFingers = [
  { rest: [23, 45, 38], drag: [1, 13, 19], edge: [32.61, 79, 40, -12.5], raised: [30.02, 80, 40.5, -14.5] },
  { rest: [21, 45, 38], drag: [2, 16, 18], edge: [44, 64, 36, -1.8], raised: [42.6, 63, 35.5, -3] },
  { rest: [21, 46, 39], drag: [3.2, 17.5, 20], edge: [51, 69, 37, 5], raised: [50.5, 65, 36, 3] },
  { rest: [20, 48, 39], drag: [3.3, 21, 22], edge: [54, 68, 38, 10], raised: [53.7, 65.5, 37.3, 7.6] },
] as const;

function rig(source?: Object3D) {
  if (!source) throw new Error("Missing hand asset");
  const model = clone(source);
  const mesh = model.getObjectByProperty("isSkinnedMesh", true) as SkinnedMesh;
  const { skeleton } = mesh;
  const material = handMaterial();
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
  const { model, mesh, thumb, fingers, wrist, dispose } = rig(source);
  const pad = new Vector3(1.15, -4.8, 8.5);
  const support = padSupport(mesh, pad);
  const anchor = pad.clone().sub(thumb.tip.getWorldPosition(new Vector3()));
  const offset = new Vector3();
  const palm = thumb.root.parent!;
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
    const yaw = -.38 * (1 - roll) ** 2.45 - .18 * slide + degToRad(-12 + (5 + 2 * narrow) * seat) * pinch;
    const closure = degToRad(pinch);
    metacarpus.setFromEuler(axes.set(
      closure * lerp(-24.7, -23.2, seat),
      closure * lerp(-48, -46.6, seat),
      closure * lerp(20, 19.5, seat),
    ));
    saddle.setFromEuler(axes.set(
      closure * lerp(-20, -25.1, seat),
      closure * lerp(-1, -2.7, seat),
      closure * lerp(-32, -30.8, seat),
    ));
    phalanx.setFromEuler(axes.set(
      closure * lerp(-2.5, -2.4, seat),
      closure * lerp(-4.9, -5.1, seat) + .092 * open - .08 * slide,
      closure * lerp(-7, -6.8, seat),
    ));
    model.rotation.set(0, turn, yaw, "ZYX");
    model.quaternion.multiply(metacarpus);
    thumb.root.quaternion.copy(metacarpus).invert().multiply(saddle);
    thumb.base.quaternion.copy(saddle).invert().multiply(phalanx);
    thumb.tip.quaternion.copy(phalanx).invert();
    wrist.rotation.set(.105 * pinch, 0, .08 * open - .12 * slide - .129 * pinch, "ZYX");

    for (let i = 0; i < fingers.length; i++) {
      const { base, middle, tip } = fingers[i];
      const { rest, drag: relaxed, edge, raised } = paperFingers[i];
      const wrap = smootherstep(progress, .586 - .009 * i, paper.UNDER_EDGE);
      const bend = smootherstep(progress, .58 - .009 * i, .648 + .002 * i);
      const bearing = i ? smootherstep(progress, paper.LIFT_START + .008 * i, .864 + .01 * i) : seat;
      const metacarpal = lerp(relaxed[0] - 4 * slide, lerp(edge[0], raised[0], bearing), wrap);
      const proximal = lerp(relaxed[1], lerp(edge[1], raised[1], bearing), bend);
      const distal = lerp(relaxed[2], lerp(edge[2], raised[2], bearing), bend);
      const spread = -degToRad(lerp(edge[3], raised[3], bearing));
      base.rotation.set(0, spread * wrap, degToRad(rest[0] - metacarpal));
      middle.rotation.z = degToRad(rest[1] - proximal);
      tip.rotation.z = degToRad(rest[2] - distal);
    }

    offset.copy(anchor).applyQuaternion(thumb.tip.quaternion).add(thumb.tip.position)
      .applyQuaternion(thumb.base.quaternion).add(thumb.base.position)
      .applyQuaternion(thumb.root.quaternion).add(thumb.root.position).add(palm.position).applyQuaternion(model.quaternion);
    model.position.set(
      -paperWidth / 2 + paper.GRIP_INSET - .37 * slide,
      paper.GRIP_Y - .19 * slide,
      support(turn) * .001 + .12 * slide + .015 * Math.sin(Math.PI * reach),
    ).addScaledVector(offset, -.001);
  }
  return { model, pose, dispose };
}

function createPhone(source?: Object3D): PhoneHand {
  const { model, thumb, fingers, wrist, dispose } = rig(source);

  let lastAmount = -1;
  function hold(amount: number) {
    if (lastAmount === amount) return;
    lastAmount = amount;
    const loose = 1 - smoothstep(amount, 0, 1);
    thumb.root.rotation.set(-.027 * loose, -.021 * loose, .037 * loose);
    thumb.base.rotation.set(.021 * loose, .056 * loose, -.106 * loose);
    thumb.tip.rotation.set(.068 * loose, .054 * loose, -.024 * loose);
    wrist.rotation.z = .07 * loose;
    for (let i = 0; i < fingers.length; i++) {
      const { base, middle, tip } = fingers[i];
      const opening = 1 - smoothstep(amount, .055 * i, 1 - .04 * i);
      base.rotation.set(0, -.004 * opening, (.05 - i * .017) * opening);
      middle.rotation.y = -.007 * opening;
      tip.rotation.y = .009 * opening;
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
