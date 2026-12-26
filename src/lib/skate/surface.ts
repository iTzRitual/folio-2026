import { contains, profileSegment, rampHeight, rampSlope, type Park, type Ramp } from "./park";
import { SKATE } from "@/config/skate";

type Position = { x: number; z: number; ground: number };
type Velocity = { vx: number; vy: number; vz: number; speed: number };

export function contact(park: Park, { x, z, ground }: Position) {
  for (const ramp of park.ramps) {
    if (contains(ramp, x, z) && Math.abs(ground - rampHeight(ramp, x, z)) < 1e-6) return ramp;
  }
}

type Arc = { position: number; release?: number };

function separates(profile: Ramp["profile"], index: number, slope: number, speed: number, length: number) {
  const sign = Math.sign(speed);
  const angle = Math.atan(slope * sign);
  if (Math.abs(speed) * Math.sin(angle) <= SKATE.ride.gravity * SKATE.ride.tick / 2) return false;
  const next = index + sign;
  if (next < 0 || next >= profile.length - 1) return true;
  const [a, h] = profile[next], [b, k] = profile[next + 1];
  const nextAngle = Math.atan(sign * (k - h) / (b - a));
  if (nextAngle >= angle) return false;
  const support = Math.min(length, Math.hypot(b - a, k - h));
  const curvature = (angle - nextAngle) / support;
  return speed * speed * curvature > SKATE.ride.gravity * Math.cos(angle);
}

export function travel(ramp: Ramp, start: number, speed: number): Arc {
  if (!speed) return { position: start };
  const { profile } = ramp;
  const sign = Math.sign(speed);
  let u = start;
  let index = profileSegment(profile, u);
  let remaining = Math.abs(speed) * SKATE.ride.tick;
  while (index >= 0 && index < profile.length - 1) {
    const [a, h] = profile[index], [b, k] = profile[index + 1];
    const limit = sign === 1 ? b : a;
    const slope = (k - h) / (b - a);
    const scale = Math.hypot(1, slope);
    const length = Math.abs(limit - u) * scale;
    if (remaining < length) return { position: u + sign * remaining / scale };
    if (separates(profile, index, slope, speed, (b - a) * scale)) return { position: limit, release: slope };
    remaining -= length;
    u = limit;
    index += sign;
  }
  return { position: u + sign * remaining };
}

export function slopeAt(ramp: Ramp | undefined, b: Position) {
  return ramp ? rampSlope(ramp, b.x, b.z) : 0;
}

export function wheelLift(ramp: Ramp, b: Position & { heading: number }, axle: number) {
  const x = ramp.axis === "x";
  const along = x ? Math.cos(b.heading) : -Math.sin(b.heading);
  const reach = axle * (Math.abs(along) + Math.sqrt(Math.max(0, 1 - along * along)) * .34);
  const slope = slopeAt(ramp, b);
  const cos = 1 / Math.hypot(1, slope), sin = slope * cos;
  let lift = 0;
  for (let side = -1; side <= 1; side += 2) {
    const center = b[ramp.axis] + reach * side * cos;
    const height = b.ground + reach * side * sin;
    for (let i = 0; i < 3; i++) {
      const u = center - lift * sin;
      const px = x ? u : b.x, pz = x ? b.z : u;
      if (!contains(ramp, px, pz)) break;
      const depth = rampHeight(ramp, px, pz) - height - lift * cos;
      if (depth < .00001) break;
      const normal = cos + sin * rampSlope(ramp, px, pz);
      if (normal <= 0) break;
      lift += depth / normal;
    }
  }
  return Math.min(lift, axle / 3);
}

function limitSpeed(speed: number) {
  const { cruise, turbo, boostGain } = SKATE.ride;
  const band = turbo - cruise;
  const extra = Math.max(0, Math.abs(speed) - cruise);
  return extra ? Math.sign(speed) * (cruise + (band + boostGain) * Math.tanh(extra / (band + boostGain))) : speed;
}

export function landing(b: Position & Velocity, ramp?: Ramp) {
  const slope = slopeAt(ramp, b);
  const scale = Math.hypot(1, slope);
  const velocity = ramp?.axis === "z" ? b.vz : b.vx;
  const impact = Math.abs(b.vy - velocity * slope) / scale;
  const tangent = (velocity + b.vy * slope) / scale;
  const speed = slope ? limitSpeed(tangent) : tangent;
  if (ramp?.axis === "z") b.vz = speed / scale;
  else b.vx = speed / scale;
  b.vy = speed * slope / scale;
  b.speed = Math.hypot(b.vx, b.vy, b.vz);
  return impact;
}
