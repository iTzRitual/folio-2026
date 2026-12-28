import { MathUtils } from "three";
import { SEQUENCE } from "@/config/studySequence";
import type { CvSelection } from "@/lib/cvPreview";

const M = SEQUENCE.motion;

export function createTravel() {
  return { position: 0, target: -1, velocity: 0, phase: 0, rest: 0, arrival: 0 };
}

type Travel = ReturnType<typeof createTravel>;

export function travel(state: Travel, selection: CvSelection, progress: number, dt: number, reduced: boolean) {
  const active = selection.active;
  const manual = selection.manualAt !== null || selection.focused;
  const distance = MathUtils.clamp(progress - active, -.5, .5);
  const target = active + (manual || reduced ? 0 : distance * Math.abs(distance) * M.tug);
  if (state.target === -1 || reduced || selection.focused) {
    state.position = target;
    state.velocity = 0;
    state.arrival = reduced || selection.focused ? 1 : 0;
    state.rest = 0;
  }
  if (state.target !== active) {
    state.target = active;
    state.rest = 0;
  }
  const elapsed = Math.min(M.frame, dt);
  const k = M.speed;
  const d = state.position - target;
  const momentum = (state.velocity + k * d) * elapsed;
  const drag = Math.exp(-k * elapsed);
  state.velocity = (state.velocity - momentum * k) * drag;
  state.position = target + (d + momentum) * drag;
  if (Math.abs(state.position - target) < M.stop && Math.abs(state.velocity) < M.stop * k) {
    state.position = target;
    state.velocity = 0;
  }
  state.arrival = Math.min(1, state.arrival + elapsed / SEQUENCE.panorama.arrival);
  state.rest += elapsed;
  state.phase = MathUtils.clamp(state.velocity / M.impulse, -1, 1);
  return state;
}
