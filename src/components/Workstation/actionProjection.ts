import { Matrix4, Mesh, Vector3, type Camera, type Object3D } from "three";

const byX = (a: Vector3, b: Vector3) => a.x - b.x || a.y - b.y;
const cross = (a: Vector3, b: Vector3, p: Vector3) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

export function actionProjection(name: string, ...parts: string[]) {
  return projectParts([name, ...parts]);
}

export function projectParts(parts: readonly string[], surface: "volume" | "minX" = "volume") {
  const name = parts[0];
  const sources: Vector3[] = [];
  const projection = new Matrix4();
  const previous = new Matrix4();
  const anchor = { x: 0, y: 0, width: 0, height: 0 };
  const corners: Vector3[] = [];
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
      sources.length = corners.length = 0;
      mesh.updateWorldMatrix(true, false);
      for (const part of parts) {
        const other = part === name ? mesh : room.getObjectByName(part)?.getObjectByProperty("isMesh", true);
        if (!(other instanceof Mesh)) continue;
        if (!other.geometry.boundingBox) other.geometry.computeBoundingBox();
        const bounds = other.geometry.boundingBox;
        if (!bounds) continue;
        other.updateWorldMatrix(true, false);
        projection.copy(mesh.matrixWorld).invert().multiply(other.matrixWorld);
        for (let i = 0; i < 8; i += surface === "minX" ? 2 : 1) {
          sources.push(new Vector3(
            i & 1 ? bounds.max.x : bounds.min.x,
            i & 2 ? bounds.max.y : bounds.min.y,
            i & 4 ? bounds.max.z : bounds.min.z,
          ).applyMatrix4(projection));
          corners.push(new Vector3());
        }
      }
      previousWidth = 0;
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
      const point = corners[i].copy(sources[i]).applyMatrix4(projection);
      if (point.z > 1 || point.z < -1) return false;
      point.x = (1 + point.x) * width / 2;
      point.y = (1 - point.y) * height / 2;
      left = Math.min(left, point.x);
      top = Math.min(top, point.y);
      right = Math.max(right, point.x);
      bottom = Math.max(bottom, point.y);
    }
    if (right <= 0 || left >= width || bottom <= 0 || top >= height || right <= left || bottom <= top) return false;
    anchor.x = (left + right) / (2 * width);
    anchor.y = (top + bottom) / (2 * height);
    anchor.width = (right - left) / width;
    anchor.height = (bottom - top) / height;
    corners.sort(byX);
    hull.length = 0;
    for (const step of [1, -1]) {
      const base = hull.length;
      for (let i = step > 0 ? 0 : corners.length - 1; i >= 0 && i < corners.length; i += step) {
        const p = corners[i];
        while (hull.length >= base + 2 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
        hull.push(p);
      }
      hull.pop();
    }
    left = Math.max(0, left);
    top = Math.max(0, top);
    const sx = (Math.min(width, right) - left) / 100;
    const sy = (Math.min(height, bottom) - top) / 100;
    transform = "matrix(" + [sx, 0, 0, sy, left, top].join(",") + ")";
    clipPath = "polygon(" + hull.map(p =>
      ((p.x - left) / sx).toFixed(2) + "% " + ((p.y - top) / sy).toFixed(2) + "%"
    ).join(",") + ")";
    visible = true;
    return true;
  }

  let previousButton: HTMLButtonElement | null = null;
  let applied = "", appliedClip = "";
  return {
    anchor,
    project,
    place(button: HTMLButtonElement | null, enabled: boolean) {
      if (!button) return;
      const hidden = !enabled || !visible;
      if (button.hidden !== hidden) button.hidden = hidden;
      if (hidden || (button === previousButton && applied === transform && appliedClip === clipPath)) return;
      button.style.transform = transform;
      button.style.clipPath = clipPath;
      previousButton = button;
      applied = transform;
      appliedClip = clipPath;
    },
    contains(x: number, y: number) {
      const point = new Vector3(x, y, 0);
      return visible && hull.every((a, i) => cross(a, hull[(i + 1) % hull.length], point) >= 0);
    },
  };
}
