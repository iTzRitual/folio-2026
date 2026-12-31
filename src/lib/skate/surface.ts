import { rampFrame, rampProfile, rampSample } from "./course";
import { contains, profileSegment, rampHeight, type Park, type Ramp } from "./park";
import { SKATE } from "@/config/skate";
import { BOARD_SHAPE } from "@/config/skateSupport";

type Position = { x: number; z: number; ground: number };
type Velocity = { vx: number; vy: number; vz: number; speed: number; rim?: number };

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

export function travel(ramp: Ramp, b: Position, start: number, speed: number): Arc {
  if (!speed) return { position: start };
  const profile = rampProfile(ramp, b.x, b.z);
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
  return slopeFrame(ramp, b).slope;
}

export function curvatureAt(ramp: Ramp, b: Position) {
  const profile = rampProfile(ramp, b.x, b.z);
  if (profile.length < 3) return 0;
  const i = Math.max(1, Math.min(profile.length - 2, profileSegment(profile, rampFrame(ramp, b.x, b.z).u)));
  const [a, h] = profile[i - 1], [c, j] = profile[i], [d, k] = profile[i + 1];
  const cross = (c - a) * (k - j) - (j - h) * (d - c);
  if (cross <= 0) return 0;
  return 2 * cross / (Math.hypot(c - a, j - h) * Math.hypot(d - c, k - j) * Math.hypot(d - a, k - h));
}

function limitSpeed(speed: number) {
  const { cruise, turbo, boostGain } = SKATE.ride;
  const band = turbo - cruise;
  const extra = Math.max(0, Math.abs(speed) - cruise);
  return extra ? Math.sign(speed) * (cruise + (band + boostGain) * Math.tanh(extra / (band + boostGain))) : speed;
}

export function slopeFrame(ramp: Ramp | undefined, { x, z, ground }: Position) {
  if (!ramp) return { u: x, dx: 1, dz: 0, slope: 0 };
  const frame = rampSample(ramp, x, z);
  const { field } = ramp;
  if (!field || ground >= 0 || !frame.slope || frame.slope >= SKATE.ride.transition.lipGrade) return frame;
  const { radius } = BOARD_SHAPE;
  const u = radius * frame.dx, v = radius * frame.dz;
  if (field.height(x + u, z + v) >= field.height(x - u, z - v)) return frame;
  const sx = (field.height(x + radius, z) - field.height(x - radius, z)) / (2 * radius);
  const sz = (field.height(x, z + radius) - field.height(x, z - radius)) / (2 * radius);
  const slope = Math.hypot(sx, sz);
  return { u: frame.u, dx: slope ? sx / slope : 1, dz: slope ? sz / slope : 0, slope };
}

export function tangentVelocity(ramp: Ramp | undefined, b: Position & Velocity) {
  const { u, dx, dz, slope } = slopeFrame(ramp, b);
  const scale = Math.hypot(1, slope);
  const normal = b.vx * dx + b.vz * dz;
  const delta = b.rim === undefined ? normal * (scale - 1) : Math.sign(normal) * Math.hypot(normal, b.vy) - normal;
  return { u, dx, dz, slope, scale, vx: b.vx + delta * dx, vz: b.vz + delta * dz };
}

export function landing(b: Position & Velocity, ramp?: Ramp, absorb = false) {
  const { dx, dz, slope } = slopeFrame(ramp, b);
  const scale = Math.hypot(1, slope);
  const velocity = b.vx * dx + b.vz * dz;
  const impact = Math.abs(b.vy - velocity * slope) / scale;
  const vertical = absorb && velocity * slope > 0 && b.vy < 0 ? 0 : b.vy;
  const tangent = (velocity + vertical * slope) / scale;
  const speed = slope && !ramp?.halfpipe ? limitSpeed(tangent) : tangent;
  const delta = speed / scale - velocity;
  b.vx += dx * delta;
  b.vz += dz * delta;
  b.vy = speed * slope / scale;
  b.speed = Math.hypot(b.vx, b.vy, b.vz);
  return impact;
}
