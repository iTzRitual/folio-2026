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
  section?: { ratio: number; rhythm: number; offset: number };
}

interface Sample {
  id: string;
  name: string;
  setting?: IndexType;
}

const medium = { family: "StudyKarla", font: "/folio-studies/type/Karla-500.ttf", weight: 500 };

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
      ...medium, tracking: -.032, size: .634,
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

const sectionType: IndexType = {
  ...medium, tracking: -.022, size: .63,
  noteScale: .844, noteTracking: -.014, heading: 1, inactive: .4, caption: "pair", shift: 0,
};

export const scaleStudies: readonly Sample[] = [
  { id: "before", name: "Przed" },
  {
    id: "size", name: "Rozmiar",
    setting: {
      ...sectionType, family: undefined, font: FONTS.karlaExtraBold, weight: 800, tracking: -.054,
      noteScale: 1, noteTracking: -.031, inactive: .43, caption: "column",
      section: { ratio: .66, rhythm: 1, offset: 0 },
    },
  },
  {
    id: "section", name: "Sekcja",
    setting: { ...sectionType, section: { ratio: .66, rhythm: .816, offset: -.161 } },
  },
  {
    id: "index", name: "Indeks",
    setting: {
      ...sectionType, tracking: -.012, noteScale: .81, inactive: .455,
      section: { ratio: .5, rhythm: .626, offset: -.204 },
    },
  },
  {
    id: "light", name: "Lekka",
    setting: {
      ...sectionType, family: undefined, font: FONTS.karlaLight, weight: 300, inactive: .419,
      section: { ratio: .77, rhythm: .88, offset: -.112 },
    },
  },
];

export function scaleChoice(param: string | null) {
  return scaleStudies.findIndex(({ id }) => id === param);
}

export const INDEX_TYPE = {
  kickerOffset: .1,
  gap: .8,
  noteMin: 12,
  captionOffset: .42,
  sideBearing: .016,
  lightInk: .768,
  dateInk: .877,
  suffixLift: .114,
  rowMin: 38,
  compactCaption: .347,
  inkOnPaper: .84,
  column: .338,
  raise: .035,
} as const;

export function indexTypeChoice(param: string | null) {
  return indexTypes.findIndex(({ id }) => id === param);
}
