export const STUDY_REVEAL = {
  lead: 0.62,
  maxDelay: 0.27,
  cover: 0.175,
  uncover: 0.255,
} as const;

export const READING = {
  lead: .035,
  stagger: .34,
  maxDelay: .115,
  heading: .255,
  short: .155,
  long: .295,
  speed: 2850,
  ease: 1.38,
  plate: .16,
  widthPx: 24,
  slant: .18,
  darkTrace: .078,
  lightTrace: .22,
  traceIn: .09,
  aberration: {
    headerSplitPx: .96,
    radiusEm: .9,
    sheetSplitPx: 1.65,
  },
} as const;
