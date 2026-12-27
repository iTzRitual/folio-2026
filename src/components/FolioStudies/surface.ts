import { Euler, Vector3, type BufferGeometry } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function polishedSurface(source: BufferGeometry, x: number, y: number, z: number, pose: Euler) {
  const shape = mergeVertices(source.clone().deleteAttribute("normal"), 0.00001);
  shape.computeVertexNormals();
  const triangles = shape.index!.array;
  const normal = shape.attributes.normal;
  const mixed = new Float32Array(normal.count * 3);
  const average = new Vector3();
  const original = new Vector3();
  for (let pass = 0; pass < 3; pass++) {
    mixed.fill(0);
    for (let i = 0; i < triangles.length; i++) {
      const current = triangles[i] * 3;
      const next = triangles[i % 3 === 2 ? i - 2 : i + 1] * 3;
      mixed[current] += normal.array[next];
      mixed[current + 1] += normal.array[next + 1];
      mixed[current + 2] += normal.array[next + 2];
    }
    for (let i = 0; i < normal.count; i++) {
      average.fromArray(mixed, i * 3).normalize();
      original.fromBufferAttribute(normal, i).lerp(average, .58).normalize();
      normal.setXYZ(i, original.x, original.y, original.z);
    }
  }
  const base = new Euler(x, y, z);
  const position = shape.attributes.position;
  const point = new Vector3();
  let bottom = Infinity;
  let top = -Infinity;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyEuler(base).applyEuler(pose);
    bottom = Math.min(bottom, point.y);
    top = Math.max(top, point.y);
  }
  return { shape, height: top - bottom, center: (bottom + top) / 2 };
}
