"use client";

import { useMemo, useRef } from "react";
import Aperture from "@/components/FolioStudies/Aperture";
import Arrival from "@/components/FolioStudies/Arrival";
import Dot from "@/components/FolioStudies/Dot";
import { Entrance } from "@/components/FolioStudies/Entrance";
import Print from "@/components/FolioStudies/Entrance/Print";
import Wheel from "@/components/FolioStudies/Entrance/Wheel";
import FilmType from "@/components/FolioStudies/FilmType";
import Foil from "@/components/FolioStudies/Foil";
import Power, { PowerSpace } from "@/components/FolioStudies/Power";
import { APERTURE } from "@/config/studyAperture";
import { DOT } from "@/config/studyDot";
import { FOIL } from "@/config/studyFoil";
import { POWER } from "@/config/studyPower";
import { SIGNATURE } from "@/config/studySignature";
import { SPACE } from "@/config/studySpace";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import { portraitStudy } from "../../folio/[study]/PortraitStudy";
import { spaceStudy } from "../../folio/[study]/SpaceStudy";
import Home from "../../../page";
import type { EntryId } from "./entries";

const openings: Record<EntryId, NonNullable<FolioStudy["Loading"]>> = {
  print: props => <Entrance {...props} Visual={Print} />,
  arrival: props => <Entrance {...props} Visual={Arrival} />,
  aperture: props => <Entrance {...props} Visual={Aperture} />,
  wheel: props => <Entrance {...props} Visual={Wheel} />,
  foil: props => <Entrance {...props} Visual={Foil} />,
  power: props => <Entrance {...props} Visual={Power} />,
  "power-meter": props => <Entrance {...props} Visual={Power} percentage />,
  "power-space": props => <Entrance {...props} Visual={PowerSpace} percentage />,
  dot: props => <Entrance {...props} Visual={Dot} />,
  film: props => <Entrance {...props} Visual={FilmType} />,
};

const signature = { first: SIGNATURE.travel.first[1], last: SIGNATURE.travel.last[1] };
const transfers: Partial<Record<EntryId, NonNullable<FolioStudy["entryProgress"]>["handoff"]>> = {
  foil: signature,
  film: signature,
  power: signature,
  "power-meter": { ...signature, hint: POWER.meter.handoff },
  "power-space": { first: SPACE.signal.open[1], last: SPACE.signal.open[1], hint: POWER.meter.handoff },
  wheel: signature,
  dot: DOT.handoff,
};

export function Entry({ id }: { id: EntryId }) {
  const clock = useRef(0);
  const study = useMemo(() => ({
    ...(id === "power-space" ? spaceStudy : portraitStudy),
    Loading: openings[id],
    entryProgress: {
      read: () => clock.current,
      publish: (value: number) => { clock.current = value; },
      handoff: transfers[id],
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
