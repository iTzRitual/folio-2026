"use client";

import { lazy, useEffect, useMemo } from "react";
import { counterpoint, interval, signature, trace } from "@/components/FolioStudies/Composition";
import { prefaces } from "@/components/FolioStudies/Composition/measure";
import { quoteLayout } from "@/components/FolioStudies/Quote";
import { bylineLayout } from "@/components/FolioStudies/Quote/Byline";
import { createPassage } from "@/components/FolioStudies/Passage/passage";
import { prism } from "@/components/FolioStudies/Passage/prism";
import { fracture, burst, phosphor, impulse, signal } from "@/components/FolioStudies/Passage/Pieces";
import { sync } from "@/components/FolioStudies/Passage/sync";
import { SpaceOpening } from "@/components/FolioStudies/Space/Opening";
import { FolioStudyContext, useFolioStudy, type FolioStudy } from "@/context/FolioStudyContext";
import { afterCopy } from "@/data/afterCopy";
import { projectsData } from "@/data/content";
import { useSequenceChoice } from "@/components/FolioStudies/Frames/choice";
import { sequenceStudies } from "@/config/studySequence";
import { railMode, railModes } from "@/config/studyRail";
import Home from "../../../page";
import type { EditionSpec } from "./editions";

const rooms = lazy(() => import("@/components/FolioStudies/Passage"));
const frameStudies = lazy(() => import("@/components/FolioStudies/Frames"));
const backgrounds = {
  plain: undefined,
  halo: lazy(() => import("@/components/FolioStudies/LightField").then(module => ({ default: module.Caustic }))),
  raster: lazy(() => import("@/components/FolioStudies/LightField").then(module => ({ default: module.Raster }))),
  studio: rooms,
  wake: rooms,
  ride: rooms,
};
const projections = {
  current: undefined,
  core: lazy(() => import("@/components/FolioStudies/Projection")),
  glass: lazy(() => import("@/components/FolioStudies/Projection").then(module => ({ default: module.Through }))),
  focus: lazy(() => import("@/components/FolioStudies/Projection").then(module => ({ default: module.Focus }))),
  spectrum: lazy(() => import("@/components/FolioStudies/Projection").then(module => ({ default: module.Spectrum }))),
};
const layouts = { signature, interval, counterpoint, trace, space: undefined };
const edit = prefaces(afterCopy.edit);

function compose(title: EditionSpec["title"], line: EditionSpec["line"]) {
  const layout = layouts[title];
  if (!layout?.preface || line === "original") return layout;
  if (line === "omit") return { ...layout, preface: undefined };
  const measure = title === "signature" ? edit.lead : title === "interval" ? edit.pause : edit.carried;
  return { ...layout, preface: { ...layout.preface, measure } };
}

const transitions = { prism, sync, fracture, burst, phosphor, impulse };

function Sheet({ title, field, screen, line, transition, cut, pullback, quote, byline, frames }: EditionSpec) {
  const opening = useFolioStudy();
  const sequence = sequenceStudies[useSequenceChoice()]?.id;
  const projectStops = frames && sequence ? (railMode(sequence) ? railModes[sequence].stops : projectsData.length) : undefined;
  const passage = useMemo(() => {
    if (field === "wake") return createPassage("studio", true);
    if (transition === "tear" || transition === "eject" || transition === "recoil") {
      const pieces = cut ?? (transition === "eject" ? "burst" : "fracture");
      return createPassage("studio", false, signal(transition, pieces, pullback));
    }
    if (field === "studio" || field === "ride") return createPassage(field, false, transition && transitions[transition]);
  }, [field, transition, cut, pullback]);
  const study = useMemo<FolioStudy>(() => ({
    ...opening,
    caption: afterCopy[line].pair,
    composition: byline ? bylineLayout(byline) : quote ? quoteLayout(quote) : compose(title, line),
    Projects: frames ? frameStudies : projections[screen],
    projectAnchor: frames || (!quote && !byline),
    projectStops,
    Backdrop: backgrounds[field],
    passage,
  }), [opening, title, field, screen, line, passage, quote, byline, frames, projectStops]);
  useEffect(() => () => passage?.dispose(), [passage]);
  return <FolioStudyContext.Provider value={study}><Home /></FolioStudyContext.Provider>;
}

export function Edition({ spec }: { spec: EditionSpec }) {
  return <SpaceOpening><Sheet {...spec} /></SpaceOpening>;
}
