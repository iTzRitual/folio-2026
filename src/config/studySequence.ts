export const sequenceStudies = [
  { id: "panorama", name: "Panorama" },
] as const;

export type Sequence = typeof sequenceStudies[number]["id"];

export function sequenceIndex(id: string | null) {
  return sequenceStudies.findIndex(item => item.id === id);
}

export const SEQUENCE = {
  index: {
    row: 2.38, note: .74, minNote: 12, dot: .36, inset: .72,
    dark: .58, light: .78, captions: 1.06, arrival: 14, gap: 1.76,
  },
  motion: {
    frame: .055, pointer: 6.4, speed: 14.5, impulse: 8.5, tug: .36,
    threshold: .092, stop: .0012, startVideo: .24, poster: .61,
  },
  panorama: {
    filmTop: 3.62, height: .965, aspect: 1.81, limit: .72,
    segments: [84, 18], space: .022, radius: .046, arrival: .82, depth: .385,
  },
} as const;
