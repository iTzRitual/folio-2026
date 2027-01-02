"use client";

import { createContext, useContext, type ComponentType } from "react";
import type { StudioDevice } from "@/lib/mobileComposition";
import type { Texture } from "three";
import type { CvFilmProps, FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import type { LoaderProps } from "@/components/Loader";
import type { DetailsLayout, PortraitLayoutOptions, ProjectStops } from "@/lib/detailsLayout";
import type { RelayState } from "@/components/FolioStudies/Relay/state";
import type { Composition, NotesProps } from "@/components/FolioStudies/Composition/types";
import type { Passage } from "@/components/FolioStudies/Passage/passage";
import type { studioEntry } from "@/components/FolioStudies/Passage/sequence";
import type { portraitCopyLead } from "@/components/FolioStudies/Portrait/motion";
import type { createReadingSampling } from "@/components/Effects/CustomAberrationReading";
import type { readingReveal } from "@/components/DetailsScene/ReadingReveal";
import type imprint from "@/components/FolioStudies/Imprint";

type StudyFilm = ComponentType<CvFilmProps & { layout: DetailsLayout }>;

export interface FolioStudy {
  device?: StudioDevice;
  projectIndex?: { read: () => number; publish: (index: number) => void };
  Loading?: ComponentType<LoaderProps>;
  entryProgress?: {
    read(): number;
    publish(value: number): void;
    handoff?: { first: number; last: number; hint?: number };
    glint?: readonly [number, number];
    silhouette?: { yaw: number; pitch: number; roll: number; release: readonly [number, number] };
  };
  Hero?: ComponentType;
  MobileModel?: ComponentType;
  Film?: StudyFilm;
  Projects?: ComponentType<FeaturedProjectsProps>;
  projectAnchor?: boolean;
  projectStops?: ProjectStops;
  composition?: Composition;
  caption?: readonly string[];
  Backdrop?: ComponentType<NotesProps>;
  passage?: Passage;
  studioEntry?: ReturnType<typeof studioEntry>;
  portrait?: PortraitLayoutOptions & { Film: StudyFilm; copyLead: typeof portraitCopyLead };
  relay?: RelayState;
  experienceInset?: (layout: DetailsLayout, ready: boolean) => number;
  posters?: Map<string, Texture>;
  readonly loopShader?: typeof imprint;
  hideOrbit?: boolean;
  hideMobileOrbit?: boolean;
  heroAberration?: "reading" | "full";
  reading?: typeof readingReveal & { createSampling: typeof createReadingSampling };
}

export const FolioStudyContext = createContext<FolioStudy | null>(null);

export function useFolioStudy() {
  return useContext(FolioStudyContext);
}
