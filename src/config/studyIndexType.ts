import { FONTS } from "./constants";

export interface IndexType {
  font: string;
  weight: number;
  family?: string;
  tracking: number;
  size: number;
  noteScale: number;
  noteTracking: number;
  heading: number;
  inactive: number;
  caption: "pair" | "column" | "caps";
  shift: number;
}

interface Sample {
  id: string;
  name: string;
  setting?: IndexType;
}

export const indexTypes: readonly Sample[] = [
  { id: "original", name: "Punkt" },
  {
    id: "air", name: "Lekka",
    setting: {
      font: FONTS.karlaLight, weight: 300, tracking: -.018, size: .73,
      noteScale: .92, noteTracking: -.017, heading: .77, inactive: .31, caption: "column", shift: 0,
    },
  },
  {
    id: "medium", name: "Medium",
    setting: {
      family: "StudyKarla", font: "/folio-studies/type/Karla-500.ttf", weight: 500, tracking: -.032, size: .634,
      noteScale: .94, noteTracking: -.018, heading: .762, inactive: .37, caption: "pair", shift: 0,
    },
  },
  {
    id: "round", name: "Szeroka",
    setting: {
      family: "StudySyne", font: "/folio-studies/type/Syne-540.ttf", weight: 540, tracking: -.02, size: .69,
      noteScale: .94, noteTracking: -.012, heading: .69, inactive: .34, caption: "pair", shift: 0,
    },
  },
  {
    id: "label", name: "Metryka",
    setting: {
      family: "StudyDMSans", font: "/folio-studies/type/DMSans-400.ttf", weight: 400, tracking: -.03, size: .694,
      noteScale: .806, noteTracking: .03, heading: .721, inactive: .405, caption: "caps", shift: 0,
    },
  },
  {
    id: "serif", name: "Antykwa",
    setting: {
      family: "StudyNewsreader", font: "/folio-studies/type/Newsreader-410.ttf", weight: 410, tracking: -.025, size: .74,
      noteScale: .956, noteTracking: -.008, heading: .724, inactive: .4, caption: "pair", shift: -.074,
    },
  },
];

export const INDEX_TYPE = {
  kickerOffset: .1,
  gap: .8,
  noteMin: 12,
  captionOffset: .42,
  sideBearing: .016,
  lightInk: .768,
  dateInk: .877,
  suffixLift: .114,
} as const;

export function indexTypeChoice(param: string | null) {
  return indexTypes.findIndex(({ id }) => id === param);
}
