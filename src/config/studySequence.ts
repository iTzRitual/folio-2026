export const sequenceStudies = [
  { id: "panorama", name: "Panorama" },
  { id: "match", name: "Styk" },
  { id: "slide", name: "Przejazd" },
  { id: "loop", name: "Pasmo" },
  { id: "corner", name: "Narożnik" },
  { id: "cursors", name: "Kursory" },
  { id: "fold", name: "Harmonijka" },
  { id: "arc", name: "Panorama II" },
  { id: "tide", name: "Wstęga" },
  { id: "invert", name: "Inwersja" },
  { id: "coast", name: "H+" },
  { id: "finite", name: "H+ · 5" },
] as const;

export const sequenceKey = (index: number) => index === 11 ? "F" : index === 10 ? "X" : String((index + 1) % 10);

export type Sequence = typeof sequenceStudies[number]["id"];
export type IndexSequence = "panorama" | "match";

export function sequenceIndex(id: string | null) {
  return sequenceStudies.findIndex(item => item.id === id);
}

export const SEQUENCE = {
  index: {
    row: 2.38, dot: .36, inset: .72,
    dark: .58, light: .78, arrival: 14, gap: 1.76,
  },
  motion: {
    frame: .055, pointer: 6.4, speed: 14.5, impulse: 8.5, tug: .36,
    threshold: .092, stop: .0012, startVideo: .24, poster: .61,
  },
  panorama: {
    filmTop: 3.62, height: .965, aspect: 1.81, limit: .72,
    segments: [84, 18], space: .022, radius: .046, arrival: .82, depth: .385,
  },
  match: { height: 1.095, aspect: 1.6, fold: 2.64, foldInset: 3.08, edge: .89 },
} as const;

const first = { frame: -1, at: 0, focus: [.5, .50, .79, .79] };
const chart = { frame: 0, at: 7, focus: [.617, .565, .895, .895] };
const record = { frame: 1, at: 10, focus: [.559, .411, .576, .365] };
const ring = { frame: 2, at: 7, focus: [.313, .527, .571, .46] };
const orbit = { frame: 3, at: 10, focus: [.18, .554, .578, .496] };
const stick = { frame: -1, at: 0, focus: [.58, .486, .22, .22] };

export const MATCH = {
  files: [
    "/media/projects/galactic-reborn/chart.webp",
    "/media/projects/folio-2026/record.webp",
    "/media/projects/sparkball/ring.webp",
    "/media/projects/sparkball/orbit.webp",
  ],
  cuts: [
    [{ ...first, focus: [.508, .33, .615, .61] }, { ...first, focus: [.356, .374, .68, .68] }],
    [chart, record],
    [record, ring],
    [orbit, stick],
  ],
  first, duration: .93, impatient: .24, radius: .052, swing: .024, enter: .7,
} as const;
