import { SKATE_COLLISION as tuning } from "@/config/skateCollision";
import { SKATE } from "@/config/skate";
import { contains, rampHeight, rampSample, type Ramp, type TerrainField } from "./course";
import type { BoardHull } from "./hull";
import { groundAt, type Surface, type Wall } from "./terrain";
import type { SkateBoard } from "./ride";

const { skin, step, clearance } = tuning;
type Position = { x: number; y: number; z: number };

export function sweptLanding(ramps: Ramp[], b: SkateBoard, x: number, y: number, z: number) {
  const ceiling = Math.max(y, b.y) + step;
  const floor = groundAt(ramps, b.x, b.z);
  if (floor <= ceiling && (floor <= b.y || floor <= b.ground ||
    !ramps.some(ramp => ramp.field && contains(ramp, b.x, b.z)))) return floor;
  const dx = b.x - x, dy = b.y - y, dz = b.z - z;
  let low = 0, high = 1, hit = floor;
  for (let i = 0; i < 10; i++) {
    const t = (high + low) / 2;
    const h = groundAt(ramps, x + dx * t, z + dz * t);
    if (h < y + dy * t) low = t;
    else {
      high = t;
      hit = h;
    }
  }
  if (hit > y + dy * high + step) return groundAt(ramps, b.x, b.z, ceiling);
  b.x = x + dx * high;
  b.z = z + dz * high;
  b.y = hit;
  return hit;
}

function deflect(b: SkateBoard, hull: BoardHull, previous: Position, faces: Wall[]) {
  const { support: p } = b;
  let push = Infinity, nx = 0, nz = 0;
  for (const w of faces) {
    if (p.x + hull.maxX < w.left - skin || p.x + hull.minX > w.right + skin ||
        p.z + hull.maxZ < w.back - skin || p.z + hull.minZ > w.front + skin) continue;
    const { x, z, y, dx, dz, slope, length } = w;
    const outside = (previous.z - z) * dx - (previous.x - x) * dz;
    const approach = (b.x - previous.x) * dz - (b.z - previous.z) * dx;
    if (outside < -skin || approach < -1e-9) continue;
    const along = (b.x - x) * dx + (b.z - z) * dz;
    const center = Math.max(0, Math.min(length, along));
    if (Math.max(previous.y, b.y) + step >= y + slope * center) continue;
    let penetration = along === center ? approach - outside + skin : 0;
    for (let i = 0; i < hull.points.length; i += 3) {
      const sx = p.x + hull.points[i] - x, sz = p.z + hull.points[i + 2] - z;
      const t = sx * dx + sz * dz;
      if (t < -skin || t > length + skin || p.y + hull.points[i + 1] + clearance >= y + t * slope) continue;
      penetration = Math.max(penetration, sx * dz - sz * dx + skin);
    }
    if (penetration > 1e-9 && penetration < push) {
      push = Math.min(penetration, approach + tuning.seam);
      nx = -dz;
      nz = dx;
    }
  }
  if (push === Infinity) return false;
  p.x += push * nx;
  p.z += push * nz;
  b.x += push * nx;
  b.z += push * nz;
  const into = Math.min(0, b.vx * nx + b.vz * nz);
  b.vx -= nx * into;
  b.vz -= nz * into;
  return true;
}

function nearestBoundary(ring: Surface["ring"], x: number, z: number, hull: BoardHull) {
  let distance = Infinity, nx = 0, nz = 0, offset = 0, reach = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
    if (len < 1e-14) continue;
    const u = x - a.x, v = z - a.z;
    if (v * dx - u * dz < 0) continue;
    const t = Math.max(0, Math.min(1, (u * dx + v * dz) / len));
    const squared = (u - t * dx) ** 2 + (v - t * dz) ** 2;
    if (squared > distance + 1e-12) continue;
    const height = ((u + (dz > 0 ? hull.maxX : hull.minX)) * dz -
      (v + (dx > 0 ? hull.minZ : hull.maxZ)) * dx) / Math.sqrt(len);
    if (height <= 0 || (squared >= distance - 1e-12 && height >= reach)) continue;
    reach = height;
    distance = squared;
    nx = -dz / Math.sqrt(len);
    nz = dx / Math.sqrt(len);
    offset = a.x * nx + a.z * nz;
  }
  if (distance < Infinity) return { nx, nz, offset };
}

