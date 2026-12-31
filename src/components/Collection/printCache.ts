import type { WebGLRenderer } from "three";
import { CONFIG } from "@/config/constants";
import { catalogue, leaves, printFile, shelfLayout } from "./catalogue";
import type { Journey } from "./journey";
import { photo } from "./photo";

type Photo = ReturnType<typeof photo>;
const limit = CONFIG.workstation.VINYL.COLLECTION.FACE_LIMIT;

export function printCache() {
  const editions = new Map<number, Map<string, Photo>>();
  const uploaded = new WeakSet<Photo>();
  const spines = photo("/textures/pressings/spines.webp", "Record spines");
  let revision = 0;
  const sheet = photo(shelfLayout.source, "Record covers", false, () => { revision++; });

  function get(index: number, face: string) {
    const print = editions.get(index)?.get(face);
    return print && uploaded.has(print) ? print : undefined;
  }

  function order(index: number) {
    const album = catalogue[index];
    const prints = editions.get(index) ?? new Map<string, Photo>();
    editions.delete(index);
    editions.set(index, prints);
    if (editions.size > limit) {
      const oldest = editions.keys().next().value!;
      for (const print of editions.get(oldest)!.values()) print.dispose();
      editions.delete(oldest);
      revision++;
    }
    return (face?: string) => {
      if (!face || prints.has(face)) return;
      const path = printFile(index,face);
      if (!path) return;
      const print = photo(path, album.title, true);
      prints.set(face,print);
      print.load();
    };
  }

  function request(index: number, state: Journey) {
    const load = order(index);
    load("front");
    const { media, format } = catalogue[index];
    const close = index === state.selected && (state.inspecting || state.zoom > 0 || state.changing);
    if (!close && format !== "window" && format !== "twin") return;
    if (close) load("back");
    if (format === "window") load("frontEmpty");
    const prime = index === state.selected ? state.wanted : 0;
    for (let offset=0; offset<media.length; offset++) {
      const i = (prime + offset) % media.length;
      const side = i + 1;
      load("label" + side + "a");
      load("label" + side + "b");
      if (media[i] === "marble") load("disc" + side + "a");
    }
    if (state.spreading || state.openAmount > 0) {
      const pages = leaves(catalogue[index],prime);
      for (const page of [pages[state.sleevePage],pages[state.page]]) {
        if (page) {
          load(page.left);
          load(page.right);
          load(page.reverse);
        }
      }
    }
  }

  function update(gl: WebGLRenderer, state: Journey) {
    const current = state.selected;
    const adjacent = state.sourceSlot >= 0 ? state.sourceSlot : state.hovering;
    if (state.opened < 1 && !state.changing && state.original !== current) request(state.original,state);
    if (adjacent >= 0 && adjacent !== current && !state.inspecting && !state.returning) request(adjacent,state);
    const companion = state.companion();
    if (companion >= 0 && companion !== current) request(companion,state);
    request(current,state);
    let decode = true;
    let upload = true;
    if (spines.ready() && !uploaded.has(spines)) {
      gl.initTexture(spines.texture);
      uploaded.add(spines);
      revision++;
      upload = false;
    }
    for (const batch of Array.from(editions.values()).reverse()) {
      for (const print of batch.values()) {
        if (uploaded.has(print)) continue;
        if (decode && print.decode()) decode = false;
        if (upload && print.ready()) {
          gl.initTexture(print.texture);
          uploaded.add(print);
          revision++;
          upload = false;
        }
        if (!decode && !upload) return revision;
      }
    }
    return revision;
  }

  function dispose() {
    for (const batch of editions.values()) for (const print of batch.values()) print.dispose();
    editions.clear();
    sheet.dispose();
    spines.dispose();
  }

  return { update, get, spines, sheet, dispose };
}

export type PrintCache = ReturnType<typeof printCache>;
