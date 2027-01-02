export const CURSORS = {
  layout: {
    head: 1.82, foot: 1.47, bottom: 1.38, maxHeight: .94, maxWidth: .585,
    gap: .72, radius: 1.06, foldedHeight: .41, caption: .97,
  },
  motion: {
    duration: .84, retarget: .56, frame: .065, enter: .28, start: .72,
    spread: [.035, .59], close: [.015, .57], catch: .272, stagger: .052,
    grip: .046, pull: .55, release: .785, settle: .99, bow: .072,
    lead: .39, rest: .17, press: .85, video: .54, dim: .20,
    arc: .105, clearance: 2.25, tilt: .32,
  },
  hands: [
    { color: "#8571ff", side: 1, angle: .13 },
    { color: "#ff7853", side: -1, angle: -.16 },
  ],
  projects: {
    magscan: { crop: [.696, .555, 1.05], grips: [.72, .29] },
    "galactic-reborn": { crop: [.293, .468, 1.26], grips: [.44, .78] },
    "folio-2026": { crop: [.454, .486, 1.94], grips: [.25, .65] },
    "vinyl-collection": { crop: [.615, .49, 1.28], grips: [.31, .69] },
    fingerboard: { crop: [.515, .54, 1.32], grips: [.64, .34] },
    sparkball: { crop: [.532, .505, 1.39], grips: [.66, .33] },
    "controller-configurator": { crop: [.648, .46, 1.33], grips: [.27, .73] },
    "gears-of-war-edits": { crop: [.445, .49, 1.25], grips: [.32, .68] },
  },
} as const;
