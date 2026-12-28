import { SKATE_PARK } from "./skatePark";

export const SKATE_GRIND = {
  railRadius: .017,
  edgeRadius: .0075,
  edgeAssist: .012,
  contact: .002,
  copingContact: .005,
  alignment: .89,
  assistedAlignment: .63,
  wallTransferAlignment: .41,
  boardslideAlignment: .52,
  weightCone: .46,
  truckBias: .004,
  heightBias: .0025,
  tipMargin: .004,
  truckPitch: .24,
  slidePitch: .285,
  slideReach: .03 * SKATE_PARK.scale,
  slideCapture: 30,
  capture: 46,
  drag: .085,
  stall: .064,
  exitSteer: .4,
  popSteer: .58,
  turnTime: .085,
  turnDeadZone: .42,
  turnRelease: .2,
} as const;

export const RAIL_TRICKS = {
  grind: { name: "50-50 Grind", points: 160 },
  boardslide: { name: "Boardslide", points: 240 },
  nosegrind: { name: "Nosegrind", points: 290 },
  fiveO: { name: "5-0 Grind", points: 280 },
  noseslide: { name: "Noseslide", points: 340 },
  tailslide: { name: "Tailslide", points: 330 },
} as const;

export const MANUAL_TRICKS = {
  manual: { name: "Manual", points: 90 },
  noseManual: { name: "Nose Manual", points: 120 },
} as const;
