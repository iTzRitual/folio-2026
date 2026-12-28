import { Vector4 } from "three";
import { INDEX as L } from "@/config/studyLists";
import { projectsData } from "@/data/content";

export function createListMotion() {
  return {
    heights: projectsData.map(() => 0),
    before: projectsData.map(() => 0),
    cursor: 0,
    active: -1,
    shine: 1,
    ready: false,
    band: { value: new Vector4() },
  };
}

export type ListMotion = ReturnType<typeof createListMotion>;

export function moveIndex(state: ListMotion, active: number, dt: number, instant: boolean) {
  if (active < 0) {
    state.ready = false;
    return;
  }
  const follow = instant || !state.ready ? 1 : 1 - Math.exp(-dt * L.ease);
  state.shine = instant || !state.ready ? 1 : active !== state.active ? 0
    : Math.min(1, state.shine + dt / L.point.refraction);
  state.active = active;
  const settle = 1 - (state.heights[active] + (1 - state.heights[active]) * follow) < L.snap;
  let before = 0;
  let cursor = 0;
  for (let i = 0; i < state.heights.length; i++) {
    const target = Number(i === active);
    const value = settle ? target : state.heights[i] + (target - state.heights[i]) * follow;
    state.before[i] = before;
    state.heights[i] = value;
    before += value;
    cursor += value * i;
  }
  state.cursor = cursor;
  state.ready = true;
}
