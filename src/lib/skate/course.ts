export type Point = readonly [distance: number, height: number];
export type Profile = readonly Point[];
export type PlanPoint = readonly [x: number, z: number];
export type ParkBox = { left: number; right: number; back: number; front: number };
export type Frame = { u: number; dx: number; dz: number };
export type Bend = {
  frame(x: number, z: number): Frame;
  includes(x: number, z: number): boolean;
  rows(u: number): readonly PlanPoint[];
};

export type Ramp = ParkBox & {
  kind: "quarter" | "wall" | "bridge" | "bank" | "kicker";
  axis: "x" | "z";
  profile: Profile;
  base: readonly number[];
  drop: number;
  bend?: Bend;
  finish?: "bank" | "deck" | "tread" | "wall" | "flat";
  rim?: "block" | "ledge" | "step" | "hubba";
};

export type Rail = {
  name: string;
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  y: number;
  base: number;
  profile?: Profile;
  bars?: number;
  posts?: number;
  width?: number;
};
export type Edge = {
  name: string;
  kind: "edge" | "coping";
  axis: "x" | "z";
  cross: number;
  trace?: Profile;
  profile: Profile;
  inside: -1 | 1;
  ramp: Ramp;
};
export type Course = {
  bounds: ParkBox;
  spawn: { x: number; z: number; yaw: number };
  ramps: Ramp[];
  rails: Rail[];
  edges?: Edge[];
  terrainBack?: number;
  gaps: (ParkBox & { name: string; points: number; leftMargin?: number })[];
  boosts: (ParkBox & { vx: number; vz: number })[];
  supported(x: number, z: number): boolean;
  wallRide(x: number, z: number): boolean;
};

export function contains(box: ParkBox & { bend?: Bend }, x: number, z: number) {
  return x >= box.left && x <= box.right && z >= box.back && z <= box.front && (!box.bend || box.bend.includes(x, z));
}

export function rampFrame(ramp: Ramp, x: number, z: number): Frame {
  if (ramp.bend) return ramp.bend.frame(x, z);
  return ramp.axis === "x" ? { u: x, dx: 1, dz: 0 } : { u: z, dx: 0, dz: 1 };
}

export function profileSegment(profile: Profile, distance: number) {
  let low = 0, high = profile.length - 1;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (profile[mid][0] < distance) low = mid;
    else high = mid;
  }
  return low;
}

export function profileHeight(profile: Profile, distance: number) {
  const i = profileSegment(profile, distance);
  const [a, h] = profile[i], [b, k] = profile[i + 1];
  return h + (k - h) * (distance - a) / (b - a);
}

export function rampSlope(ramp: Ramp, x: number, z: number) {
  const { profile } = ramp;
  const i = profileSegment(profile, rampFrame(ramp, x, z).u);
  const [a, h] = profile[i], [b, k] = profile[i + 1];
  return (k - h) / (b - a);
}

export function rampHeight(ramp: Ramp, x: number, z: number) {
  return profileHeight(ramp.profile, rampFrame(ramp, x, z).u);
}
