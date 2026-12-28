"use client";

import { lazy, useEffect, useMemo, type ComponentProps } from "react";
import Scene from "@/components/Scene";
import { FolioStudyContext, useFolioStudy, type FolioStudy } from "@/context/FolioStudyContext";
import { corners } from "../Composition";
import { createPassage } from "../Passage/passage";
import { studioEntrance } from "../Passage/Pieces";

const Backdrop = lazy(() => import("../Passage"));

export default function StudioScene(props: ComponentProps<typeof Scene>) {
  const opening = useFolioStudy();
  const passage = useMemo(() => createPassage("studio", false, studioEntrance), []);
  const studio = useMemo<FolioStudy>(() => ({
    ...opening,
    composition: corners,
    caption: [],
    Backdrop,
    passage,
  }), [opening, passage]);
  useEffect(() => () => passage.dispose(), [passage]);
  return <FolioStudyContext.Provider value={studio}><Scene {...props} /></FolioStudyContext.Provider>;
}
