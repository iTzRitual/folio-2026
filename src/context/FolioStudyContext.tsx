"use client";

import { createContext, useContext, type ComponentType } from "react";
import type { Texture } from "three";
import type { CvFilmProps } from "@/components/ProjectDirections/types";
import type { ImprintRegistration } from "@/components/FolioStudies/Imprint/registration";

export interface FolioStudy {
  Hero?: ComponentType;
  Film?: ComponentType<CvFilmProps>;
  posters?: Map<string, Texture>;
  readonly loopShader?: { source: string; Registration: typeof ImprintRegistration };
  hideOrbit?: boolean;
}

export const FolioStudyContext = createContext<FolioStudy | null>(null);

export function useFolioStudy() {
  return useContext(FolioStudyContext);
}
