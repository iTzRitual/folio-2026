import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

const F = CONFIG.projectFlight;

export function createProjectFlight() {
  return { focus: -1, progress: -1, idle: 0 };
}

type Flight = ReturnType<typeof createProjectFlight>;

export function advanceProjectFlight(
  flight: Flight,
  index: number,
  progress: number,
  manual: boolean,
  reduced: boolean,
  delta: number,
) {
  const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
  const step = Math.floor(progress);
  const scrub = step + MathUtils.smootherstep(progress - step, F.LINGER, 1 - F.LINGER);
  flight.idle = Math.abs(progress - flight.progress) > .0001 ? 0 : flight.idle + dt;
  flight.progress = progress;
  const settle = MathUtils.smootherstep(flight.idle, F.SETTLE_START, F.SETTLE_END);
  const target = manual ? index : MathUtils.lerp(scrub, index, settle);

  if (index < 0 || flight.focus < 0 || reduced) flight.focus = index;
  else if (Math.abs(flight.focus - target) < .0005) flight.focus = target;
  else flight.focus = MathUtils.damp(flight.focus, target, F.TRAVEL_EASE, dt);
}

export function projectPlayback(playing: number, index: number, focus: number) {
  if (index < 0 || focus < 0) return -1;
  if (playing >= 0 && Math.abs(playing - focus) < F.HIDE_AT) return playing;
  return Math.abs(index - focus) <= 1 - F.HIDE_AT ? index : -1;
}

export function projectPose(offset: number, x: number, y: number, compact: boolean, still: boolean) {
  const amount = still ? 0 : 1;
  const turn = offset * F.TURN * amount;
  const arc = Math.sin(offset * Math.PI) ** 2 * amount;
  const past = MathUtils.smootherstep(Math.abs(offset), .44, F.HIDE_AT);
  const retreat = MathUtils.lerp(arc, 1, past) * amount;
  const lean = amount * (compact ? .64 : 1) * (1 - arc * .35);
  const yaw = (F.YAW + x * F.POINTER_YAW) * lean;
  const pitch = (F.PITCH - y * F.POINTER_PITCH) * lean;
  return {
    x: F.RADIUS * Math.sin(turn) + yaw * .19,
    y: -offset * F.RISE * (compact ? F.COMPACT_RISE : 1) * amount,
    z: F.RADIUS * (Math.cos(turn) - 1) - F.PULLBACK * retreat * (1 + .52 * (1 - retreat)) * (compact ? F.COMPACT_PULLBACK : 1),
    yaw: turn + yaw,
    pitch: pitch - offset * arc * .12,
    roll: F.ROLL * lean + F.BANK * arc * offset,
    opacity: still ? Number(offset === 0) : 1 - MathUtils.smoothstep(Math.abs(offset), F.HIDE_FROM, F.HIDE_AT),
  };
}

export function projectLinkTransform(pose: ReturnType<typeof projectPose>, width: number, distance: number) {
  const { x, y, z, yaw, pitch, roll } = pose;
  return `perspective(${distance}px) translate3d(${x * width}px,${-y * width}px,${z * width}px) rotateY(${yaw}rad) rotateX(${-pitch}rad) rotateZ(${-roll}rad)`;
}
