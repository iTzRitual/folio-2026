import { PROJECTION } from "@/config/studyProjection";

const { crossingPerSecond, settle, deadline } = PROJECTION.pointer;

export function filmIntent() {
  let shown = -1;
  let requested = -1;
  let lastY = 0;
  let elapsed = 0;
  let quiet = 0;

  return (index: number, y: number, dt: number, hovering: boolean) => {
    const crossing = Math.abs(y - lastY) > dt * crossingPerSecond;
    lastY = y;
    quiet = crossing ? 0 : quiet + dt;
    elapsed = requested === index ? elapsed + dt : 0;
    requested = index;
    if (!hovering || shown < 0 || quiet >= settle || elapsed >= deadline) shown = index;
    return shown;
  };
}
