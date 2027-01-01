export type Point = readonly [distance: number, height: number];
export type Profile = readonly Point[];
export type PlanPoint = readonly [x: number, z: number];
export type ParkBox = { left: number; right: number; back: number; front: number };
export type Frame = { u: number; dx: number; dz: number };
export type TerrainField = {
  positions: readonly { x: number; y: number; z: number }[];
  triangles: readonly number[];
  pipeEdges: Record<"near" | "far", readonly [number, number]>;
  height(x: number, z: number): number;
  sample(x: number, z: number): Frame & { height: number; slope: number };
  profile(x: number, z: number): Profile;
};
export type Bend = {
  frame(x: number, z: number): Frame;
  includes(x: number, z: number): boolean;
  edgeDepth?(x: number, z: number, nx: number, nz: number): number | undefined;
  rows(u: number): readonly PlanPoint[];
};

export type Solid = ParkBox & {
  name: string;
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  cos: number;
  sin: number;
  bottom: number;
  top: number;
  surface?: "roof" | "keys" | "sill" | "vinyl";
};

export type Ramp = ParkBox & {
  kind: "quarter" | "wall" | "bridge" | "bank" | "kicker";
  axis: "x" | "z";
  profile: Profile;
  base: readonly number[];
  drop: number;
  approach?: Ramp;
  halfpipe?: boolean;
  bowl?: boolean;
  field?: TerrainField;
  blendFloor?: boolean;
  wheelPatch?: ParkBox & { seam: number; crest: number };
  mega?: boolean;
  target?: "sill" | "vinyl";
  bend?: Bend;
  transition?: {
    heights: readonly number[];
    blend(frame: Frame, z: number, x: number): number;
    crossSlope?(x: number, z: number): number;
  };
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
  airOnly?: true;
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
  fixtures?: readonly Solid[];
  gallery?: Solid;
  ceiling?: ParkBox & { height: number };
  onTerrain?: (x: number, z: number) => boolean;
  gaps: (ParkBox & { name: string; points: number; leftMargin?: number })[];
  boosts: (ParkBox & { vx: number; vz: number; nitroHeight?: number; target?: Ramp["target"] })[];
  supported(x: number, z: number): boolean;
  wallRide(x: number, z: number): boolean;
};

export function contains(box: ParkBox & { bend?: Bend }, x: number, z: number) {
  return x >= box.left && x <= box.right && z >= box.back && z <= box.front && (!box.bend || box.bend.includes(x, z));
}

export function rampFrame(ramp: Ramp, x: number, z: number): Frame {
  if (ramp.field) return ramp.field.sample(x, z);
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

export function rampProfile(ramp: Ramp, x: number, z: number) {
  if (ramp.field) return ramp.field.profile(x, z);
  const { transition, profile } = ramp;
  if (!transition) return profile;
  const frame = rampFrame(ramp, x, z);
  const t = transition.blend(frame, z, x);
  if (!t) return profile;
  if (transition.crossSlope) {
    const { u, dx, dz, height, slope } = rampSample(ramp, x, z);
    const along = dx * frame.dx + dz * frame.dz;
    if (along < 1e-6) {
      const span = profile.at(-1)![0] - profile[0][0];
      return [[u - span, height - span * slope], [u + span, height + span * slope]] as const;
    }
    if (along < 1) {
      const tilt = slope * (1 - along * along);
      return profile.map(([s, h], i): Point => {
        const distance = (s - u) / along;
        return [u + distance, h + (transition.heights[i] - h) * t + tilt * distance];
      });
    }
  }
  return profile.map(([u, h], i): Point => [u, h + (transition.heights[i] - h) * t]);
}

export function rampSample(ramp: Ramp, x: number, z: number) {
  if (ramp.field) return ramp.field.sample(x, z);
  const { profile, transition } = ramp;
  const frame = rampFrame(ramp, x, z);
  const { u, dx, dz } = frame;
  const i = profileSegment(profile, u);
  const [a, h] = profile[i], [b, k] = profile[i + 1];
  const t = (u - a) / (b - a);
  let slope = (k - h) / (b - a);
  const height = h + (k - h) * t;
  if (!transition) return { u, dx, dz, slope, height };
  const mix = transition.blend(frame, z, x);
  const low = transition.heights[i] - h, high = transition.heights[i + 1] - k;
  const difference = low + (high - low) * t;
  slope += mix * (high - low) / (b - a);
  const step = 1e-5;
  const rate = transition.crossSlope?.(x, z) ??
    (transition.blend(rampFrame(ramp, x + step * dz, z - step * dx), z - step * dx, x + step * dz) - mix) / step;
  const cross = difference * rate;
  const grade = Math.hypot(slope, cross);
  return {
    u, height: height + difference * mix, slope: grade,
    dx: grade ? (slope * dx + cross * dz) / grade : dx,
    dz: grade ? (slope * dz - cross * dx) / grade : dz,
  };
}

export function rampSlope(ramp: Ramp, x: number, z: number) {
  return rampSample(ramp, x, z).slope;
}

export function rampHeight(ramp: Ramp, x: number, z: number) {
  if (ramp.field) return ramp.field.height(x, z);
  if (ramp.transition) return rampSample(ramp, x, z).height;
  return profileHeight(ramp.profile, rampFrame(ramp, x, z).u);
}
