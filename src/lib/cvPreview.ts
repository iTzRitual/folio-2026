import { CONFIG } from "@/config/constants";
import type { DetailsLayout } from "./detailsLayout";

const C = CONFIG.cvProjects;

export function cvLead(stage: DetailsLayout["projectStage"], height: number) {
  return height * C.READING_LINE - stage.topInset - stage.first;
}

export function cvFilmTop(
  stage: DetailsLayout["projectStage"],
  natural: number,
  height: number,
  fold: number,
  bottom: number,
) {
  const margin = stage.fontSize * C.FOLD_GAP_EM;
  const last = (stage.previewEnd ?? stage.block) - height;
  const earliest = Math.min(last, Math.max(-stage.first, fold + margin));
  const latest = Math.max(earliest, Math.min(last, bottom - margin - height));
  return Math.max(earliest, Math.min(latest, natural));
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
