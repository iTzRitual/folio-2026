import { useSyncExternalStore } from "react";
import { frameIndex, frameStudies } from "@/config/studyFrames";
import { indexTypeChoice, indexTypes } from "@/config/studyIndexType";
import { listIndex, listStudies } from "@/config/studyLists";

const event = "folio-frame-change";

function subscribe(change: () => void) {
  window.addEventListener(event, change);
  window.addEventListener("popstate", change);
  return () => {
    window.removeEventListener(event, change);
    window.removeEventListener("popstate", change);
  };
}

function snapshot() {
  return frameIndex(new URLSearchParams(location.search).get("variant"));
}

export function useFrameChoice() {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

function currentList() {
  const query = new URLSearchParams(location.search);
  return listIndex(indexTypeChoice(query.get("type")) < 0 ? query.get("list") : "point");
}

export function useListChoice() {
  return useSyncExternalStore(subscribe, currentList, () => 0);
}

function currentType() {
  return indexTypeChoice(new URLSearchParams(location.search).get("type"));
}

export function useTypeChoice() {
  return useSyncExternalStore(subscribe, currentType, () => -1);
}

export function chooseType(index: number) {
  const next = indexTypes[index];
  if (!next || index === currentType()) return;
  const url = new URL(location.href);
  url.searchParams.set("type", next.id);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event(event));
}

export function chooseList(index: number) {
  const next = listStudies[index];
  if (!next || index === currentList()) return;
  const url = new URL(location.href);
  url.searchParams.set("list", next.id);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event(event));
}

export function stepChoice(delta: number) {
  const url = new URL(location.href);
  const index = frameIndex(url.searchParams.get("variant"), delta);
  url.searchParams.set("variant", frameStudies[index].id);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event(event));
}
