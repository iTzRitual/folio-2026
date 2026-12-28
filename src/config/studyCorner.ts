export const CORNER = {
  index: {
    lead: 1.72, pitch: 2.45,
    reach: 3.2, gap: 1.37, recoil: 1.34, compress: .06,
    dark: .61, light: .78, speed: 15,
  },
  film: {
    aspect: 1.6, height: 1.15, width: .666, gutter: 3.2,
    segments: [36, 48, 36], radius: .043, round: .175,
    twist: .57, pitch: .204, retreat: .203, distance: 4.65,
  },
  motion: {
    frame: .055, aim: 7.8, spring: 15, scrub: 23, linger: .15,
    settle: .095, rest: .32, shortcut: .042, stop: .0006,
  },
} as const;
