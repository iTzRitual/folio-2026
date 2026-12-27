"use client";

import { createContext, useContext, type ComponentType } from "react";
import type { Texture } from "three";
import type { CvFilmProps } from "@/components/ProjectDirections/types";
import type { DetailsLayout, PortraitLayoutOptions } from "@/lib/detailsLayout";
import type { RelayState } from "@/components/FolioStudies/Relay/state";
import type imprint from "@/components/FolioStudies/Imprint";

type StudyFilm = ComponentType<CvFilmProps & { layout: DetailsLayout }>;

export interface FolioStudy {
  Hero?: ComponentType;
  MobileModel?: ComponentType;
  Film?: StudyFilm;
  portrait?: PortraitLayoutOptions & { Film: StudyFilm };
  relay?: RelayState;
  experienceInset?: (layout: DetailsLayout, ready: boolean) => number;
  posters?: Map<string, Texture>;
  readonly loopShader?: typeof imprint;
  hideOrbit?: boolean;
  hideMobileOrbit?: boolean;
  steadyTitle?: boolean;
}

export const FolioStudyContext = createContext<FolioStudy | null>(null);

export function useFolioStudy() {
  return useContext(FolioStudyContext);
}
