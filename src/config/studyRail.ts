const arc = { stops: 3, aspect: 1.83, size: .589, gap: .041, depth: .72, bend: .093, glide: .0 } as const;
const coast = { ...arc, size: .6, gap: .036 } as const;

export const railModes = {
  tide: { stops: 3, aspect: 1.79, size: .596, gap: 0, depth: .45, bend: .138, glide: .0 },
  arc,
  invert: arc,
  coast,
  finite: { ...coast, stops: "all" },
  slide: { stops: 3, aspect: 1.94, size: .66, gap: .047, depth: .06, bend: .103, glide: .0 },
  fold: { stops: 3, aspect: 1.65, size: .491, gap: .022, depth: .0, bend: .0, glide: .0 },
  loop: { stops: 1, aspect: 1.69, size: .51, gap: .094, depth: .026, bend: .068, glide: .315 },
} as const;

export type RailMode = keyof typeof railModes;

export function railMode(value: string | undefined): value is RailMode {
  return value !== undefined && Object.hasOwn(railModes, value);
}

export function coastRail(mode: RailMode) {
  return mode === "coast" || mode === "finite";
}

export function curvedRail(mode: RailMode) {
  return mode === "arc" || mode === "tide" || mode === "invert" || coastRail(mode);
}

export const finishes = [
  { id: "matte", name: "Mat", key: "M" },
  { id: "edge", name: "Krawędź", key: "K" },
  { id: "rush", name: "Pęd", key: "P" },
] as const;

export function finishIndex(value: string | null) {
  const index = finishes.findIndex(finish => finish.id === value);
  return index < 0 ? 2 : index;
}

export const featuredRail = { mode: "finite", treatment: finishIndex("rush"), stopped: false } as const;

export const RAIL = {
  captions: {
    inlineGap: 1.65, verticalBoost: 1, focusDelay: .135, focusIn: 18, focusOut: 15,
  },
  layout: {
    head: 1.55, foot: 1.56, clearance: .95, arrows: 2.45,
    bottom: .82, maxScale: 1.06,
  },
  motion: {
    maxDt: .064, arrival: .14, scroll: 15, steer: 24, drag: 44, throw: .155,
    settle: .16, resume: .115, threshold: 5, wheelFactor: .93, lock: .115, wheelStep: .13,
    maxRoll: 2.25, impulse: 2.83, onset: .52, spring: 12.5, stop: .001,
    hitPadding: .014,
  },
  fold: {
    spine: .72, valley: .635, tip: .835, wing: .281, expand: .108, compress: .066,
    dip: .087, lift: .06, follow: 8.7,
  },
  surface: { segments: [66, 20], rounding: .042, feather: .011 },
  coast: {
    knots: 181, start: -4.5, span: 9, bias: .9, focus: .376, slope: .545,
    minSlope: .32, maxStretch: 1.16,
    transferStart: .19, transferEnd: .87, shoulder: .31, compression: .68,
    levelEnd: .68, levelScale: .76, smoothing: .19,
    flat: .153, depth: 1.92, turn: .887, scale: .89, tilt: .066, bow: .137, indent: .024,
    label: 1.29, velocity: .039, gain: .034, decay: 3.75, response: 8,
    lead: .58, unfold: .94, startLoop: .39, endLoop: .5, maxLoops: 4, rim: .245, dispersion: .0075,
    pull: .19, far: 3.27, near: -1.56,
    inkDepth: .58, inkWidth: .8,
    typeFloor: .835, typeMargin: .48, typeDrag: .2, typeEase: 3.2, gutter: .00305,
    dwell: .23, brake: 9.5, sampleMove: 9, reveal: 17,
    lock: .365, glide: .36, slow: .31, pacing: [.18, .39, .61, .82],
    snapReach: .065, snapRate: 17,
  },
  invert: {
    engage: 2.25, peak: 3.91, attack: 23, release: 8.5, delay: .022, sweep: .51, response: .21,
  },
  tide: {
    neck: .176, weight: 4.76, drift: .21, view: .055, tilt: .208, blur: .011, fringe: .0068,
  },
  arc: {
    insets: new Map<string, readonly [number, number]>([
      ["magscan", [.053, -.012]],
      ["controller-configurator", [.07, .07]],
    ]),
    flat: .29, curve: .53, arcWidth: 1.6, edge: .082, relief: .075, sideDim: .29,
    shine: .16, roll: .27, drift: .038, pulse: .035, fade: .31, retreat: .119,
  },
} as const;
