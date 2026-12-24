import { MathUtils, Vector3, type Object3D, type SkinnedMesh } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { CONFIG } from "@/config/constants";
import { paperDrag, paperLift, paperWidth } from "../../RecordContact/letterPose";
import type { HandSet, PaperHand, PhoneHand } from "../types";
import { handMaterial } from "./material";

const paper = CONFIG.workstation.PAPER;
const { degToRad, lerp, smootherstep, smoothstep } = MathUtils;
const anglesPerRadian = 18;
const names = ["Index", "Middle", "Ring", "Little"] as const;
const ignore = () => null;
const paperFingers = [
  { rest: [23, 45, 38], drag: [1, 13, 19], edge: [24, 76, 39], raised: [26, 70, 39] },
  { rest: [21, 45, 38], drag: [1, 14, 18], edge: [21, 78, 41], raised: [31, 52, 33] },
  { rest: [21, 46, 39], drag: [3, 17, 18], edge: [20, 82, 44], raised: [43, 64, 40] },
  { rest: [20, 48, 39], drag: [4, 19, 20], edge: [23, 85, 45], raised: [46, 72, 43] },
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
    const lift = paperLift(progress);
    const narrow = 1 - smoothstep(aspect, .52, 1.42);
    const roll = smootherstep(progress, .529, paper.UNDER_EDGE);
    const open = 1 - smootherstep(progress, paper.WRIST_START, paper.UNDER_EDGE);
    const seat = smootherstep(progress, paper.LIFT_START, .864);
    const settle = smootherstep(progress, .84, paper.LIFT_END);
    const turn = 1.56 + .08 * slide - .17 * drag - 1.39 * roll;
    const yaw = -.38 * (1 - roll) ** 2.45 - .18 * slide - (.285 - .03 * narrow) * seat;
    const cup = .002 * seat + .015 * settle;
    const opposition = .092 * open - .08 * slide + .04 * Math.sin(lift * Math.PI);
    model.rotation.set(0, turn - cup, yaw, "ZYX");
    thumb.base.rotation.y = .45 * cup + opposition;
    thumb.tip.rotation.y = .55 * cup - opposition;
    wrist.rotation.z = .08 * open - .12 * slide + .09 * seat;

    for (let i = 0; i < fingers.length; i++) {
      const { base, middle, tip } = fingers[i];
      const { rest, drag: relaxed, edge, raised } = paperFingers[i];
      const wrap = smootherstep(progress, .586 - .009 * i, paper.UNDER_EDGE);
      const bend = smootherstep(progress, .58 - .009 * i, .648 + .002 * i);
      const bearing = smootherstep(progress, .7 + .006 * i, .85 + .006 * i);
      const metacarpal = lerp(relaxed[0] - 4 * slide, lerp(edge[0], raised[0], bearing), wrap);
      const proximal = lerp(relaxed[1], lerp(edge[1], raised[1], bearing), bend);
      const distal = lerp(relaxed[2], lerp(edge[2], raised[2], bearing), bend);
      const spread = i === 0 ? -.021 + .0118 * bearing + .0013 * settle : -.028 * i;
      base.rotation.set(0, spread * wrap, degToRad(rest[0] - metacarpal));
      middle.rotation.z = degToRad(rest[1] - proximal);
      tip.rotation.z = degToRad(rest[2] - distal);
    }

    offset.copy(anchor).applyQuaternion(thumb.tip.quaternion).add(thumb.tip.position)
      .applyQuaternion(thumb.base.quaternion).add(thumb.base.position)
      .add(thumb.root.position).add(palm.position).applyQuaternion(model.quaternion);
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
    thumb.root.rotation.set(-.052 * loose, -.026 * loose, .051 * loose);
    thumb.base.rotation.set(.036 * loose, .074 * loose, -.124 * loose);
    thumb.tip.rotation.set(.108 * loose, .103 * loose, -.025 * loose);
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
