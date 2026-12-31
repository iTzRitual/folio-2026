import { SKATE_COLLISION } from "@/config/skateCollision";
import type { BoardHull } from "./hull";
import { shellThickness, skylight } from "./pipePlan";
import type { SkateBoard } from "./ride";

const { z, centerY, radius, left, right } = skylight;
const { skin } = SKATE_COLLISION;
const extent = radius + shellThickness(Math.PI / 2);
type Previous = { deckX: number; deckY: number; deckZ: number };

export function resolveShell(b: SkateBoard, hull: BoardHull, previous: Previous) {
  const p = b.support;
  if (p.x + hull.maxX < left || p.x + hull.minX > right || p.y + hull.high < centerY ||
    p.z + hull.maxZ < z - extent || p.z + hull.minZ > z + extent || p.y + hull.low > centerY + extent) return;
  const end = previous.deckX < left ? -1 : previous.deckX > right ? 1 : 0;
  const dy = previous.deckY - centerY, dz = previous.deckZ - z;
  const outside = Math.hypot(dy, dz) > radius + shellThickness(Math.atan2(dz, dy)) / 2;
  const { points } = hull;
  let push = 0, nx = 0, ny = 0, nz = 0, overlap = 0;
  for (let i = 0; i < points.length; i += 3) {
    const x = p.x + points[i];
    const y = p.y + points[i + 1] - centerY;
    if (x < left || x > right || y < 0) continue;
    const across = p.z + points[i + 2] - z;
    const r = Math.hypot(across, y);
    if (r < radius || r > extent) continue;
    const angle = Math.atan2(across, y);
    const outer = radius + shellThickness(angle);
    if (r > outer) continue;
    if (end) overlap = Math.max(overlap, end < 0 ? x - left : right - x);
    const depth = outside ? outer - r : r - radius;
    if (depth <= push) continue;
    push = depth;
    ny = (outside ? y : -y) / r;
    nz = (outside ? across : -across) / r;
  }
  if (!push) return;
  if (end && overlap < push) {
    push = overlap;
    nx = end;
    ny = nz = 0;
  }
  push += skin;
  b.x += nx * push;
  b.y += ny * push;
  b.z += nz * push;
  p.x += nx * push;
  p.y += ny * push;
  p.z += nz * push;
  const inward = Math.min(0, b.vx * nx + b.vy * ny + b.vz * nz);
  b.vx -= nx * inward;
  b.vy -= ny * inward;
  b.vz -= nz * inward;
}
