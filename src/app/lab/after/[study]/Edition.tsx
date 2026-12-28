"use client";

import { lazy, useEffect, useMemo } from "react";
import { createPassage } from "@/components/FolioStudies/Passage/passage";
import { SpaceOpening } from "@/components/FolioStudies/Space/Opening";
import { counterpoint, interval, signature, trace } from "@/components/FolioStudies/Composition";
import { FolioStudyContext, useFolioStudy, type FolioStudy } from "@/context/FolioStudyContext";
import Home from "../../../page";
import type { EditionId } from "./editions";

const Projects = lazy(() => import("@/components/FolioStudies/Projection"));
const Backdrop = lazy(() => import("@/components/FolioStudies/Passage"));
const suite = { composition: trace, Projects, Backdrop };

const sheets = {
  signature: { composition: signature },
  interval: { composition: interval },
  counterpoint: { composition: counterpoint },
  trace: { composition: trace },
  halo: {
    composition: trace,
    Backdrop: lazy(() => import("@/components/FolioStudies/LightField").then(module => ({ default: module.Caustic }))),
  },
  raster: {
    composition: trace,
    Backdrop: lazy(() => import("@/components/FolioStudies/LightField").then(module => ({ default: module.Raster }))),
  },
  core: { Projects },
  studio: suite,
  ride: suite,
  glass: { Projects: lazy(() => import("@/components/FolioStudies/Projection").then(module => ({ default: module.Through }))) },
} satisfies Record<EditionId, FolioStudy>;

function Sheet({ id }: { id: EditionId }) {
  const opening = useFolioStudy();
  const passage = useMemo(() => id === "studio" || id === "ride" ? createPassage(id) : undefined, [id]);
  const study = useMemo(() => ({ ...opening, ...sheets[id], passage }), [opening, id, passage]);
  useEffect(() => () => passage?.dispose(), [passage]);
  return <FolioStudyContext.Provider value={study}><Home /></FolioStudyContext.Provider>;
}

export function Edition({ id }: { id: EditionId }) {
  return <SpaceOpening><Sheet id={id} /></SpaceOpening>;
}
