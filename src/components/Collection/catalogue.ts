import type { WebGLRenderer } from "three";
import { CONFIG } from "@/config/constants";
import sleeves from "./sleeves.json";

export const catalogue = [
  {
    id: "one-love",
    title: "One Love",
    artist: "The Prodigy",
    year: 1993,
    color: "#78B9FA",
    file: CONFIG.workstation.RECORD_COVER_URL,
  },
  ...sleeves.map(album => ({ ...album, file: "/folio-studies/sleeves/" + album.file })),
];

const releases: Readonly<Record<string, string | undefined>> = {
  "one-love": "pl/album/one-love-ep/314228966",
};

export function appleAlbum(index: number) {
  return releases[catalogue[index]?.id];
}

export type Edition = "a" | "b" | "c" | "d" | "e";
export type Album = typeof catalogue[number];

function selectedEdition() {
  if (process.env.NODE_ENV !== "development" && process.env.NEXT_PUBLIC_FOLIO_STUDIES !== "1") return "f";
  return new URLSearchParams(location.search).get("vinyl") ?? "f";
}

export function kineticEdition() {
  return selectedEdition() === "f";
}

export function edition(): Edition {
  const name = selectedEdition();
  if (name === "a" || name === "b" || name === "c" || name === "d" || name === "e") return name;
  return "d";
}

export const inFront = new WeakSet<WebGLRenderer>();
export const geometry = {
  field: 34,
  camera: 3.8,
  thickness: .015,
  inner: .98,
  dragScale: .31,
  approach: 1.24,
  retreat: .94,
  openSeconds: .84,
  returnSeconds: .57,
  wheelStep: 182,
  wheelCatch: 128,
  lightReach: .075,
  shelf: { surface: -.379, depth: CONFIG.workstation.CABINET_SIZE.z * .5 },
  landing: { contact: .651, release: .785 },
  browse: {
    lead: .09,
    lift: .52,
    finish: 1.08,
    rest: .26,
    pull: .228,
    distance: .72,
    extension: .108,
    bend: .178,
    commit: .42,
  },
  print: {
    spin: 3.65,
    maxRelease: 5.2,
    drag: 1.53,
    exposure: .80,
    extract: .765,
    width: .856,
    height: .702,
    offset: .979,
  },
};
