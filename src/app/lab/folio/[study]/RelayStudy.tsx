import { lazy, useState, type PropsWithChildren } from "react";
import { createImprint } from "@/components/FolioStudies/Imprint";
import { experienceInset } from "@/components/FolioStudies/Relay/path";
import { createRelay } from "@/components/FolioStudies/Relay/state";
import { RELAY } from "@/config/studyRelay";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";

const relay: FolioStudy = {
  Hero: lazy(() => import("@/components/FolioStudies/Relay")),
  MobileModel: lazy(() => import("@/components/FolioStudies/Relay/Skull")),
  Film: lazy(() => import("@/components/FolioStudies/Relay/Film")),
  loopShader: createImprint(RELAY.loop),
  experienceInset,
};

export default function RelayStudy({ children }: PropsWithChildren) {
  const [study] = useState(() => ({ ...relay, relay: createRelay() }));
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