function fieldWall(field: TerrainField, p: Position, x: number, y: number, z: number) {
  const ux = p.x - x, uz = p.z - z;
  const span = Math.hypot(ux, uz);
  let low = 0, high = 1;
  while ((high - low) * span > clearance) {
    const t = (low + high) / 2;
    if (field.height(x + t * ux, z + t * uz) > y) low = t;
    else high = t;
  }
  const { dx, dz, slope } = field.sample(x + high * ux, z + high * uz);
  return { dx, dz, slope, distance: -high * (ux * dx + uz * dz) };
}

export function resolveTerrain(surfaces: Surface[], b: SkateBoard, hull: BoardHull, previous: Position, first: boolean) {
  const { support: p } = b;
  let moved = false;
  for (const { ramp, height, faces, ring } of surfaces) {
    if (ramp.base[0] && b.y < ramp.base[0]) continue;
    if (p.y + hull.low >= height || p.x + hull.maxX < ramp.left - skin || p.x + hull.minX > ramp.right + skin ||
        p.z + hull.maxZ < ramp.back - skin || p.z + hull.minZ > ramp.front + skin) continue;
    const seated = b.mode !== "air" && contains(ramp, b.x, b.z) && Math.abs(rampHeight(ramp, b.x, b.z) - b.y) < 1e-6;
    if (!seated && b.mode !== "grind" && faces.length && !contains(ramp, previous.x, previous.z) &&
      deflect(b, hull, previous, faces)) moved = true;
    const crossing = ramp.wheelPatch && b.mode === "ride" && contains(ramp.wheelPatch, b.x, b.z);
    const edge = crossing || contains(ramp, p.x, p.z) ? undefined : nearestBoundary(ring, p.x, p.z, hull);
    let lift = 0, nx = 0, nz = 0, ny = 0, side = 0;
    const bank = ramp.bowl && ramp.transition;
    let gap = first && seated && (ramp.field || bank) && b.mode === "ride" && !edge ? Infinity : 0;
    for (let i = 0; i < hull.points.length; i += 3) {
      const x = p.x + hull.points[i], z = p.z + hull.points[i + 2], y = p.y + hull.points[i + 1];
      if (bank && seated && z < ramp.back && y < -lift) {
        lift = -y;
        nx = nz = 0;
        ny = 1;
        continue;
      }
      if (y >= height || !contains(ramp, x, z)) continue;
      if (crossing) {
        lift = Math.max(lift, rampHeight(ramp, x, z) - y);
        ny = 1;
        continue;
      }
      const { dx, dz, height: surface, slope } = rampSample(ramp, x, z);
      const rise = surface - y;
      if (!lift && gap && -rise < gap) {
        gap = Math.max(0, -rise);
        nx = dx * slope;
        nz = dz * slope;
      }
      if (rise <= 1e-7) continue;
      if (edge) {
        const depth = ramp.bend?.edgeDepth?.(x, z, edge.nx, edge.nz) ?? edge.offset - x * edge.nx - z * edge.nz;
        side = Math.max(side, depth);
      }
      if (rise <= lift) continue;
      let gx = dx * slope, gz = dz * slope;
      if (edge) {
        const into = Math.max(0, gx * edge.nx + gz * edge.nz);
        gx -= into * edge.nx;
        gz -= into * edge.nz;
      }
      const cos = 1 / Math.hypot(1, gx, gz);
      const depth = rise * cos;
      if (depth <= lift) continue;
      if (ramp.field && b.mode !== "grind" && (depth > step || !slope) && y > ramp.field.height(p.x, p.z)) {
        const wall = fieldWall(ramp.field, p, x, y, z);
        if (wall.distance > 0 && (depth > step || wall.distance < depth) &&
          (surface > p.y || wall.slope > SKATE.ride.transition.wallGrade)) {
          if (wall.distance <= lift) continue;
          lift = wall.distance;
          nx = -wall.dx;
          nz = -wall.dz;
          ny = 0;
          continue;
        }
      }
      lift = depth;
      nx = -gx * cos;
      nz = -gz * cos;
      ny = cos;
    }
    if (lift <= 0) {
      if (gap > clearance && gap < Infinity) {
        const settle = (gap - clearance) / (1 + nx * nx + nz * nz);
        p.x += settle * nx;
        p.y -= settle;
        p.z += settle * nz;
      }
      continue;
    }
    if (edge && side < lift) {
      nx = edge.nx;
      nz = edge.nz;
      ny = 0;
      lift = side;
    }
    p.x += (lift + clearance) * nx;
    p.y += (lift + clearance) * ny;
    p.z += (lift + clearance) * nz;
  }
  return moved;
}
