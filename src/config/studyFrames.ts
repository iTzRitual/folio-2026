export const frameStudies = [
  { id: "visor", name: "Wizjer" },
  { id: "profile", name: "Profil" },
  { id: "cut", name: "Przekrój" },
  { id: "ribbon", name: "Taśma" },
  { id: "print", name: "Afisz" },
] as const;

export type FrameStudy = (typeof frameStudies)[number]["id"];

export const profileStudies = [
  { id: "profile", name: "Profil" },
  { id: "clear", name: "Szkło" },
  { id: "scatter", name: "Widmo" },
  { id: "diffuse", name: "Poświata" },
] as const;

export type ProfileStudy = (typeof profileStudies)[number]["id"];

export function profileIndex(param: string | null, delta = 0) {
  const found = profileStudies.findIndex(({ id }) => id === param);
  const size = profileStudies.length;
  return ((Math.max(0, found) + delta) % size + size) % size;
}

export const closeProfile = {
  angle: -1.137, pitch: .057, roll: .068, turn: .135, nod: .101, lean: .035,
  center: .251, scale: .766, width: .994, inspect: 1.052, top: -.008, left: -.468,
  distance: 4.65, advance: .214, margin: .003, extent: .388, toEdge: .22,
  gutter: .039, centerY: .014, parallax: .02, settle: .016,
  rest: .017, yawStep: .064, tiltStep: .071, plateWidth: 2.74,
} as const;

export function frameIndex(param: string | null, delta = 0) {
  const pos = Math.max(0, frameStudies.findIndex(({ id }) => id === param));
  const size = frameStudies.length;
  return ((pos + delta) % size + size) % size;
}

export const framePoses = {
  visor: {
    angle: -.342, pitch: .137, roll: -.027, turn: .39, nod: .078, lean: .04,
    center: 0, scale: 1.01, width: .793, inspect: .994, top: .038, left: -.018,
  },
  profile: {
    angle: -1.132, pitch: .081, roll: .072, turn: .228, nod: .106, lean: .029,
    center: .296, scale: .766, width: .846, inspect: .976, top: -.013, left: -.223,
  },
  print: {
    angle: -.607, pitch: .184, roll: .109, turn: .395, nod: .13, lean: .06,
    center: 0, scale: .432, width: 1.14, inspect: 1.23, top: .014, left: -.058,
    hover: [.77, .98], aspect: 16 / 9, rest: [.45, -.292], size: [.8, .91],
  },
  reach: [.18, .68],
  rise: 7.3,
  ease: 5.85,
  cursor: 9.1,
  maxSpan: .51,
  enter: .58,
} as const;
