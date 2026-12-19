import { createContext, type ReactNode } from "react";
import type { BufferGeometry, PerspectiveCamera, Texture } from "three";
import type { getCRTReferenceFrame } from "@/lib/crtScreen";
import type { DebugSettings } from "@/config/debugSettings";

export type Journey = {
  frame: (camera: PerspectiveCamera, crt: ReturnType<typeof getCRTReferenceFrame>, settings: DebugSettings, width: number, portrait: boolean) => void;
  signal?: (geometry: BufferGeometry) => ReactNode;
  phone?: { progress: number; display: Texture | null };
};

export const SceneJourneyContext = createContext<Journey | null>(null);
