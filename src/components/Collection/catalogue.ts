import type { WebGLRenderer } from "three";
import { CONFIG } from "@/config/constants";
import { jacketStock } from "./jacketStock";
import sleeves from "./sleeves.json";

const root = "/textures/pressings/";

export const catalogue = sleeves.map(album => ({
  ...album,
  sides: album.sides ?? Array.from({ length: album.media.length*2 }, (_,i) => String.fromCharCode(65+i)),
  rpm: album.rpm ?? CONFIG.workstation.VINYL.RPM,
  file: root + album.id + "/front.webp",
  side: jacketStock[album.id].size / 1000,
  depth: album.mm / jacketStock[album.id].size,
}));

export const shelfLayout = {
  source: root + "shelf.webp",
  columns: Math.ceil(Math.sqrt(catalogue.length)),
  size: 400,
  bleed: 4,
};

export const featuredRecord = catalogue.findIndex(album => album.file === CONFIG.workstation.RECORD_COVER_URL);

type Print = {
  name: string;
  left: string;
  right?: string;
  hinged?: boolean;
  poster?: "portrait" | "landscape";
  reverse?: string;
};

function printSequence(album: Album, record: number) {
  const sheets: Print[] = [];
  if (album.prints.includes("insideL") && album.prints.includes("insideR")) {
    sheets.push({ name: "Gatefold", left: "insideL", right: "insideR", hinged: true });
  }
  const insert = "inner" + (record + 1);
  if (album.prints.includes(insert + "a")) {
    const reverse = album.prints.includes(insert + "b");
    const box = album.format === "box";
    sheets.push({
      name: box ? "Box" : "Inner sleeve", left: box ? "front" : insert + "a",
      right: box ? insert + "a" : reverse ? insert + "b" : undefined,
    });
  }
  for (const [key, name] of [["credits","Credits"],["lenticular","Print"],["insert1","Insert I"],["insert3","Insert II"]]) {
    if (album.prints.includes(key)) {
      sheets.push({ name, left: key, right: key === "insert1" ? "insert2" : key === "insert3" ? "insert4" : undefined });
    }
  }
  if (album.prints.includes("poster")) sheets.push({ name: "Poster", left: "poster", poster: "portrait" });
  if (album.prints.includes("posterA") && album.prints.includes("posterB")) {
    sheets.push({ name: "Poster A", poster: "landscape", left: "posterA", reverse: "posterB" });
    sheets.push({ name: "Poster B", poster: "landscape", left: "posterB", reverse: "posterA" });
  }
  return sheets.map(page => ({
    ...page,
    right: page.right && album.prints.includes(page.right) ? page.right : undefined,
  }));
}

const sequences = new Map(catalogue.map(album => [album,album.media.map((_,n) => printSequence(album,n))]));

export function leaves(album: Album, record: number) {
  return sequences.get(album)?.[record] ?? [];
}

export function printFile(index: number, surface: string) {
  const album = catalogue[index];
  if (surface === "front") return album.file;
  return album.prints.includes(surface) ? root + album.id + "/" + surface + ".webp" : undefined;
}

export function appleAlbum(index: number, part = 0) {
  return catalogue[index]?.apple[part];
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
    width: .856,
    height: .702,
    offset: .979,
  },
};
