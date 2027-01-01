import { SKATE_PARK } from "./skatePark";

export const SKATE_GRIND = {
  railRadius: .021,
  edgeRadius: .0075,
  ledgeRadius: .014,
  contact: .002,
  copingContact: .005,
  copingUpright: .94,
  lipAim: {
    reach: SKATE_PARK.boardLength * .64,
    gap: SKATE_PARK.boardLength * .24,
    correction: .38,
    minClimb: .26,
    minApproach: .06,
    carry: .54,
    commit: .126,
    minLead: .028,
    alignTime: .067,
  },
  alignment: .89,
  streetAlignment: .65,
  assistedAlignment: .5,
  assistedSpeed: .1,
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
  alignRate: 14,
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
