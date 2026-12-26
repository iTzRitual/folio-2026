import { Matrix4, type Camera, type Group, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import type { DetailsLayout } from "./detailsLayout";

const S = CONFIG.readingSpiral;
const distance = CONFIG.scene.CAMERA_REST_Z - CONFIG.scene.DETAILS_GROUP_Z;

export function spiralPhase(
  progress: number,
  scroll: number,
  layout: DetailsLayout,
  height: number,
) {
  const { projects, bio } = layout.sections;
  const start = projects.headingY;
  const end = layout.projectStage ? start + layout.projectStage.travel : projects.bottomY;
  const finish = bio.headingY;
  if (progress < 1) return -S.ENTRY_ANGLE * (1 - progress) ** 1.5;
  if (scroll >= finish || (scroll >= start && scroll <= end)) return 0;
  const before = scroll < start;
  const span = before ? start : finish - end;
  const turn = Math.max(1, Math.round(span / (height * S.TURN_LENGTH)));
  const t = (before ? scroll : scroll - end) / span;
  const ramp = S.EASE;
  const edge = Math.min(t, 1 - t);
  const phase = (edge < ramp ? edge * edge / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
  return (t < .5 ? phase : 1 - phase) * turn * Math.PI * 2;
}

export function positionReadingSpiral(group: Group, angle: number, width: number, height: number) {
  const swing = Math.sin(angle);
  const arc = width < height ? S.NARROW_ARC : S.WIDE_ARC;
  const yaw = Math.min(S.MAX_YAW, distance * S.DEPTH_SKEW / width) * swing;
  group.position.set(
    width * arc * swing,
    0,
    -distance * S.DEPTH * (1 - Math.cos(angle)),
  );
  group.rotation.set(0, yaw, -S.ROLL * swing, "YXZ");
}

export function sheetProjection(unit: number) {
  const projection = new Matrix4();
  const previous = new Matrix4();
  let applied: HTMLElement | null = null;

  return (object: Object3D, camera: Camera, size: { width: number; height: number }, node: HTMLElement | null) => {
    const w = size.width / 2;
    const h = size.height / 2;
    projection.set(w, 0, 0, w, 0, -h, 0, h, 0, 0, 1, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(object.matrixWorld);
    const e = projection.elements;
    if (e[15] <= 0) return [-size.width, -size.height];
    const x = e[12] / e[15], y = e[13] / e[15];
    if (node && (node !== applied || !previous.equals(projection))) {
      applied = node;
      previous.copy(projection);
      const scale = unit / e[15];
      node.style.transform = "matrix3d(" + [
        (e[0] - x * e[3]) * scale, (e[1] - y * e[3]) * scale, 0, e[3] * scale,
        (x * e[7] - e[4]) * scale, (y * e[7] - e[5]) * scale, 0, -e[7] * scale,
        0, 0, 1, 0,
        0, 0, 0, 1,
      ].join(",") + ")";
    }
    return [x, y];
  };
}
