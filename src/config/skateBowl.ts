import { ALAMOSA_DECK, ALAMOSA_JOIN, FOOT, FRONT_BOWL, SKATE_PIPE } from "./skatePipe";

const layout = FRONT_BOWL ? {
  left: -13.6, back: 0, front: 36.8, side: 31.6, inset: 1.86,
  knee: [1.32, 16.76], sweepStart: 22, sweepEnd: -4,
} as const : {
  left: -39.6, back: -10.2, front: 25.5, side: 1.18, inset: 1.32,
  knee: [.95, 16.5], sweepStart: 1, sweepEnd: -12,
} as const;

export const SKATE_BOWL = {
  left: layout.left, back: layout.back, front: layout.front, join: ALAMOSA_JOIN,
  rear: { from: -27, to: -16, shelf: -3.4, end: -3.24 },
  apron: {
    steps: 64, straight: 3.25, footing: .32, knee: layout.knee, side: layout.side,
    inset: layout.inset, sweepStart: layout.sweepStart, sweepEnd: layout.sweepEnd,
  },
  forecourt: {
    backLeft: -5.75, flank: 17, crest: 16.85, turn: 17.85, shoulder: 25, tip: 6, divisions: 32, bankRun: 1.82,
    rail: { width: .075, rise: .012, clearance: .12 },
    starts: {
      quarter: { x: 26, z: 6.65, yaw: 0 },
      plaza: { x: 14, z: 11.5, yaw: -141 * Math.PI / 180 },
      rail: { x: 24.4, z: 14.16, yaw: 0 },
      lane: { x: 10.7, z: 16.16, yaw: Math.PI },
      tunnel: { x: 17.5, z: 11.95, yaw: -Math.PI / 2 },
      hip: { x: 7.56, z: 11.3, yaw: -Math.PI / 2 },
    },
  },
  shoulder: { from: -10.6, high: -7.3, low: 6.85, back: 18.1, front: 22.4 },
  deck: ALAMOSA_DECK,
  west: 9 * FOOT, east: 11 * FOOT, north: 8 * FOOT,
  pipe: SKATE_PIPE,
  starts: {
    entry: { u: 25.5, yaw: Math.PI },
    carve: { u: 6.8, yaw: -Math.PI / 2 },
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
