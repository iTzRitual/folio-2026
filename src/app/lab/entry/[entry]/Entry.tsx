"use client";

import { useMemo, useRef } from "react";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import { Entrance } from "@/components/FolioStudies/Entrance";
import Print from "@/components/FolioStudies/Entrance/Print";
import { portraitStudy } from "../../folio/[study]/PortraitStudy";
import Home from "../../../page";

const print: FolioStudy = {
  ...portraitStudy,
  Loading: props => <Entrance {...props} Visual={Print} />,
};

export function Entry() {
  const clock = useRef(0);
  const study = useMemo(() => ({
    ...print,
    entryProgress: {
      read: () => clock.current,
      publish: (value: number) => { clock.current = value; },
    },
  }), []);
  return (
    <FolioStudyContext.Provider value={study}>
      <Home />
    </FolioStudyContext.Provider>
  );
}
