"use client";

import { useMemo, useRef } from "react";
import Aperture from "@/components/FolioStudies/Aperture";
import Arrival from "@/components/FolioStudies/Arrival";
import { Entrance } from "@/components/FolioStudies/Entrance";
import Print from "@/components/FolioStudies/Entrance/Print";
import Wheel from "@/components/FolioStudies/Entrance/Wheel";
import Foil from "@/components/FolioStudies/Foil";
import Power from "@/components/FolioStudies/Power";
import { APERTURE } from "@/config/studyAperture";
import { FOIL } from "@/config/studyFoil";
import { SIGNATURE } from "@/config/studySignature";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import { portraitStudy } from "../../folio/[study]/PortraitStudy";
import Home from "../../../page";
import type { EntryId } from "./entries";

const openings: Record<EntryId, NonNullable<FolioStudy["Loading"]>> = {
  print: props => <Entrance {...props} Visual={Print} />,
  arrival: props => <Entrance {...props} Visual={Arrival} />,
  aperture: props => <Entrance {...props} Visual={Aperture} />,
  wheel: props => <Entrance {...props} Visual={Wheel} />,
  foil: props => <Entrance {...props} Visual={Foil} />,
  power: props => <Entrance {...props} Visual={Power} />,
};

const signature = { first: SIGNATURE.travel.first[1], last: SIGNATURE.travel.last[1] };

export function Entry({ id }: { id: EntryId }) {
  const clock = useRef(0);
  const study = useMemo(() => ({
    ...portraitStudy,
    Loading: openings[id],
    entryProgress: {
      read: () => clock.current,
      publish: (value: number) => { clock.current = value; },
      handoff: id === "wheel" || id === "foil" || id === "power" ? signature : undefined,
      glint: id === "foil" ? FOIL.glint.glass : undefined,
      silhouette: id === "aperture" ? APERTURE.silhouette : undefined,
    },
  }), [id]);
  return (
    <FolioStudyContext.Provider value={study}>
      <Home />
    </FolioStudyContext.Provider>
  );
}
