import { lazy, type PropsWithChildren } from "react";
import imprint from "@/components/FolioStudies/Imprint";
import { PORTRAIT } from "@/config/studyPortrait";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";

const study: FolioStudy = {
  Hero: lazy(() => import("@/components/FolioStudies/Offset")),
  Film: lazy(() => import("@/components/FolioStudies/Optic")),
  loopShader: imprint,
  portrait: {
    Film: lazy(() => import("@/components/FolioStudies/Portrait")),
    gap: PORTRAIT.gap,
    minGutterEm: PORTRAIT.minGutterEm,
  },
};

export default function PortraitStudy({ children }: PropsWithChildren) {
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
