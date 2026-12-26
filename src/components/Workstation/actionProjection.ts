import { Box3, Matrix4, Mesh, Vector3, type Camera, type Object3D } from "three";

const byX = (a: Vector3, b: Vector3) => a.x - b.x || a.y - b.y;
const cross = (a: Vector3, b: Vector3, p: Vector3) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

export function actionProjection(name: string, ...parts: string[]) {
  const bounds = new Box3();
  const projection = new Matrix4();
  const previous = new Matrix4();
  const corners = Array.from({ length: 8 }, () => new Vector3());
  const hull: Vector3[] = [];
  let mesh: Mesh | null = null;
  let transform = "", clipPath = "";
  let previousWidth = 0, previousHeight = 0;
  let visible = false;

  function project(room: Object3D, camera: Camera, width: number, height: number) {
    if (!mesh?.parent) {
      const object = room.getObjectByName(name)?.getObjectByProperty("isMesh", true);
      if (!(object instanceof Mesh)) return false;
      mesh = object;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (!mesh.geometry.boundingBox) return false;
      bounds.copy(mesh.geometry.boundingBox);
      mesh.updateWorldMatrix(true, false);
      for (const part of parts) {
        const other = room.getObjectByName(part)?.getObjectByProperty("isMesh", true);
        if (!(other instanceof Mesh)) continue;
        if (!other.geometry.boundingBox) other.geometry.computeBoundingBox();
        if (!other.geometry.boundingBox) continue;
        other.updateWorldMatrix(true, false);
        projection.copy(mesh.matrixWorld).invert().multiply(other.matrixWorld);
        bounds.union(other.geometry.boundingBox.clone().applyMatrix4(projection));
      }
    }
    mesh.updateWorldMatrix(true, false);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    if (previousWidth === width && previousHeight === height && projection.equals(previous)) return visible;
    previous.copy(projection);
    previousWidth = width;
    previousHeight = height;
    visible = false;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let i = 0; i < corners.length; i++) {
      const point = corners[i].set(
        i & 1 ? bounds.max.x : bounds.min.x,
        i & 2 ? bounds.max.y : bounds.min.y,
        i & 4 ? bounds.max.z : bounds.min.z,
      ).applyMatrix4(projection);
      if (point.z > 1 || point.z < -1) return false;
      point.x = (1 + point.x) * width / 2;
      point.y = (1 - point.y) * height / 2;
      left = Math.min(left, point.x);
      top = Math.min(top, point.y);
      right = Math.max(right, point.x);
      bottom = Math.max(bottom, point.y);
    }
    if (right <= 0 || left >= width || bottom <= 0 || top >= height || right <= left || bottom <= top) return false;
    corners.sort(byX);
    hull.length = 0;
    for (const step of [1, -1]) {
      const base = hull.length;
      for (let i = step > 0 ? 0 : 7; i >= 0 && i < 8; i += step) {
        const p = corners[i];
        while (hull.length >= base + 2 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
        hull.push(p);
      }
      hull.pop();
    }
    const sx = (right - left) / 100, sy = (bottom - top) / 100;
    transform = "matrix(" + [sx, 0, 0, sy, left, top].join(",") + ")";
    clipPath = "polygon(" + hull.map(p =>
      ((p.x - left) / sx).toFixed(2) + "% " + ((p.y - top) / sy).toFixed(2) + "%"
    ).join(",") + ")";
    visible = true;
    return true;
  }

  let previousButton: HTMLButtonElement | null = null;
  let applied = "";
  return {
    project,
    place(button: HTMLButtonElement | null, enabled: boolean) {
      if (!button) return;
      const hidden = !enabled || !visible;
      if (button.hidden !== hidden) button.hidden = hidden;
      if (hidden || (button === previousButton && applied === transform)) return;
      button.style.transform = transform;
      button.style.clipPath = clipPath;
      previousButton = button;
      applied = transform;
    },
    contains(x: number, y: number) {
      const point = new Vector3(x, y, 0);
      return visible && hull.every((a, i) => cross(a, hull[(i + 1) % hull.length], point) >= 0);
    },
  };
}
