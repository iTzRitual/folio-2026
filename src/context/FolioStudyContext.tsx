"use client";

import { createContext, useContext, type ComponentType } from "react";

export interface FolioStudy {
  Hero?: ComponentType;
  hideOrbit?: boolean;
}

export const FolioStudyContext = createContext<FolioStudy | null>(null);

export function useFolioStudy() {
  return useContext(FolioStudyContext);
}
