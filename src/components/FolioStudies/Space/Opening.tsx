"use client";

import { lazy, useMemo, useRef, type PropsWithChildren } from "react";
import { SPACE } from "@/config/studySpace";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import { Entrance } from "../Entrance";
import { PowerSpace } from "../Power";

export const spaceHero = {
  Hero: lazy(() => import(".")),
  heroAberration: "full",
} satisfies FolioStudy;

const Loading: NonNullable<FolioStudy["Loading"]> = props => <Entrance {...props} Visual={PowerSpace} counter="travel" />;

export function SpaceOpening({ children }: PropsWithChildren) {
  const clock = useRef(0);
  const study = useMemo<FolioStudy>(() => ({
    ...spaceHero,
    Loading,
    entryProgress: {
      read: () => clock.current,
      publish: value => { clock.current = value; },
      handoff: { first: SPACE.signal.open[1], last: SPACE.signal.open[1] },
    },
  }), []);
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
