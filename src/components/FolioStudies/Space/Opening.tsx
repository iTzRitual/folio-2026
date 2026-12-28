"use client";

import { lazy, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { featuredRail, railModes } from "@/config/studyRail";
import { SPACE } from "@/config/studySpace";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import { projectDirection } from "@/lib/projectGallery";
import { Entrance } from "../Entrance";
import { PowerSpace } from "../Power";

export const spaceHero = {
  Hero: lazy(() => import(".")),
  heroAberration: "full",
} satisfies FolioStudy;

const Loading: NonNullable<FolioStudy["Loading"]> = props => <Entrance {...props} Visual={PowerSpace} counter="travel" />;

const projects = {
  Projects: lazy(() => import("../Sequence/Rail")),
  projectAnchor: true,
  projectStops: railModes[featuredRail.mode].stops,
} satisfies FolioStudy;

export function SpaceOpening({ children, withProjects = false }: PropsWithChildren<{ withProjects?: boolean }>) {
  const clock = useRef(0);
  const [direction] = useState(() => typeof window === "undefined" ? null : projectDirection(window.location.search));
  const study = useMemo<FolioStudy>(() => ({
    ...spaceHero,
    ...(withProjects && !direction ? projects : undefined),
    Loading,
    entryProgress: {
      read: () => clock.current,
      publish: value => { clock.current = value; },
      handoff: { first: SPACE.signal.open[1], last: SPACE.signal.open[1] },
    },
  }), [withProjects, direction]);
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
