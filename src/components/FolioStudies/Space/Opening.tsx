"use client";

import { lazy, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { featuredRail, railModes } from "@/config/studyRail";
import { SPACE } from "@/config/studySpace";
import { FolioStudyContext, type FolioStudy } from "@/context/FolioStudyContext";
import type { StudioDevice } from "@/lib/mobileComposition";
import { projectDirection } from "@/lib/projectGallery";
import { startsInStudio } from "@/lib/readingEntry";
import { Entrance } from "../Entrance";
import { studioEntry } from "../Passage/sequence";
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
  const projectIndex = useRef(-1);
  const [arrival] = useState(() => withProjects && startsInStudio() &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches ? studioEntry() : undefined);
  useLayoutEffect(() => arrival?.dispose, [arrival]);
  const [device, setDevice] = useState<StudioDevice>(() => {
    const lab = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_FOLIO_STUDIES === "1";
    const query = lab && typeof window !== "undefined" ? new URLSearchParams(location.search) : null;
    const option = query?.get("device")?.toLowerCase();
    const preview = query?.get("preview") === "pion" && !!window.frameElement;
    return {
      ribbon: query?.get("ribbon") === "deep" ? "deep" : "soft",
      touch: preview || (typeof window !== "undefined" && window.matchMedia("(any-pointer: coarse), (pointer: coarse)").matches),
      variant: option === "a" || option === "b" ? option : "pick",
      safe: { top: 0, side: 0, bottom: 0 },
    };
  });
  useLayoutEffect(() => {
    if (!withProjects) return;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.appendChild(probe);
    const measure = () => {
      const css = getComputedStyle(probe);
      const top = parseFloat(css.paddingTop);
      const side = Math.max(parseFloat(css.paddingLeft), parseFloat(css.paddingRight));
      const bottom = parseFloat(css.paddingBottom);
      setDevice(current => current.safe.top === top && current.safe.side === side && current.safe.bottom === bottom
        ? current : { ...current, safe: { top, side, bottom } });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => {
      probe.remove();
      window.removeEventListener("resize", measure);
    };
  }, [withProjects]);
  const [direction] = useState(() => typeof window === "undefined" ? null : projectDirection(window.location.search));
  const study = useMemo<FolioStudy>(() => ({
    ...spaceHero,
    studioEntry: arrival,
    device: withProjects ? device : undefined,
    projectIndex: withProjects ? {
      read: () => projectIndex.current,
      publish: index => { projectIndex.current = index; },
    } : undefined,
    ...(withProjects && !direction ? projects : undefined),
    Loading,
    entryProgress: {
      read: () => clock.current,
      publish: value => { clock.current = value; },
      handoff: { first: SPACE.signal.open[1], last: SPACE.signal.open[1] },
    },
  }), [withProjects, direction, device, arrival]);
  return <FolioStudyContext.Provider value={study}>{children}</FolioStudyContext.Provider>;
}
