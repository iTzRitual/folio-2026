import { MathUtils, type Camera, type Matrix4, type Mesh, type Vector3, type Vector4 } from "three";
import { IMPRINT } from "@/config/studyImprint";

export function projectImprint(paper: Vector4, projection: Matrix4, height: number, t: number) {
  const e = projection.elements;
  const unit = e[15] * height;
  paper.set(e[12] / unit, e[13] / unit, e[0] / unit, e[1] / unit);
  const alpha = 1 - MathUtils.smoothstep(t, ...IMPRINT.transfer);
  if (alpha === 1) return "";
  const ink = `rgb(0 0 0 / ${alpha})`;
  return `linear-gradient(${ink}, ${ink})`;
}

export function projectLine(
  target: Vector4, title: Mesh & { fontSize: number }, camera: Camera, point: Vector3, aspect: number,
) {
  point.setFromMatrixPosition(title.matrixWorld).project(camera);
  target.x = (.5 + .5 * point.x) * aspect;
  target.y = .5 - .5 * point.y;
  point.set(0, title.fontSize, 0).applyMatrix4(title.matrixWorld).project(camera);
  target.z = target.y - (.5 - .5 * point.y);
}
