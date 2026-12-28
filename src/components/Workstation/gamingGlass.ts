import { Matrix4, Vector4, type Vector2, type Camera, type Mesh } from "three";
import { CONFIG } from "@/config/constants";
import type { DisplayMesh } from "@/games/null/api";

export function projectGlass(glass: Mesh, camera: Camera, width: number, height: number, scale: Vector2) {
  const { geometry } = glass;
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const indices = geometry.getIndex()?.array;
  if (!(indices instanceof Uint16Array || indices instanceof Uint32Array)) return;
  const transform = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(glass.matrixWorld);
  const clip = new Vector4();
  const vertices = new Float32Array(position.count * 5);
  let left = width, right = 0, top = height, bottom = 0;
  for (let i = 0; i < position.count; i++) {
    clip.set(position.getX(i), position.getY(i), position.getZ(i), 1).applyMatrix4(transform);
    const x = (1 + clip.x / clip.w) * width / 2;
    const y = (1 - clip.y / clip.w) * height / 2;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    vertices[i * 5] = x;
    vertices[i * 5 + 1] = y;
    vertices[i * 5 + 2] = clip.w;
    vertices[i * 5 + 3] = (uv.getX(i) - .5) / scale.x + .5;
    vertices[i * 5 + 4] = (.5 - uv.getY(i)) / scale.y + .5;
  }
  left = Math.floor(left);
  top = Math.floor(top);
  const w = Math.ceil(right) - left;
  const h = Math.ceil(bottom) - top;
  if (w < 1 || h < 1) return;
  for (let i = 0; i < vertices.length; i += 5) {
    vertices[i] = ((vertices[i] - left) * 2 / w - 1) * vertices[i + 2];
    vertices[i + 1] = (1 - (vertices[i + 1] - top) * 2 / h) * vertices[i + 2];
  }

  const mesh: DisplayMesh = { vertices, indices, map: pointerMap(vertices, indices) };
  return { mesh, left, top, width: w, height: h };
}

function pointerMap(vertices: Float32Array, indices: DisplayMesh["indices"]): DisplayMesh["map"] {
  const rows: number[][] = Array.from({ length: CONFIG.workstation.CRT_SCREEN_RINGS }, () => []);
  const row = (y: number) => Math.min(rows.length - 1, Math.max(0, Math.floor(y * rows.length)));
  const vertexRows = new Uint16Array(vertices.length / 5);
  for (let i = 0; i < vertices.length; i += 5) vertexRows[i / 5] = row(.5 - .5 * vertices[i + 1] / vertices[i + 2]);
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertexRows[indices[i]], b = vertexRows[indices[i + 1]], c = vertexRows[indices[i + 2]];
    const last = Math.max(a, b, c);
    for (let r = Math.min(a, b, c); r <= last; r++) rows[r].push(i);
  }
  return (x, y) => {
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    const px = x * 2 - 1, py = 1 - y * 2;
    for (const i of rows[row(y)]) {
      const a = indices[i] * 5, b = indices[i + 1] * 5, c = indices[i + 2] * 5;
      const ax = vertices[a] - px * vertices[a + 2], ay = vertices[a + 1] - py * vertices[a + 2];
      const bx = vertices[b] - px * vertices[b + 2], by = vertices[b + 1] - py * vertices[b + 2];
      const wc = ax * by - ay * bx;
      if (wc < 0) continue;
      const cx = vertices[c] - px * vertices[c + 2], cy = vertices[c + 1] - py * vertices[c + 2];
      const wa = bx * cy - by * cx;
      const wb = cx * ay - cy * ax;
      if (wa < 0 || wb < 0) continue;
      const area = wa + wb + wc;
      if (!area) continue;
      const u = (wa * vertices[a + 3] + wb * vertices[b + 3] + wc * vertices[c + 3]) / area;
      const v = (wa * vertices[a + 4] + wb * vertices[b + 4] + wc * vertices[c + 4]) / area;
      return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { x: u, y: v } : null;
    }
    return null;
  };
}
