export const SKATE_BOUNDARY = {
  layout: { inset: .15, pitch: .2, spacing: 2.7, tolerance: .05 },
  post: {
    height: .84, radius: .034, footRadius: .128, footHeight: .063, sides: 12,
    rubber: "#242429", steel: "#44454b", rim: "#64656a", cap: "#ffd24b",
    spring: 250, damping: 11, footWeight: .82, tipSpeed: 1.65, rebound: .19, friction: 9,
  },
  ribbon: {
    height: .74, width: .1, sag: .026, repeat: .33, yellow: "#f4c32d", ink: "#29292b",
    divisions: 8, iterations: 6, damping: 2.9, recoil: 2.1, tearSpeed: 1, seam: .09,
  },
  gravity: 13, settle: 2.2,
} as const;
