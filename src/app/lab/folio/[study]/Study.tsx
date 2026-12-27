"use client";

import { lazy, useMemo, type ComponentType, type PropsWithChildren } from "react";
import type { Texture } from "three";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import imprint from "@/components/FolioStudies/Imprint";
import Home from "../../../page";
import type { StudyId } from "./studies";

const Offset = lazy(() => import("@/components/FolioStudies/Offset"));
const Optic = lazy(() => import("@/components/FolioStudies/Optic"));

type StudyProvider = { Provider: ComponentType<PropsWithChildren> };

const studies: Record<StudyId, FolioStudy | StudyProvider> = {
  solo: { hideOrbit: true },
  axis: {
    Hero: lazy(() => import("@/components/FolioStudies/Axis")),
    hideMobileOrbit: true,
    steadyTitle: true,
  },
  prism: { Hero: lazy(() => import("@/components/FolioStudies/Prism")) },
  offset: { Hero: Offset },
  obrys: {
    Hero: lazy(() => import("@/components/FolioStudies/Obrys")),
    Film: Optic,
    hideMobileOrbit: true,
    steadyTitle: true,
  },
  optic: { Film: Optic },
  space: {
    Hero: lazy(() => import("@/components/FolioStudies/Space")),
    Film: Optic,
    hideMobileOrbit: true,
    steadyTitle: true,
  },
  imprint: { Hero: Offset, Film: Optic, loopShader: imprint },
  portrait: { Provider: lazy(() => import("./PortraitStudy")) },
  relay: { Provider: lazy(() => import("./RelayStudy")) },
  phosphor: { Hero: lazy(() => import("@/components/FolioStudies/Phosphor")) },
};

export function Study({ id }: { id: StudyId }) {
  const study = useMemo(() => id === "phosphor"
    ? { ...studies[id], posters: new Map<string, Texture>() }
    : studies[id], [id]);

  if ("Provider" in study) return <study.Provider><Home /></study.Provider>;

  return (
    <FolioStudyContext.Provider value={study}>
      <Home />
    </FolioStudyContext.Provider>
  );
}
