"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  type SceneInputMode,
  type SceneQualityTier,
} from "@/lib/responsiveScene";

interface SceneCapabilities {
  inputMode: SceneInputMode;
  qualityTier: SceneQualityTier;
}

const SceneCapabilitiesContext = createContext<SceneCapabilities | null>(null);

export function SceneCapabilitiesProvider({
  children,
  inputMode,
  qualityTier,
}: {
  children: ReactNode;
  inputMode: SceneInputMode;
  qualityTier: SceneQualityTier;
}) {
  const value = useMemo(
    () => ({ inputMode, qualityTier }),
    [inputMode, qualityTier],
  );

  return (
    <SceneCapabilitiesContext.Provider value={value}>
      {children}
    </SceneCapabilitiesContext.Provider>
  );
}

export function useSceneCapabilities() {
  const context = useContext(SceneCapabilitiesContext);
  if (!context) {
    throw new Error(
      "useSceneCapabilities must be used inside SceneCapabilitiesProvider",
    );
  }
  return context;
}
