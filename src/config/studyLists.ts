export const listStudies = [
  { id: "plain", name: "Wyjściowa" },
  { id: "splice", name: "Wstawka" },
  { id: "reverse", name: "Rewers" },
  { id: "expand", name: "Rozwinięcie" },
  { id: "counter", name: "Licznik" },
  { id: "point", name: "Punkt" },
] as const;

export type ListStudy = (typeof listStudies)[number]["id"];
export type ListStyle = Exclude<ListStudy, "plain">;

export function listIndex(param: string | null) {
  return Math.max(0, listStudies.findIndex(({ id }) => id === param));
}

export const INDEX = {
  body: {
    end: .554, pictureX: .795, pictureY: .344, limit: .283,
    figure: 1.22, note: .76, minNote: 12, inactive: .56, inactiveLight: .82,
    pitch: 1.62, single: 1.29, gap: .6, dot: .395, caption: 1.08,
    hanging: { plain: 0, splice: 0, reverse: .8, expand: 0, counter: 2.4, point: .97 },
  },
  column: .396,
  note: .0139,
  noteTracking: -.031,
  noteMin: 13,
  noteMax: .3,
  ease: 15.5,
  snap: .00025,
  thin: .011,
  labelInk: .006,
  splice: {
    size: .79, tracking: -.055, space: .167, cap: 1.37, height: .711,
    raised: .19, inactive: .4,
  },
  reverse: {
    size: .623, tracking: -.045, inset: .369, height: .92, inactive: .9,
  },
  expand: {
    size: .928, tracking: -.05, secondary: .67, extra: .77, lift: .223,
    baseline: .445, inactive: .47,
  },
  counter: {
    size: .49, tracking: -.046, column: .321, number: 1.88,
    baseline: .239, lift: .145, inactive: .405,
  },
  point: {
    size: .913, tracking: -.054, inset: .52, lift: .166,
    baseline: .393, diameter: .259, inactive: .43, refraction: .48,
  },
} as const;
