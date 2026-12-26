import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { Euler, MathUtils, Matrix4, type Group } from "three";
import { CONFIG } from "@/config/constants";
import type { Journey } from "@/context/SceneJourneyContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { usePhoneGrip } from "../Hands/useGrip";
import { PhoneDevice } from "../Mobile/PhoneDevice";
import { useStudioSubject } from "../Workstation/StudioRoom";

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
    step(open: boolean, dt: number, duration: number, reduced: boolean) {
      const step = Math.min(dt, .08) / duration;
      time = reduced ? Number(open) : MathUtils.clamp(time + (open ? step : -step), 0, 1);
      return time;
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

export default function ContactPhone({ contact, putDown: putDownRef }: {
  contact: NonNullable<Journey["contact"]>;
  putDown: RefObject<number>;
}) {
  const { loopProgressRef } = useHeroTransition();
  const device = useRef<Group>(null);
  const grip = usePhoneGrip();
  useStudioSubject(device);
  const pose = useMemo(() => createPose(), []);

  useFrame(({ camera: mainCamera, size }, dt) => {
    const group = device.current;
    const node = contact.messages?.current;
    if (!group || !node) {
      putDownRef.current = 0;
      if (group) group.visible = false;
      return;
    }
    const exit = loopProgressRef.current;
    const mobile = node.dataset.mobile === "true";
    const framing = mobile ? M.MOBILE : M;
    const study = isCaseStudyActive();
    const away = contact.progress < M.REACH_START || exit > 0 || study;
    const open = node.dataset.open === "true" && !away;
    const time = pose.step(open, dt, framing.REACH_SECONDS, contact.reduced);
    putDownRef.current = mobile ? MathUtils.smoothstep(time, 0, M.MOBILE.PAPER_DOWN) : 0;
    const reach = MathUtils.smoothstep(contact.progress, M.REACH_START, CONFIG.workstation.PAPER.LIFT_END);
    const lift = MathUtils.smootherstep(time, mobile ? M.MOBILE.PHONE_START : 0, 1) *
      reach * (1 - MathUtils.smootherstep(exit, 0, M.LEAVE_END));
    const phase = away ? "away" : time === 0 ? "down" : time === 1 && lift === 1 ? "raised" : "moving";
    if (node.dataset.phase !== phase) node.setAttribute("data-phase", phase);
    group.visible = lift > 0 && !study;
    if (!group.visible) {
      if (!node.hidden) node.toggleAttribute("hidden", true);
      return;
    }
    const camera = contact.exitView?.camera ?? mainCamera;
    const { relative, projection, tilt, angles, screen } = pose;
    const { width: w, height: h } = size;
    const drop = 1 - lift;
    const aside = mobile && w / h >= M.MOBILE.ASIDE_ASPECT;
    const heightFraction = aside ? M.MOBILE.LANDSCAPE_HEIGHT : framing.VIEWPORT_HEIGHT;
    const pixels = Math.round(Math.min(w * framing.VIEWPORT_WIDTH, h * heightFraction * width / height, framing.MAX_WIDTH));
    group.parent!.updateWorldMatrix(true, false);
    relative.copy(group.parent!.matrixWorld).invert().multiply(camera.matrixWorld);
    const distance = (M.DISTANCE + .046 * drop) / relative.getMaxScaleOnAxis();
    const pixel = 2 / (h * camera.projectionMatrix.elements[5]);
    const scale = distance * pixel * pixels / width;
    const centerX = aside ? M.MOBILE.LANDSCAPE_X : framing.CENTER_X;
    const centerY = aside ? M.MOBILE.LANDSCAPE_Y : framing.CENTER_Y;
    const x = w * (centerX - .5 + .106 * drop) * pixel;
    const travel = .876 + (heightFraction - framing.VIEWPORT_HEIGHT) / 2;
    const y = h * (.5 - centerY - travel * drop) * pixel;
    projection.set(scale,0,-x*scale,x*distance, 0,scale,-y*scale,y*distance, 0,0,scale,-distance, 0,0,0,1);
    tilt.makeRotationFromEuler(angles.set(framing.PITCH - drop * .48, framing.YAW + drop * .23, framing.ROLL - drop * .37, "ZXY"));
    group.matrix.multiplyMatrices(relative, projection).multiply(tilt);
    grip.hold(M.GRIP + drop * .32);
    group.updateWorldMatrix(false, false);
    projection.set(w/2,0,0,w/2, 0,-h/2,0,h/2, 0,0,1,0, 0,0,0,1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    screen.multiplyMatrices(projection, group.matrixWorld);
    pose.setDisplay(node, pixels);
  }, .59);

  return <group ref={device} name="ContactPhone" matrixAutoUpdate={false} visible={false}>
    <PhoneDevice />
    <primitive object={grip.model} />
  </group>;
}
