import { portraitDesk } from "./mobileComposition";
import { restoredPlace, startsInStudio } from "./readingEntry";

export function deferStudio() {
  if (typeof window === "undefined" || !portraitDesk(innerWidth, innerHeight)) return false;
  if (location.pathname.startsWith("/projects/")) return true;
  return location.pathname === "/" && !startsInStudio() && !restoredPlace()?.y;
}
