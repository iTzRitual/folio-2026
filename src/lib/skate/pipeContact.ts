import { SKATE_COLLISION } from "@/config/skateCollision";
import { FRONT_BOWL } from "@/config/skatePipe";
import type { BoardHull } from "./hull";
import { parkFrame, pipeFrame, shellThickness, skylight } from "./pipePlan";
import type { SkateBoard } from "./ride";

const { z, centerY, radius, left, right } = skylight;
const { skin } = SKATE_COLLISION;
const extent = radius + shellThickness(Math.PI / 2);
const halfLength = (right - left) / 2;
const halfX = Math.abs(parkFrame.dx(halfLength, 0)) + Math.abs(parkFrame.dx(0, extent));
const halfZ = Math.abs(parkFrame.dz(halfLength, 0)) + Math.abs(parkFrame.dz(0, extent));
type Previous = { deckX: number; deckY: number; deckZ: number };

export function resolveShell(b: SkateBoard, hull: BoardHull, previous: Previous) {
  const p = b.support;
  if (p.y + hull.high < centerY || p.y + hull.low > centerY + extent ||
    p.x + hull.maxX < skylight.x - halfX || p.x + hull.minX > skylight.x + halfX ||
    p.z + hull.maxZ < z - halfZ || p.z + hull.minZ > z + halfZ) return;
  const previousX = pipeFrame.x(previous.deckX, previous.deckZ);
  const end = previousX < left ? -1 : previousX > right ? 1 : 0;
  const dy = previous.deckY - centerY, dz = pipeFrame.z(previous.deckX, previous.deckZ) - z;
  const outside = Math.hypot(dy, dz) > radius + shellThickness(Math.atan2(dz, dy)) / 2;
  const { points } = hull;
  const px = pipeFrame.x(p.x, p.z), pz = pipeFrame.z(p.x, p.z) - z;
  let push = 0, axial = 0, ny = 0, radial = 0, overlap = 0;
  for (let i = 0; i < points.length; i += 3) {
    const x = px + pipeFrame.dx(points[i], points[i + 2]);
    const y = p.y + points[i + 1] - centerY;
    if (x < left || x > right || y < 0) continue;
    const across = pz + pipeFrame.dz(points[i], points[i + 2]);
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
    radial = (outside ? across : -across) / r;
  }
  if (!push) return;
  if (FRONT_BOWL && outside && !end && (b.mode === "ride" || b.mode === "manual") && b.ground > centerY && ny > 0) {
    p.x += parkFrame.dx(0, radial) * push;
    p.y += ny * push;
    p.z += parkFrame.dz(0, radial) * push;
    return;
  }
  const departing = !outside && b.mode === "air" && end * pipeFrame.dx(b.vx, b.vz) > 0;
  if (departing) {
    push = Math.min(overlap, push);
    axial = end;
  } else if (end && overlap < push) {
    push = overlap;
    axial = end;
    ny = radial = 0;
  }
  const nx = parkFrame.dx(axial, radial), nz = parkFrame.dz(axial, radial);
  push += skin;
  p.x += nx * push;
  p.y += ny * push;
  p.z += nz * push;
  const rolling = (b.mode === "ride" || b.mode === "slide") && b.y === b.ground && b.y < centerY;
  if ((!outside && rolling) || departing) return;
  b.x += nx * push;
  b.y += ny * push;
  b.z += nz * push;
  const inward = Math.min(0, b.vx * nx + b.vy * ny + b.vz * nz);
  b.vx -= nx * inward;
  b.vy -= ny * inward;
  b.vz -= nz * inward;
}
