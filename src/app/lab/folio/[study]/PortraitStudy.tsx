import { lazy, type PropsWithChildren } from "react";
import { createReadingSampling } from "@/components/Effects/CustomAberrationReading";
import { readingReveal } from "@/components/DetailsScene/ReadingReveal";
import imprint from "@/components/FolioStudies/Imprint";
import { PORTRAIT } from "@/config/studyPortrait";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";

const study: FolioStudy = {
  Hero: lazy(() => import("@/components/FolioStudies/Offset")),
  Film: lazy(() => import("@/components/FolioStudies/Optic")),
  loopShader: imprint,
  reading: { ...readingReveal, createSampling: createReadingSampling },
  portrait: {
    Film: lazy(() => import("@/components/FolioStudies/Portrait")),
    gap: PORTRAIT.gap,
    minGutterEm: PORTRAIT.minGutterEm,
  },
};

export default function PortraitStudy({ children }: PropsWithChildren) {
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
