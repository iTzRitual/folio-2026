import { SKATE } from "@/config/skate";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { BOARD_LENGTH, contains, rampSlope, type Park } from "./park";
import { contact } from "./surface";
import type { SkateBoard } from "./ride";

export type Checkpoint = Readonly<Pick<SkateBoard, "x" | "y" | "z" | "heading">>;

const { sampleTime, clearance, capacity, spacing } = SKATE.respawn;
const interval = Math.round(sampleTime / SKATE.ride.tick);
const radius = BOARD_LENGTH * clearance;
const probes = Array.from({ length: 8 }, (_, i) => {
  const angle = Math.PI * i / 4;
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
});

function safe(park: Park, { x, y, z }: Checkpoint) {
  const { step, skin } = SKATE_COLLISION;
  if (!park.supported(x, z, y) || Math.abs(park.groundHeight(x, z, y + step) - y) > skin) return false;
  const ramp = contact(park, { x, z, ground: y });
  if (ramp && Math.abs(rampSlope(ramp, x, z)) > 1e-6) return false;
  for (const boost of park.boosts) {
    if (contains(boost, x, z) && Math.abs(y - (boost.nitroHeight ?? 0)) <= step) return false;
  }
  for (const p of probes) {
    const u = x + p.x, v = z + p.z;
    if (!park.supported(u, v, y) || Math.abs(park.groundHeight(u, v, y + radius) - y) > step) return false;
  }
  return true;
}

export class SafePositions {
  private positions: Checkpoint[] = [];
  private ticks = 0;

  reset() {
    this.positions.length = this.ticks = 0;
  }

  record(park: Park, b: SkateBoard) {
    if (b.mode !== "ride" || b.wallRide || b.sliding || b.nitro || b.braking || Math.abs(b.y - b.ground) > SKATE_COLLISION.skin) {
      this.ticks = 0;
      return;
    }
    if (++this.ticks < interval) return;
    this.ticks = 0;
    const { x, y, z, heading } = b;
    const previous = this.positions.at(-1);
    if (previous && x === previous.x && y === previous.y && z === previous.z && heading === previous.heading) return;
    if (!safe(park, b)) return;
    const anchor = this.positions.at(-2);
    if (anchor && Math.hypot(anchor.x - x, anchor.z - z) < BOARD_LENGTH * spacing && Math.abs(anchor.y - y) <= SKATE_COLLISION.step)
      this.positions.pop();
    if (this.positions.length === capacity) this.positions.shift();
    this.positions.push({ x, y, z, heading });
  }

  last(park: Park) {
    this.ticks = 0;
    while (this.positions.length) {
      const point = this.positions.at(-1)!;
      if (safe(park, point)) return point;
      this.positions.pop();
    }
    return null;
  }
}
