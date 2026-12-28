import { MathUtils } from "three";
import { CORNER } from "@/config/studyCorner";
import type { CvSelection } from "@/lib/cvPreview";

const M = CORNER.motion;

export function createTurn() {
  return { left: -1, right: -1, phase: 0, speed: 0, position: 0, idle: 0 };
}

export type Turn = ReturnType<typeof createTurn>;

export function resetTurn(turn: Turn, index = -1) {
  turn.left = turn.right = index;
  turn.phase = turn.speed = 0;
}

export function resumeScroll(state: CvSelection, index: number) {
  if (state.active !== index) return;
  state.focused = false;
  state.manualAt = null;
}

export function advance(turn: Turn, selection: CvSelection, position: number, dt: number, reduced: boolean) {
  const active = selection.active;
  const manual = selection.manualAt !== null || selection.focused;
  turn.idle = manual ? M.rest : Math.abs(position - turn.position) > M.stop ? 0 : turn.idle + dt;
  turn.position = position;
  if (turn.left < 0 || reduced) {
    resetTurn(turn, active);
    return;
  }

  const settle = MathUtils.smoothstep(turn.idle, M.settle, M.rest);
  const step = Math.floor(position);
  const scrub = step + MathUtils.smoothstep(position - step, M.linger, 1 - M.linger);
  const request = MathUtils.lerp(scrub, active, settle);
  const nearer = turn.phase < .5 ? turn.left : turn.right;
  const next = request > nearer ? Math.ceil(request) : Math.floor(request);
  const different = next !== turn.left && next !== turn.right;
  if (different && (turn.phase < M.shortcut || turn.phase > 1 - M.shortcut)) {
    const residual = turn.phase < .5 ? turn.phase : turn.phase - 1;
    turn.left = Math.min(nearer, next);
    turn.right = Math.max(nearer, next);
    turn.phase = MathUtils.clamp((nearer === turn.left ? 0 : 1) + residual, 0, 1);
  }
  if (turn.left === turn.right) return;

  const goal = MathUtils.clamp((request - turn.left) / (turn.right - turn.left), 0, 1);
  const target = next === turn.left || next === turn.right ? goal : Math.round(goal);
  const rate = different || !settle ? M.scrub : M.spring;
  const distance = turn.phase - target;
  const push = (turn.speed + rate * distance) * dt;
  const damping = Math.exp(-rate * dt);
  turn.speed = (turn.speed - rate * push) * damping;
  turn.phase = MathUtils.clamp(target + (distance + push) * damping, 0, 1);
  if (Math.abs(turn.phase - target) < M.stop && (target === 0 || target === 1)) {
    resetTurn(turn, target === 0 ? turn.left : turn.right);
  }
}
