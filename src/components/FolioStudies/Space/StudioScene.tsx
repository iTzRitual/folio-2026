"use client";

import { lazy, useEffect, useMemo, type ComponentProps } from "react";
import Scene from "@/components/Scene";
import { FolioStudyContext, useFolioStudy, type FolioStudy } from "@/context/FolioStudyContext";
import { createPassage } from "../Passage/passage";
import { studioEntrance } from "../Passage/Pieces";
import { bylineLayout } from "../Quote/Byline";

const Backdrop = lazy(() => import("../Passage"));
const composition = bylineLayout("even");

export default function StudioScene(props: ComponentProps<typeof Scene>) {
  const opening = useFolioStudy();
  const passage = useMemo(() => createPassage("studio", false, studioEntrance), []);
  const studio = useMemo<FolioStudy>(() => ({
    ...opening,
    composition,
    caption: [],
    Backdrop,
    passage,
  }), [opening, passage]);
  useEffect(() => () => passage.dispose(), [passage]);
  return <FolioStudyContext.Provider value={studio}><Scene {...props} /></FolioStudyContext.Provider>;
}
