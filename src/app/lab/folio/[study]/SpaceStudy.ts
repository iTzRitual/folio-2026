import { lazy } from "react";
import { spaceHero } from "@/components/FolioStudies/Space/Opening";
import type { FolioStudy } from "@/context/FolioStudyContext";

export const spaceStudy: FolioStudy = {
  ...spaceHero,
  Film: lazy(() => import("@/components/FolioStudies/Optic")),
  hideMobileOrbit: true,
};
