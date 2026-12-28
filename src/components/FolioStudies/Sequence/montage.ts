import { MATCH } from "@/config/studySequence";

export function createCut() {
  return { from: -1, to: -1, phase: 0 };
}

type Edit = ReturnType<typeof createCut>;

export function nextCut(edit: Edit, index: number, dt: number, instant: boolean) {
  if (edit.from < 0 || instant) {
    edit.from = edit.to = index;
    edit.phase = 0;
    return;
  }
  if (edit.to === edit.from && index !== edit.from) edit.to = index;
  if (edit.to === edit.from) return;
  const skip = edit.to !== index && edit.from !== index;
  const reverse = edit.from === index || (skip && edit.phase < .5);
  edit.phase += (reverse ? -1 : 1) * dt / (skip ? MATCH.impatient : MATCH.duration);
  if (edit.phase <= 0 || edit.phase >= 1) {
    if (edit.phase >= 1) edit.from = edit.to;
    else edit.to = edit.from;
    edit.phase = 0;
  }
}

export function alignment(from: number, to: number) {
  const cue = MATCH.cuts[Math.min(from, to)];
  if (Math.abs(to - from) !== 1 || !cue) return [MATCH.first, MATCH.first] as const;
  return from < to ? cue : [cue[1], cue[0]] as const;
}
