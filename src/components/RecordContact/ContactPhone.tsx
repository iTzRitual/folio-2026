import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Euler, MathUtils, Matrix4, type Group } from "three";
import { CONFIG } from "@/config/constants";
import type { Journey } from "@/context/SceneJourneyContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { PhoneDevice, usePhoneGrip } from "../Mobile/PhoneDevice";

const M = CONFIG.workstation.MESSAGES;
const { DISPLAY_WIDTH: width, DISPLAY_HEIGHT: height } = CONFIG.mobile.PHONE;

function createPose() {
  const relative = new Matrix4();
  const projection = new Matrix4();
  const screen = new Matrix4();
  const previous = new Matrix4();
  const plane = new Matrix4();
  const tilt = new Matrix4();
  const angles = new Euler();
  let time = 0;
  let previousWidth = 0;

  return { relative, projection, screen, previous, plane, tilt, angles,
    step(progress: number, exit: number, dt: number, reduced: boolean, open: boolean) {
      const advance = MathUtils.smoothstep(progress, M.REACH_START, 1);
      const leave = MathUtils.smootherstep(exit, 0, M.LEAVE_END);
      const direction = open ? 1 : -1;
      time = reduced ? Number(open) * advance :
        MathUtils.clamp(time + direction * Math.min(dt, .08) / M.REACH_SECONDS, 0, advance);
      return MathUtils.smootherstep(time, 0, 1) * (1 - leave);
    },
    setDisplay(node: HTMLDivElement, pixels: number) {
      if (previousWidth === pixels && previous.equals(screen) && !node.hidden) return;
      previousWidth = pixels;
      previous.copy(screen);
      const ratio = width / pixels;
      plane.set(ratio,0,0,-width/2, 0,-ratio,0,height/2, 0,0,1,0, 0,0,0,1);
      screen.multiply(plane);
      screen.multiplyScalar(1 / screen.elements[15]);
      node.style.width = pixels + "px";
      node.style.transform = "matrix3d(" + screen.elements.join(",") + ")";
      node.hidden = false;
    },
  };
}

export default function ContactPhone({ contact }: { contact: NonNullable<Journey["contact"]> }) {
  const { loopProgressRef } = useHeroTransition();
  const device = useRef<Group>(null);
  const grip = usePhoneGrip();
  const pose = useMemo(() => createPose(), []);

  useFrame(({ camera: mainCamera, size }, dt) => {
    const group = device.current;
    const node = contact.messages?.current;
    if (!group || !node) {
      if (group) group.visible = false;
      return;
    }
    const exit = loopProgressRef.current;
    const open = node.dataset.open === "true";
    const lift = pose.step(contact.progress, exit, dt, contact.reduced, open);
    group.visible = lift > 0 && !isCaseStudyActive();
    if (!group.visible) {
      if (!node.hidden) node.toggleAttribute("hidden", true);
      return;
    }
    const disabled = !open || lift < .98 || exit > 0;
    if (node.inert !== disabled) node.toggleAttribute("inert", disabled);
    const camera = contact.exitView?.camera ?? mainCamera;
    const { relative, projection, tilt, angles, screen } = pose;
    const { width: w, height: h } = size;
    const drop = 1 - lift;
    const pixels = Math.round(Math.min(w * M.VIEWPORT_WIDTH, h * M.VIEWPORT_HEIGHT * width / height, M.MAX_WIDTH));
    group.parent!.updateWorldMatrix(true, false);
    relative.copy(group.parent!.matrixWorld).invert().multiply(camera.matrixWorld);
    const distance = (M.DISTANCE + .046 * drop) / relative.getMaxScaleOnAxis();
    const pixel = 2 / (h * camera.projectionMatrix.elements[5]);
    const scale = distance * pixel * pixels / width;
    const x = w * (M.CENTER_X - .5 + .106 * drop) * pixel;
    const y = h * (.5 - M.CENTER_Y - .876 * drop) * pixel;
    projection.set(scale,0,-x*scale,x*distance, 0,scale,-y*scale,y*distance, 0,0,scale,-distance, 0,0,0,1);
    tilt.makeRotationFromEuler(angles.set(M.PITCH - drop * .48, M.YAW + drop * .23, M.ROLL - drop * .37, "ZXY"));
    group.matrix.multiplyMatrices(relative, projection).multiply(tilt);
    grip.hold(M.GRIP + drop * .32);
    group.updateWorldMatrix(false, false);
    projection.set(w/2,0,0,w/2, 0,-h/2,0,h/2, 0,0,1,0, 0,0,0,1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    screen.multiplyMatrices(projection, group.matrixWorld);
    pose.setDisplay(node, pixels);
  }, .61);

  return <group ref={device} matrixAutoUpdate={false} visible={false}>
    <PhoneDevice />
    <primitive object={grip.model} position-x={M.GRIP_X} />
  </group>;
}
