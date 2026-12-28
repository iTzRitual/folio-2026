import { useSyncExternalStore } from "react";
import { frameIndex, frameStudies, profileIndex, profileStudies } from "@/config/studyFrames";
import { indexTypeChoice, indexTypes, scaleChoice, scaleStudies } from "@/config/studyIndexType";
import { listIndex, listStudies } from "@/config/studyLists";
import { sequenceIndex, sequenceStudies } from "@/config/studySequence";
import { finishIndex } from "@/config/studyRail";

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
  const query = new URLSearchParams(location.search);
  return scaleChoice(query.get("scale")) >= 0 ? profileIndex(query.get("glass")) : frameIndex(query.get("variant"));
}

export function useFrameChoice() {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

function currentList() {
  const query = new URLSearchParams(location.search);
  if (scaleChoice(query.get("scale")) >= 0) return listIndex(query.get("list") === "splice" ? "splice" : "point");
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

function currentScale() {
  return scaleChoice(new URLSearchParams(location.search).get("scale"));
}

export function useScaleChoice() {
  return useSyncExternalStore(subscribe, currentScale, () => -1);
}

function currentSequence() {
  return sequenceIndex(new URLSearchParams(location.search).get("sequence"));
}

export function useSequenceChoice() {
  return useSyncExternalStore(subscribe, currentSequence, () => -1);
}

export function chooseSequence(index: number) {
  choose("sequence", sequenceStudies[index]?.id);
}

function finish() {
  return finishIndex(new URLSearchParams(location.search).get("finish"));
}

function paused() {
  return new URLSearchParams(location.search).get("pause") === "1";
}

function straightenExit() {
  return new URLSearchParams(location.search).get("exit") !== "curve";
}

function roundedProfile() {
  return new URLSearchParams(location.search).get("profile") !== "original";
}

export function toggleProfile() {
  choose("profile", roundedProfile() ? "original" : "rounded");
}

export function useCoastOptions() {
  const treatment = useSyncExternalStore(subscribe, finish, () => finishIndex(null));
  const stopped = useSyncExternalStore(subscribe, paused, () => false);
  const straighten = useSyncExternalStore(subscribe, straightenExit, () => true);
  const rounded = useSyncExternalStore(subscribe, roundedProfile, () => true);
  return { treatment, stopped, straighten, rounded };
}

export function chooseFinish(id: string) {
  choose("finish", id);
}

export function toggleCoast(finite: boolean) {
  if (finite) choose("exit", straightenExit() ? "curve" : "flat");
  else choose("pause", paused() ? "0" : "1");
}

function choose(key: string, value?: string) {
  if (!value) return;
  const url = new URL(location.href);
  if (url.searchParams.get(key) === value) return;
  url.searchParams.set(key, value);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event(event));
}

export function chooseScale(index: number) {
  choose("scale", scaleStudies[index]?.id);
}

export function chooseType(index: number) {
  choose("type", indexTypes[index]?.id);
}

export function chooseList(index: number) {
  choose("list", listStudies[index]?.id);
}

export function stepChoice(delta: number) {
  const url = new URL(location.href);
  if (currentScale() >= 0) {
    const index = profileIndex(url.searchParams.get("glass"), delta);
    choose("glass", profileStudies[index].id);
    return;
  }
  const index = frameIndex(url.searchParams.get("variant"), delta);
  choose("variant", frameStudies[index].id);
}
