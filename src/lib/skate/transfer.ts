import { MathUtils } from "three";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { KLODZKO } from "@/config/skateKlodzko";
import { profileHeight } from "./course";
import type { SkateInput } from "./input";
import { contains, insideSolid, type Park, type Ramp } from "./park";
import { angleTo, ride, type SkateBoard } from "./ride";

const { tick, gravity, nitro } = ride;
const { transfers } = KLODZKO;
const { brakeTime } = transfers;

export class GalleryJump {
  private readonly startX: number;
  private readonly startZ: number;
  private readonly lipZ: number;
  private readonly endX: number;
  private readonly endZ: number;
  private readonly vx: number;
  private readonly vz: number;
  private readonly vy: number;
  private touch: { x: number; z: number; age: number } | null = null;

  static enter(b: SkateBoard, park: Park) {
    if (!park.gallery || b.mode !== "ride" || b.wallRide || b.braking || b.sliding ||
      Math.abs(b.y - park.gallery.top) > SKATE_COLLISION.skin || b.vx > -nitro.entry ||
      -Math.cos(b.heading) < Math.cos(transfers.cone)) return null;
    for (const zone of park.boosts) {
      if (!zone.target || !contains(zone, b.x, b.z)) continue;
      const ramp = park.ramps.find(r => r.target === zone.target);
      if (ramp) return new GalleryJump(b, ramp, park[zone.target], transfers[zone.target]);
    }
    return null;
  }

  private constructor(b: SkateBoard, readonly ramp: Ramp, private readonly target: Park["sill"],
    offset: { x: number; z: number }) {
    this.startX = b.x;
    this.startZ = b.z;
    this.lipZ = (ramp.back + ramp.front) / 2;
    this.endX = target.x + offset.x;
    this.endZ = target.z + offset.z;
    const [[lipX, lipY], [x, y]] = ramp.profile;
    const slope = (y - lipY) / (x - lipX);
    const dx = this.endX - lipX;
    const drop = lipY - target.top;
    const rollout = brakeTime / 3;
    let time = Math.sqrt(2 * (drop + slope * dx) / gravity);
    for (let i = 0; i < 3; i++)
      time = Math.sqrt(2 * (drop + slope * dx * time / (time + rollout)) / gravity);
    time = Math.round(time / tick) * tick;
    this.vx = dx / (time + rollout);
    this.vz = (this.endZ - this.lipZ) / (time + rollout);
    this.vy = gravity * time / 2 - (drop + SKATE_COLLISION.skin * .1) / time;
  }

  approach(b: SkateBoard) {
    const { ramp, startX, startZ, lipZ, vx, vy, vz } = this;
    const distance = startX - ramp.left;
    const speed = Math.min(-vx, -b.vx + nitro.acceleration * tick);
    const x = Math.max(ramp.left, b.x - speed * tick);
    const t = (startX - x) / distance;
    const z = MathUtils.lerp(startZ, lipZ, t * t * (3 - 2 * t)) + distance * vz / vx * t * t * (1 - t);
    const y = profileHeight(ramp.profile, Math.min(x, ramp.right));
    const launch = x === ramp.left;
    b.vx = launch ? vx : -speed;
    b.vy = launch ? vy : (y - b.y) / tick;
    b.vz = launch ? vz : (z - b.z) / tick;
    b.x = x;
    b.z = z;
    b.y = b.ground = y;
    const alignment = Math.min(1, 4 * tick * speed / Math.max(x - ramp.left, tick * speed));
    b.heading += angleTo(b.heading, Math.atan2(-b.vz, b.vx)) * alignment;
    b.nitro = true;
    b.boost = MathUtils.damp(b.boost, 1, 9, tick);
    b.speed = Math.hypot(b.vx, b.vy, b.vz);
    return launch;
  }

  land(b: SkateBoard) {
    if (b.ground !== this.target.top || !insideSolid(this.target, b.x, b.z)) return false;
    this.touch = { x: b.x, z: b.z, age: 0 };
    return true;
  }

  get landed() { return this.touch !== null; }

  stop(b: SkateBoard, input: SkateInput) {
    const touch = this.touch!;
    touch.age += tick;
    const remaining = Math.max(0, 1 - touch.age / brakeTime);
    b.x = MathUtils.lerp(this.endX, touch.x, remaining ** 3);
    b.z = MathUtils.lerp(this.endZ, touch.z, remaining ** 3);
    b.vx = this.vx * remaining ** 2;
    b.vz = this.vz * remaining ** 2;
    b.speed = Math.hypot(b.vx, b.vz);
    b.braking = remaining > 0;
    b.boost = MathUtils.damp(b.boost, 0, 7, tick);
    return !b.braking && (input.z >= -ride.push.release || input.pressed("up") || input.charging || input.trick);
  }
}
