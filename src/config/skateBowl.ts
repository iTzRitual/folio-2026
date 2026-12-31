import { ALAMOSA_DECK, ALAMOSA_JOIN, FOOT, SKATE_PIPE } from "./skatePipe";

export const SKATE_BOWL = {
  left: -39.6, back: -10.2, front: 25.5, join: ALAMOSA_JOIN,
  rear: { from: -27, to: -16, shelf: -3.4, end: -3.24 },
  apron: {
    steps: 64, straight: 3.25, footing: .32, knee: [.95, 16.5], side: 1.18,
    inset: 1.32, sweepStart: 1, sweepEnd: -12,
  },
  deck: ALAMOSA_DECK,
  west: 9 * FOOT, east: 11 * FOOT, north: 8 * FOOT,
  pipe: SKATE_PIPE,
  starts: {
    entry: { u: 25.5, yaw: Math.PI },
    loop: { u: 0, yaw: -Math.PI / 2 },
    flow: { u: 17.09, yaw: Math.PI },
    west: { u: -10.34, yaw: 0 },
  },
  trough: { west: -9.45, east: 9.5, high: 10.37, low: 14.18 },
  side: { high: -8.23, low: -4.474, depth: .1, lead: .54, run: 2.8 },
  extension: { x: 18.18, w: 8.44, width: 4.12, run: 2.68, rise: FOOT },
  wall: { west: 2.39, east: 2.75, north: 2.29, plumb: .006 },
  drainage: { west: [-10.65, -4.08, .036], east: [16.91, -.55, .077], grade: .02 },
  finish: {
    rim: .44, joint: 1.24, reveal: .075, drain: .15,
    shade: .72, falloff: 1.32,
  },
  sections: 48, step: .22, grid: .48, cell: .44,
} as const;
