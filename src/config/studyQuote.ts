export const quoteStudies = ["flow", "column", "axis", "prism", "cascade"] as const;
export type QuoteStudy = (typeof quoteStudies)[number];

export const bylineStudies = ["original", "even", "close"] as const;
export type BylineStudy = (typeof bylineStudies)[number];

export const BYLINE = {
  gapShare: { original: .6, even: .506, close: .345 },
  breakAfter: 5,
  leading: 1.25,
  base: .36,
  feather: .115,
  arrive: [.4, .55],
  fill: [[.51, .757], [.739, .97]],
  leave: [.055, .185],
} as const;

export const QUOTE = {
  flow: {
    breaks: [3, 6], bold: [], fit: .79, em: .101, leading: .99, tracking: -.064,
    top: .004, gap: .112, hold: .197, lead: .59, from: -.532, to: .056,
    overlap: .08, feather: .115, base: .365,
  },
  column: {
    breaks: [4, 7], bold: [0, 1, 2], fit: .586, em: .061, leading: 1.03, tracking: -.049,
    top: .012, gap: .098, hold: .126, lead: .595, from: -.511, to: .014,
    overlap: .09, feather: .073, base: .343,
  },
  axis: {
    breaks: [4, 5, 7], bold: [1, 3], fit: .692, em: .091, leading: 1.018, tracking: -.054,
    top: .008, gap: .113, hold: .26, lead: .6, from: -.49, to: .12,
    overlap: .155, feather: .215, base: .36,
  },
  prism: {
    breaks: [5], bold: [], fit: .985, em: .103, leading: 1.016, tracking: -.065,
    top: .02, gap: .134, hold: .205, lead: .567, from: -.465, to: .084,
    overlap: .245, feather: .054, base: .36,
  },
  cascade: {
    breaks: [3, 6], bold: [], fit: .636, em: .097, leading: 1.015, tracking: -.058,
    top: .016, gap: .112, hold: .208, lead: .52, from: -.43, to: .08,
    overlap: .68, feather: .105, base: .36,
  },
} as const;

export const QUOTE_MOTION = {
  settle: .16,
  slope: .165,
  spectrum: [.039, .074, .146],
  gain: .91,
} as const;
