import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

const F = CONFIG.projectFlight;

interface ProjectFlight {
  focus: number;
  progress: number;
  idle: number;
  manual: boolean;
  shortcut: { from: number; to: number } | null;
}

export function createProjectFlight(): ProjectFlight {
  return { focus: -1, progress: -1, idle: 0, manual: false, shortcut: null };
}

export function projectOffset(flight: ProjectFlight, index: number) {
  const { focus, shortcut } = flight;
  if (!shortcut) return index - focus;
  if (index !== shortcut.from && index !== shortcut.to) return Infinity;
  return (index - focus) / Math.abs(shortcut.to - shortcut.from);
}

function retarget(flight: ProjectFlight, index: number) {
  const pair = flight.shortcut;
  if (pair?.to === index) return;
  if (pair?.from === index) {
    flight.shortcut = { from: pair.to, to: index };
    return;
  }
  const from = pair ? (Math.abs(projectOffset(flight, pair.to)) < .5 ? pair.to : pair.from)
    : Math.round(flight.focus);
  const remaining = projectOffset(flight, from);
  const skip = Math.abs(index - from) > 1;
  flight.shortcut = skip ? { from, to: index } : null;
  if (pair || skip) {
    const t = Math.max(0, -remaining * Math.sign(index - from));
    flight.focus = MathUtils.lerp(from, index, t);
  }
}

export function advanceProjectFlight(
  flight: ProjectFlight,
  index: number,
  progress: number,
  manual: boolean,
  instant: boolean,
  delta: number,
) {
  const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
  const direct = manual || flight.manual || flight.shortcut !== null;
  flight.manual = manual;
  flight.idle = Math.abs(progress - flight.progress) > .0001 ? 0 : flight.idle + dt;
  flight.progress = progress;

  if (index < 0 || flight.focus < 0 || instant) {
    flight.focus = index;
    flight.shortcut = null;
    return;
  }
  if (direct) retarget(flight, index);
  const step = Math.floor(progress);
  const scrub = step + MathUtils.smootherstep(progress - step, F.LINGER, 1 - F.LINGER);
  const settle = MathUtils.smootherstep(flight.idle, F.SETTLE_START, F.SETTLE_END);
  const target = direct ? index : MathUtils.lerp(scrub, index, settle);
  const rate = direct ? F.POINTER_TRAVEL_EASE : F.TRAVEL_EASE;
  if (Math.abs(flight.focus - target) < .0005) {
    flight.focus = target;
    flight.shortcut = null;
  } else {
    flight.focus = MathUtils.damp(flight.focus, target, rate, dt);
  }
}

export function projectPlayback(playing: number, index: number, flight: ProjectFlight) {
  if (index < 0 || flight.focus < 0) return -1;
  if (playing >= 0 && Math.abs(projectOffset(flight, playing)) < F.HIDE_AT) return playing;
  return Math.abs(projectOffset(flight, index)) <= 1 - F.HIDE_AT ? index : -1;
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
