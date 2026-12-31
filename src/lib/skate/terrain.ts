import { SKATE_COLLISION } from "@/config/skateCollision";
import { contains, rampHeight, type Ramp } from "./course";
import { perimeter, rampRows } from "./klodzkoPlan";

const { step, seam } = SKATE_COLLISION;
export type Wall = {
  x: number; z: number; y: number;
  dx: number; dz: number; slope: number; length: number;
  left: number; right: number; back: number; front: number;
};

export function groundAt(ramps: Ramp[], x: number, z: number, ceiling = Infinity, riding?: Ramp) {
  let y = 0;
  for (const part of ramps) {
    if (!contains(part, x, z)) continue;
    const h = rampHeight(part, x, z);
    if (part.bowl && h < 0) return h;
    if (h <= y) continue;
    if (h <= ceiling || part === riding || (riding?.bowl && part.bowl) ||
      (riding && Math.abs(h - rampHeight(riding, x, z)) <= seam)) y = h;
  }
  return y;
}

export function surfaceRows(ramp: Ramp, outline = false) {
  return ramp.profile.map(([u, height], i) => {
    const row = rampRows(ramp, u);
    const points = outline && i > 0 && i < ramp.profile.length - 1 ? [row[0], row.at(-1)!] : row;
    return points.map(([x, z]) => ({ x, y: ramp.transition || ramp.field ? rampHeight(ramp, x, z) : height, z }));
  });
}

function walls(ramp: Ramp, all: Ramp[]) {
  const ring = perimeter(surfaceRows(ramp, true));
  const faces: Wall[] = [];
  for (let i = 0; i < ring.length; i++) {
    const { x, y, z } = ring[i], b = ring[(i + 1) % ring.length];
    if (Math.max(y, b.y) <= step) continue;
    const length = Math.hypot(b.x - x, b.z - z);
    if (length < 1e-8) continue;
    const dx = (b.x - x) / length, dz = (b.z - z) / length, slope = (b.y - y) / length;
    const n = Math.ceil(length / step);
    let start = -1;
    for (let k = 0; k <= n; k++) {
      const along = length * (k + .5) / n;
      if (k < n && y + along * slope > step + groundAt(all, x + along * dx - dz * 1e-7, z + along * dz + dx * 1e-7)) {
        if (start < 0) start = k;
        continue;
      }
      if (start < 0) continue;
      const a = length * start / n, d = length * k / n;
      const u = x + a * dx, v = z + a * dz, endX = x + d * dx, endZ = z + d * dz;
      faces.push({ x: u, y: y + slope * a, z: v, dx, dz, slope, length: d - a,
        left: Math.min(u, endX), right: Math.max(u, endX), back: Math.min(v, endZ), front: Math.max(v, endZ) });
      start = -1;
    }
  }
  return { faces, ring };
}

export type Surface = ReturnType<typeof walls> & { ramp: Ramp; height: number };

export function terrainContacts(ramps: Ramp[]) {
  return ramps.map(ramp => ({
    ramp, ...walls(ramp, ramps),
    height: Math.max(...ramp.profile.map(p => p[1]), ...(ramp.transition?.heights ?? [])),
  }));
}
