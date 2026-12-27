import { CONFIG } from "@/config/constants";

export function projectDirection(search: string) {
  const value = new URLSearchParams(search).get("gallery");
  return value === "a" || value === "b" || value === "c" || value === "cv" ? value : null;
}

export type ProjectDirection = ReturnType<typeof projectDirection>;

export function cvFilmStyle(search: string) {
  if (projectDirection(search) !== "cv") return null;
  const query = new URLSearchParams(search);
  if (query.get("frame") === "cyber") return "cyber";
  return query.get("edge") === "echo" ? "echo" : "glass";
}

export function hasCyberFrame(search: string) {
  return cvFilmStyle(search) === "cyber";
}

export function previewPacing(search: string) {
  return projectDirection(search) !== null && new URLSearchParams(search).get("pace") === "edit";
}

const G = CONFIG.projectGallery;
const { CAMERA_REST_Z, DETAILS_GROUP_Z } = CONFIG.scene;
export const projectProjection = CAMERA_REST_Z / (CAMERA_REST_Z - DETAILS_GROUP_Z);

export function galleryExposure(top: number, height: number, fold: number, viewport: number) {
  return Math.max(0, Math.min(top + height, viewport) - Math.max(fold, top)) / height;
}

export function advanceEntrance(previous: number, visible: number, dt: number, reduced: boolean, signal: boolean) {
  if (visible <= 0) return 0;
  if (reduced) return 1;
  if (!previous && visible < (signal ? G.SIGNAL_VISIBLE : G.ENTER_VISIBLE)) return 0;
  return Math.min(1, previous + Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA) / G.ARRIVAL);
}
