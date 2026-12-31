export const CV_TURN = {
  wrist: { duration: .39, pitch: .055, yaw: .155, roll: -.066, dip: .0075, bend: .39, twist: .12 },
  leaf: { duration: .54, pitch: .039, yaw: .093, roll: -.037, dip: .0055, bend: 0, twist: 0 },
  flick: {
    duration: .45, lift: .22, strike: .47, release: .77, settle: .89, lag: .11,
    prep: .3, follow: .095, pitch: .052, yaw: .192, roll: .076,
    dip: .0054, travel: .0083, draw: .14, pull: .017, returnPull: .034,
    returnYaw: .52, returnRoll: .87, compact: .58, height: [370, 610],
    twist: .12, bend: .63, grip: .055, shutter: .015, slide: .0029,
  },
  radius: .032,
  slope: .27,
  catchUp: 3,
} as const;
