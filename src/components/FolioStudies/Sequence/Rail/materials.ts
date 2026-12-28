import { projectsData } from "@/data/content";

export interface Sample {
  still: string;
  box: readonly [number, number, number, number];
  focus: readonly [number, number, number];
}

const feature = (still: string): Sample => ({
  still, box: [0, 0, 1, 1], focus: [.5, .5, 1],
});

const collage: Sample[] = [
  {
    still: "/media/projects/galactic-reborn/flight.webp",
    box: [0, 0, .58, 1], focus: [.785, .458, 1.61],
  },
  {
    still: "/media/projects/galactic-reborn/chart.webp",
    box: [.598, 0, .402, .48], focus: [.645, .55, 1.395],
  },
  {
    still: "/media/projects/galactic-reborn-litepaper/map.webp",
    box: [.598, .512, .402, .488], focus: [.5, .5, 1],
  },
];

export function joinPlate(sample: Sample): Sample {
  const [x, y, w, h] = sample.box;
  if (h === 1) return sample;
  const seam = collage[0].box[2];
  return { ...sample, box: [seam, y ? .5 : 0, x + w - seam, .5] };
}

export const reel = projectsData.map(project => ({
  project, plates: project.slug === "galactic-reborn" ? collage : [feature(project.preview)],
}));
