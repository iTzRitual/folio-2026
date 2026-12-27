"use client";

import { lazy } from "react";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import imprint from "@/components/FolioStudies/Imprint";
import Home from "../../../page";
import type { StudyId } from "./studies";

const studies: Record<StudyId, FolioStudy> = {
  solo: { hideOrbit: true },
  prism: { Hero: lazy(() => import("@/components/FolioStudies/Prism")) },
  offset: { Hero: lazy(() => import("@/components/FolioStudies/Offset")) },
  optic: { Film: lazy(() => import("@/components/FolioStudies/Optic")) },
  imprint: { loopShader: imprint },
};

export function Study({ id }: { id: StudyId }) {
  return (
    <FolioStudyContext.Provider value={studies[id]}>
      <Home />
    </FolioStudyContext.Provider>
  );
}
