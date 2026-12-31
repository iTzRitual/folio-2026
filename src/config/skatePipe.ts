export const FOOT = .3048;
export const STREET_LEVELS = { hip: 1.1, plaza: .54 } as const;
export const ALAMOSA_JOIN = -1.8;

export const ALAMOSA_LAYOUTS = {
  side: { x: -23.19, z: 5.67, r: 23.8 },
  front: { x: 13.29, z: 20.49, r: 178.87 },
} as const;
export const FRONT_BOWL = new URLSearchParams(globalThis.location?.search).get("alamosa") === "front";
export const ALAMOSA_DECK = FRONT_BOWL ? STREET_LEVELS.plaza : STREET_LEVELS.hip;
const pose = FRONT_BOWL ? ALAMOSA_LAYOUTS.front : ALAMOSA_LAYOUTS.side;

export const SKATE_PIPE = {
  x: pose.x, z: pose.z, clockwise: pose.r * Math.PI / 180,
  radius: 2.7, floor: ALAMOSA_DECK - 2.65, length: 9.75,
  shell: {
    thickness: .19, flare: .79, flareAngle: .74, opening: Math.PI / 4,
    windows: 8, rim: .23, rib: .226,
    segments: 48, bevel: .018, shade: .29, contact: .2,
  },
  ledge: {
    rise: .58, depth: .33, width: 3.05, run: 2.2, landing: .28, exit: 2.5,
    rail: { width: .072, inset: .077, rise: .24, posts: 5 },
  },
  ride: {
    approach: 5, entry: .065, cone: .54, align: 6, steer: .54, exit: 7.45,
    gravity: .76, drag: .055, push: 1.72, speed: .85, load: .21, full: .4, coast: .6,
    brake: 1.15, steerRate: 2.6, points: 1200,
  },
  camera: {
    lead: 7.8, approach: 3.2, clearance: .34, turn: 8, maxTurn: 3.6, align: .55,
    chase: 3.45, fov: 63,
    crouch: { arm: .76, rise: .42, focus: .52 },
    runway: 12, rise: 1.54, pitchBias: .58, tiltSpan: 4.2,
    shoulder: .21, lift: .19, follow: .13, look: 1.18, focus: .62, narrowFocus: .84,
    narrow: .4, safeLead: .3, portraitLead: .14, samples: 18, returnRate: 7,
    bowlArm: 3.35, bowlRise: 3.95, bowlLead: .88, headroom: 1.7,
  },
} as const;
