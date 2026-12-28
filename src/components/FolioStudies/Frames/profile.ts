import { MathUtils } from "three";
import { closeProfile as C } from "@/config/studyFrames";
import { PROJECTION } from "@/config/studyProjection";

export function createProfileFit() {
  return { span: 0, left: 0, center: 0, depth: 0 };
}

export function fitProfile(fit: ReturnType<typeof createProfileFit>, room: number, focus: number, x: number, column: number) {
  const approach = C.advance - C.settle * focus;
  const apparent = C.scale / (1 - approach);
  const right = room * (1 - PROJECTION.head.x - C.margin);
  const center = Math.min(C.center + C.parallax * x, right - apparent * C.extent);
  const end = center - apparent * C.toEdge;
  const start = room * (column + C.gutter - PROJECTION.head.x);
  const span = Math.min(end - start, MathUtils.lerp(C.width, C.inspect, focus));
  fit.span = span;
  fit.left = end - span / 2;
  fit.center = center;
  fit.depth = approach;
}
