import { lazy } from "react";
import type { FolioStudy } from "@/context/FolioStudyContext";

export const spaceStudy: FolioStudy = {
  Hero: lazy(() => import("@/components/FolioStudies/Space")),
  Film: lazy(() => import("@/components/FolioStudies/Optic")),
  hideMobileOrbit: true,
  heroAberration: "full",
};
