import { SKATE_PARK } from "./skatePark";

const unit = SKATE_PARK.boardLength / 72;
export const BOARD_SHAPE = {
  unit, halfLength: 36 * unit, halfWidth: 9.41367 * unit, top: 4.3121 * unit, bottom: -7.41318 * unit,
  clearance: 7.31147 * unit,
  front: 22.51763 * unit, rear: -20.59459 * unit, frontY: -4.78533 * unit, rearY: -4.9984 * unit,
  track: 7.602485 * unit, radius: 2.41491 * unit, wheelWidth: 2.86211 * unit, shoulder: .71553 * unit,
  truck: 5.985 * unit, maple: .35777 * unit,
  casting: { front: 18.7 * unit, rear: -17.3 * unit, height: 5.55 * unit },
  hangers: [
    [18.55 * unit, -4.8 * unit], [18.72 * unit, -5.3 * unit], [19.82 * unit, -5.5 * unit],
    [-16.77 * unit, -5.09 * unit], [-17.84 * unit, -5.4 * unit], [-21.08 * unit, -4.94 * unit],
  ],
  tip: { x: 35.85 * unit, y: 2.9 * unit, z: 2.9 * unit },
  shoulderTip: { x: 34 * unit, y: 2.5 * unit, z: 6.2 * unit },
} as const;
