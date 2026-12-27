import { CONFIG } from "@/config/constants";
import type { DetailsLayout } from "./detailsLayout";

const C = CONFIG.cvProjects;

export function cvLead(stage: DetailsLayout["projectStage"], height: number) {
  return height * C.READING_LINE - stage.topInset - stage.first;
}

export function fitCvFilm(
  stage: DetailsLayout["projectStage"],
  natural: number,
  height: number,
  fold: number,
  bottom: number,
) {
  const margin = stage.fontSize * C.FOLD_GAP_EM;
  const earliest = Math.max(-stage.first, fold + margin);
  const latest = Math.min(stage.previewEnd ?? stage.block, bottom - margin) - height;
  const room = latest - earliest;
  const top = Math.max(earliest, Math.min(latest, natural));
  return { top, room };
}

interface CvSignal {
  visible: boolean;
  elapsed: number;
  swap: number;
  reveal: number;
  start: number;
  index: number;
  video: boolean;
}

export function cvSignal(): CvSignal {
  return {
    visible: false,
    elapsed: C.EXIT_SECONDS,
    swap: C.SWITCH_SECONDS,
    reveal: 0,
    start: 0,
    index: -1,
    video: false,
  };
}

const progress = (seconds: number, duration: number) => Math.min(1, seconds / duration);
const steps = (t: number, count: number) => Math.min(1, Math.floor(t * (count + 1)) / count);

export function advanceCvSignal(
  state: CvSignal,
  index: number,
  video: boolean,
  roomEm: number,
  dt: number,
  reduced: boolean,
) {
  const enabled = index >= 0 && roomEm >= (state.visible ? 0 : C.REENTRY_GAP_EM);
  const changed = enabled !== state.visible;
  if (changed) state.start = state.reveal;
  state.elapsed = changed ? 0 : state.elapsed + dt;
  state.swap = enabled && (state.index !== index || video && !state.video) ? 0 : state.swap + dt;
  state.visible = enabled;
  state.index = index;
  state.video = video;
  if (reduced || roomEm < -1) {
    state.reveal = Number(enabled);
    state.start = state.reveal;
    return { scale: 1, reveal: state.reveal, glitch: 0 };
  }
  if (!enabled) {
    const exit = progress(state.elapsed, C.EXIT_SECONDS);
    state.reveal = state.start * (1 - steps(exit, 4));
    return {
      scale: 1 - (1 - C.EXIT_SCALE) * exit ** 3,
      reveal: state.reveal,
      glitch: progress(state.elapsed, C.EXIT_GLITCH_SECONDS) ** 3,
    };
  }
  const scale = progress(state.elapsed, C.SCALE_SECONDS) - 1;
  state.reveal = state.start + (1 - state.start) * steps(progress(state.elapsed, C.REVEAL_SECONDS), 5);
  return {
    scale: 1 + (1 - state.start) * (1 - C.SCALE_FROM) * scale ** 2 * (3 * scale + 2),
    reveal: state.reveal,
    glitch: Math.max(1 - progress(state.elapsed, C.ENTER_SECONDS), 1 - progress(state.swap, C.SWITCH_SECONDS)) ** 3,
  };
}

export function createCvSelection() {
  return {
    active: -1,
    candidate: -1,
    elapsed: 0,
    position: 0,
    manualAt: null as number | null,
    focused: false,
  };
}

export type CvSelection = ReturnType<typeof createCvSelection>;

function select(state: CvSelection, index: number) {
  state.candidate = index;
  state.elapsed = 0;
  state.active = index;
  return index;
}

export function pointAtProject(state: CvSelection, index: number, keyboard: boolean) {
  state.manualAt = state.position;
  state.focused = keyboard;
  return select(state, index);
}

export function releaseProjectFocus(state: CvSelection) {
  if (state.focused) state.manualAt = state.position;
  state.focused = false;
}

export function advanceCvSelection(state: CvSelection, position: number, count: number, dt: number) {
  state.position = position;
  if (state.focused) return state.active;
  if (state.manualAt !== null) {
    if (Math.abs(position - state.manualAt) < C.RESUME_AFTER_ROWS) return state.active;
    state.manualAt = null;
  }
  const nearest = Math.min(count - 1, Math.max(0, Math.round(position)));
  if (state.active < 0) return select(state, nearest);
  const target = Math.abs(position - state.active) < .5 + CONFIG.detailsLayout.PROJECT_CHANGE_MARGIN
    ? state.active : nearest;
  if (target !== state.candidate) {
    state.candidate = target;
    state.elapsed = 0;
  }
  if (state.active === target) return target;
  state.elapsed += Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA);
  return state.elapsed >= C.SETTLE ? select(state, target) : state.active;
}
