import {
  createContext,
  useContext,
  type MutableRefObject,
  type ReactNode,
} from "react";
import type { LoopVariant } from "@/lib/scrollLoop";

export interface ModelAnchor {
  xFraction: number;
  yFraction: number;
  scale: number;
}

export interface HeroTransitionContextType {
  workstationReady: MutableRefObject<boolean>;
  progressRef: MutableRefObject<number>;
  detailsScrollRef: MutableRefObject<number>;
  revealProgressRef: MutableRefObject<number>;
  loopProgressRef: MutableRefObject<number>;
  loopVariant?: LoopVariant;
  modelAnchorRef: MutableRefObject<ModelAnchor>;
}

const HeroTransitionContext = createContext<
  HeroTransitionContextType | undefined
>(undefined);

export function useHeroTransition(): HeroTransitionContextType {
  const context = useContext(HeroTransitionContext);
  if (!context) {
    throw new Error(
      "useHeroTransition must be used within HeroTransitionProvider",
    );
  }
  return context;
}

export function HeroTransitionContextProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: HeroTransitionContextType;
}) {
  return (
    <HeroTransitionContext.Provider value={value}>
      {children}
    </HeroTransitionContext.Provider>
  );
}
