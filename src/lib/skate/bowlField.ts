import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import type { Point, Profile, TerrainField } from "./course";
import { apronEnd, H, X, Z } from "./klodzkoPlan";
import { deckHeight } from "./alamosa";
import { bowlMesh } from "./bowlMesh";

let cached: TerrainField | undefined;

export function bowlField(): TerrainField {
  if (cached) return cached;
  const { positions, triangles, pipeEdges } = bowlMesh();
  const pitch = H(bowl.cell), left = X(bowl.left), back = Z(bowl.back), rim = H(bowl.deck);
  const width = Math.ceil((apronEnd - left) / pitch) + 1;
  const height = Math.ceil(H(bowl.front - bowl.back) / pitch) + 1;
  const cells = Array.from({ length: width * height }, (): number[] => []);
  const column = (x: number) => Math.max(0, Math.floor((x - left) / pitch));
  const row = (z: number) => Math.max(0, Math.floor((z - back) / pitch));
  const data = new Float64Array(triangles.length * 2);
  const normals = new Float64Array(positions.length * 3);
  for (let i = 0; i < triangles.length; i += 3) {
    const a = positions[triangles[i]], b = positions[triangles[i + 1]], c = positions[triangles[i + 2]];
    if (a.y === rim && b.y === rim && c.y === rim) continue;
    const ax = b.x - a.x, az = b.z - a.z, bx = c.x - a.x, bz = c.z - a.z;
    const inv = 1 / (ax * bz - az * bx);
    const j = i * 2;
    data[j] = bz * inv;
    data[j + 1] = -bx * inv;
    data[j + 2] = -az * inv;
    data[j + 3] = ax * inv;
    data[j + 4] = ((b.y - a.y) * bz - (c.y - a.y) * az) * inv;
    data[j + 5] = ((c.y - a.y) * ax - (b.y - a.y) * bx) * inv;
    const weight = 1 / Math.hypot(1, data[j + 4], data[j + 5]);
    for (let k = i; k < i + 3; k++) {
      const start = triangles[k] * 3;
      normals[start] += data[j + 4] * weight;
      normals[start + 1] += weight;
      normals[start + 2] += data[j + 5] * weight;
    }
    const right = column(Math.max(a.x, b.x, c.x)), front = row(Math.max(a.z, b.z, c.z));
    for (let z = row(Math.min(a.z, b.z, c.z)); z <= front; z++) {
      for (let x = column(Math.min(a.x, b.x, c.x)); x <= right; x++) cells[x + z * width].push(i);
    }
  }

  function find(x: number, z: number) {
    const bin = cells[column(x) + row(z) * width];
    if (!bin) return -1;
    for (let k = 0; k < bin.length; k++) {
      const i = bin[k], j = 2 * i;
      const a = positions[triangles[i]];
      const dx = x - a.x, dz = z - a.z;
      const u = data[j] * dx + data[j + 1] * dz;
      if (u < -1e-8 || u > 1 + 1e-8) continue;
      const v = data[j + 2] * dx + data[j + 3] * dz;
      if (v >= -1e-8 && u + v <= 1 + 1e-8) return i;
    }
    return -1;
  }

  function value(x: number, z: number, i = find(x, z)) {
    if (i < 0) return H(deckHeight(x, z));
    const a = positions[triangles[i]];
    return a.y + (x - a.x) * data[2 * i + 4] + (z - a.z) * data[2 * i + 5];
  }

  function sample(x: number, z: number) {
    const i = find(x, z);
    if (i < 0) return { u: 0, dx: 1, dz: 0, slope: 0, height: value(x, z, i) };
    const a = positions[triangles[i]], j = 2 * i;
    const u = data[j] * (x - a.x) + data[j + 1] * (z - a.z);
    const v = data[j + 2] * (x - a.x) + data[j + 3] * (z - a.z);
    const start = 3 * triangles[i], mid = 3 * triangles[i + 1], end = 3 * triangles[i + 2];
    function normal(axis: number) {
      return (1 - u - v) * normals[start + axis] + u * normals[mid + axis] + v * normals[end + axis];
    }
    const divisor = normal(1);
    const sx = normal(0) / divisor, sz = normal(2) / divisor;
    const slope = Math.hypot(sx, sz);
    return { u: 0, dx: slope ? sx / slope : 1, dz: slope ? sz / slope : 0, slope, height: value(x, z, i) };
  }

  const span = H(.78);
  const flat: Profile = [[-span, rim], [span, rim]];
  function profile(x: number, z: number): Profile {
    const { dx, dz, height, slope } = sample(x, z);
    if (!slope && height === rim) return flat;
    const unit = H(1) / Math.hypot(1, slope);
    const step = (slope < .5 ? .115 : .032) * unit;
    const path: Point[] = [[-step, height - step * slope], [step, height + step * slope]];
    for (const distance of [.096, .18, .32, .5, .78]) {
      const s = distance * unit;
      if (s <= step) continue;
      path.unshift([-s, value(x - s * dx, z - s * dz)]);
      path.push([s, value(x + s * dx, z + s * dz)]);
    }
    return path;
  }
  return cached = { positions, triangles, pipeEdges, sample, profile, height: value };
}
