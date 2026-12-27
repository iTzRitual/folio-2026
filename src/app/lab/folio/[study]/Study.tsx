"use client";

import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import Home from "../../../page";
import type { StudyId } from "./studies";

const studies: Record<StudyId, FolioStudy> = {
  solo: { hideOrbit: true },
};

export function Study({ id }: { id: StudyId }) {
  return (
    <FolioStudyContext.Provider value={studies[id]}>
      <Home />
    </FolioStudyContext.Provider>
  );
}
