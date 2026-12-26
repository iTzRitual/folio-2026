import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { CONFIG } from "@/config/constants";
import type { DebugSettings } from "@/config/debugSettings";
import type { getCRTReferenceFrame } from "./crtScreen";

type CRTFrame = ReturnType<typeof getCRTReferenceFrame>;

export function workstationCameraProgress(reveal: number, maxZoomOut: number) {
  return MathUtils.clamp(reveal, 0, 1) * MathUtils.clamp(maxZoomOut, 0, 1);
}

const forward = new Quaternion();

export function focusDesktopMonitor(camera: PerspectiveCamera, screenWidth: number, progress: number, height: number = CONFIG.workstation.TV_FOCUS.SCREEN_HEIGHT, panel = 0) {
  if (progress <= 0) return;
  const { PLANE_ASPECT, PLANE_Z, TV_FOCUS } = CONFIG.workstation;
  const t = MathUtils.smootherstep(progress, 0, 1);
  const span = 2 * Math.tan(MathUtils.degToRad(camera.fov) / 2);
  const wide = MathUtils.smootherstep(panel, 0, 1);
  const fit = Math.min(height, camera.aspect * TV_FOCUS.SCREEN_WIDTH / PLANE_ASPECT);
  const panelFit = Math.min(TV_FOCUS.PANEL_HEIGHT, camera.aspect * TV_FOCUS.PANEL_WIDTH / PLANE_ASPECT);
  const distance = screenWidth / (span * PLANE_ASPECT * MathUtils.lerp(fit, panelFit, wide));
  const start = camera.position.z - PLANE_Z;
  const dolly = start * t / MathUtils.lerp(distance, start, t);
  camera.position.x *= 1 - dolly;
  camera.position.y = MathUtils.lerp(camera.position.y, screenWidth * TV_FOCUS.PANEL_Y * wide, dolly);
  camera.position.z = MathUtils.lerp(camera.position.z, PLANE_Z + distance, dolly);
  camera.quaternion.slerp(forward, dolly);
}

export function workstationToScreen(frame: CRTFrame, settings: DebugSettings["workstation"]) {
  const p = settings.monitorPosition;
  return new Matrix4()
    .makeTranslation(-frame.screenCenter.x, -frame.screenCenter.y, -frame.screenFront - CONFIG.workstation.CRT_SCREEN_CLEARANCE)
    .multiply(new Matrix4().makeRotationY(-MathUtils.degToRad(settings.monitorYaw)))
    .multiply(new Matrix4().makeTranslation(-p.x, -p.y - settings.deskPosition.y, -p.z));
}

export function createWorkstationCameraPath(frame: CRTFrame, settings: DebugSettings, width: number, aspect: number) {
  const scale = width / frame.screenWidth;
  const matrix = workstationToScreen(frame, settings.workstation);
  const { cameraEnd, cameraTarget, cameraCurve, arcStart } = settings.sceneFraming;
  const narrow = 1 - MathUtils.smoothstep(aspect, 0.65, 1.35);
  const x = MathUtils.lerp(cameraEnd.x, settings.workstation.monitorPosition.x, narrow);
  const targetX = MathUtils.lerp(cameraTarget.x, settings.workstation.monitorPosition.x, narrow);
  const z = MathUtils.lerp(cameraEnd.z, CONFIG.workstation.CAMERA_NARROW_WIDTH / (2 * Math.tan(MathUtils.degToRad(CONFIG.scene.CAMERA_FOV) / 2) * aspect), narrow);
  const toScreen = (p: Vector3) => p.applyMatrix4(matrix).multiplyScalar(scale).add(new Vector3(0, 0, CONFIG.workstation.PLANE_Z));
  const end = toScreen(new Vector3(x, frame.supportY + cameraEnd.y, z));
  const target = toScreen(new Vector3(targetX, frame.supportY + cameraTarget.y, cameraTarget.z));
  const start = new Vector3(0, 0, CONFIG.scene.CAMERA_REST_Z);
  const startTarget = new Vector3(0, 0, CONFIG.workstation.PLANE_Z);
  const bend = new Vector3(cameraCurve.x, cameraCurve.y, cameraCurve.z).multiplyScalar(scale);
  return {
    sample(progress: number, position: Vector3, lookAt: Vector3) {
      const t = MathUtils.smootherstep(progress, 0, 1);
      const arc = MathUtils.smootherstep(progress, arcStart, 1);
      position.copy(start).lerp(end, t);
      position.x = MathUtils.lerp(start.x, end.x, arc);
      position.y = MathUtils.lerp(start.y, end.y, arc);
      position.addScaledVector(bend, 16 * arc * arc * (1 - arc) * (1 - arc));
      lookAt.copy(startTarget).lerp(target, arc);
    },
  };
}

export function tabletFactor(aspect: number) {
  const [start, end] = CONFIG.mobile.DESK.TABLET_ASPECT;
  return MathUtils.smoothstep(aspect, start, end);
}

export function mobileSpeakers(center: number, tablet: number) {
  const { offset, tabletOffset, z } = CONFIG.mobile.DESK.SPEAKERS;
  const spread = MathUtils.lerp(offset, tabletOffset, tablet);
  return [{ x: center - spread, y: 0, z }, { x: center + spread, y: 0, z }];
}

export function mobileMonitorWidth(aspect: number, focused: boolean) {
  const desk = CONFIG.mobile.DESK;
  const tablet = MathUtils.smoothstep(aspect, .48, .82);
  return focused
    ? Math.min(desk.FOCUS_WIDTH - .06 * tablet, desk.FOCUS_HEIGHT_LIMIT / aspect)
    : Math.min(desk.SCREEN_WIDTH - .075 * tablet, desk.SCREEN_HEIGHT_LIMIT / aspect);
}

export function frameMobileMonitor(camera: PerspectiveCamera, target: Vector3, screenWidth: number, focus = 0, time = 0) {
  const desk = CONFIG.mobile.DESK;
  const zoom = MathUtils.smootherstep(focus, 0, 1);
  const span = 2 * Math.tan(MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
  const width = MathUtils.lerp(mobileMonitorWidth(camera.aspect, false), mobileMonitorWidth(camera.aspect, true), zoom);
  const y = screenWidth * MathUtils.lerp(desk.SCREEN_Y, desk.FOCUS_Y, zoom);
  const z = CONFIG.workstation.PLANE_Z;
  const travel = screenWidth * (1 - zoom);
  const x = travel * desk.DRIFT_X * (Math.sin(time * .65) + .36 * Math.sin(time * 1.17));
  const lift = travel * desk.DRIFT_Y * (Math.sin(time * 1.29) + .32 * Math.sin(time * .47));
  camera.position.set(x, y + lift, z + screenWidth / (span * width));
  target.set(x * .36, y + lift * .46, z);
}
