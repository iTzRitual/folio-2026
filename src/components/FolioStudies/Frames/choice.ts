import { useSyncExternalStore } from "react";
import { frameIndex, frameStudies } from "@/config/studyFrames";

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

export function stepChoice(delta: number) {
  const url = new URL(location.href);
  const index = frameIndex(url.searchParams.get("variant"), delta);
  url.searchParams.set("variant", frameStudies[index].id);
  history.replaceState(null, "", url);
  window.dispatchEvent(new Event(event));
}
