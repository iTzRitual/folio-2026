import type { DetailsSectionKey } from "@/data/detailsContent";
import { createContext, type ReactNode, type RefObject } from "react";
import type { BufferGeometry, Mesh, PerspectiveCamera, Texture } from "three";
import type { getCRTReferenceFrame } from "@/lib/crtScreen";
import type { RecordPlayer } from "@/lib/recordPlayer";
import type { RootScrollLockLease } from "@/lib/rootScrollLock";
import type { LoopView } from "@/components/Workstation/LoopView";
import type { RecordFrame } from "@/config/recordFrame";
import type { DebugSettings } from "@/config/debugSettings";

export type ReadingDestination = DetailsSectionKey | "hero";

export type Journey = {
  frame: (camera: PerspectiveCamera, crt: ReturnType<typeof getCRTReferenceFrame>, settings: DebugSettings, width: number, portrait: boolean, delta: number) => void;
  openSection?: (section: ReadingDestination, keyboard: boolean) => void;
  returningToHero?: RefObject<boolean>;
  visit?: (stage: "bio" | "desk" | "cv" | "home", immediate?: boolean) => void;
  deskLock?: RefObject<RootScrollLockLease | null>;
  contact?: {
    cabinet: { wanted: boolean; amount: number; ready: boolean; approach: (value: boolean) => void };
    seek: (progress: number) => void;
    setFraming: (frame: RecordFrame) => void;
    getFraming: () => RecordFrame;
    exitView: LoopView | null;
    arrival: number;
    player: RecordPlayer;
    musicHost: RefObject<HTMLDialogElement | null>;
    back: RefObject<HTMLButtonElement | null>;
    reduced: boolean;
    links: RefObject<HTMLDivElement | null>;
    alternatePrint: RefObject<HTMLImageElement | null>;
    messages?: RefObject<HTMLDivElement | null>;
    progress: number;
  };
  skyline?: RefObject<Mesh | null>;
  signal?: (geometry: BufferGeometry) => ReactNode;
  phone?: { progress: number; display: Texture | null };
};

export const SceneJourneyContext = createContext<Journey | null>(null);
