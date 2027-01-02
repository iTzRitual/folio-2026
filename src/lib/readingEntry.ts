import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { readingPosition, readingTarget, type ReadingPage } from "./readingPosition";
import { scrollTimeline } from "./scrollLoop";

export type ReadingPlace = {
  url: string;
  width: number;
  height: number;
  y: number;
  active?: number;
  studio?: boolean;
  progress?: number;
};

const placeKey = "folio:reading";

const anchors = DETAILS_SECTION_KEYS.map(key => ({
  key,
  slug: DETAILS_SECTION_HEADINGS[key].toLowerCase().replace(/\?$/, "").replaceAll(" ", "-"),
}));

function timeline({ height, layout }: ReadingPage) {
  return scrollTimeline(height, layout.overflow / height, false);
}

function studioStop(name: string) {
  if (name === "desk" || name === "studio") return "desk";
  if (name === "cv" || name === "contact") return "contact";
}

export function startsInStudio() {
  if (typeof window === "undefined" || location.pathname !== "/") return false;
  const place = restoredPlace();
  return place ? !!place.studio : !!studioStop(location.hash.slice(1).toLowerCase());
}

export function linkPosition(page: ReadingPage, hash: string, project?: string) {
  const name = hash.slice(1).toLowerCase();
  if (name === "hero" || name === "top") return 0;
  const stop = studioStop(name);
  if (stop) return Math.round(timeline(page)[stop]);
  const section = name === "about" ? "bio" : anchors.find(({ key, slug }) => name === key || name === slug)?.key;
  if (!section) return;
  const index = section === "projects" ? projectsData.findIndex(item => item.slug === project) : -1;
  return readingTarget(page, section, 0, index < 0 ? undefined : index);
}

export function resumePosition(place: ReadingPlace, current: ReadingPage, measure: (width: number, height: number) => ReadingPage) {
  const { width, height, y, active } = place;
  if (width === current.width && height === current.height) return y;
  const source = measure(width, height);
  const old = timeline(source);
  const next = timeline(current);
  if (y >= old.desk - 1) return Math.round(next.desk + (y - old.desk) * current.height / height);
  return Math.round(readingPosition(source, current, y, active) ?? next.desk);
}

export function entrySurface(page: ReadingPage, y: number) {
  const { revealStart, reveal, desk, loopStart } = timeline(page);
  if (y >= desk - 1 && y <= loopStart) return "studio";
  return y > revealStart + reveal * CONFIG.workstation.BROWSER_REVEAL_START ? "scene" : "section";
}

export function restoredPlace(): ReadingPlace | undefined {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (navigation?.type !== "reload" && navigation?.type !== "back_forward") return;
  try {
    const saved = sessionStorage.getItem(placeKey);
    if (!saved) return;
    const place = JSON.parse(saved) as ReadingPlace;
    if (place.url === location.href && place.width > 0 && place.height > 0 && Number.isFinite(place.y)) return place;
  } catch {
    return;
  }
}

export function trackReading(snapshot: () => Omit<ReadingPlace, "url"> | undefined) {
  const save = () => {
    const place = snapshot();
    if (!place) return;
    try {
      sessionStorage.setItem(placeKey, JSON.stringify({ ...place, url: location.href }));
    } catch {
      return;
    }
  };
  const hidden = () => { if (document.hidden) save(); };
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", hidden);
  return () => {
    window.removeEventListener("pagehide", save);
    document.removeEventListener("visibilitychange", hidden);
  };
}
