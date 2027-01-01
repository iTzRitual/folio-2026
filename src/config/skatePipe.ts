export const FOOT = .3048;
export const STREET_LEVELS = { hip: 1.1, plaza: .54 } as const;
export const ALAMOSA_JOIN = -1.8;

export const ALAMOSA_LAYOUTS = {
  side: { x: -23.19, z: 5.67, r: 23.8 },
  front: { x: 13.29, z: 20.49, r: 178.87 },
} as const;
export const FRONT_BOWL = new URLSearchParams(globalThis.location?.search).get("alamosa") !== "side";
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
  bank: { width: 3.05, reach: 6.37, steps: 40, junction: .5 },
  intent: { steer: .18, holdTurn: .108, holdReverse: .058, alignment: .79, carveAlignment: .91, speed: .19 },
  ride: {
    climb: .77, cone: .24, carve: .42, steerRate: 1.8,
    gravity: .76, drag: .055, push: 1.72, speed: .85, load: .21, full: .4, coast: .6,
    brake: 1.15, points: 1200,
  },
  camera: {
    clearance: .34, samples: 18, maxTurn: 3.6, maxAim: 5.2, tiltSpan: 4.2, maxTilt: 1.18, fallPan: .5,
    lead: 7.8, runway: 12, align: .55, dip: .43, widen: 7, boardLimit: .54, archLimit: .93,
    loop: { distance: 3.45, lift: .19, follow: .13, inset: .55, release: 1, recovery: 1.4 },
  },
} as const;
