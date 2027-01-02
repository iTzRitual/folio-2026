import { useRef, type RefObject, type ReactNode } from "react";
import { HeroTransitionContextProvider } from "@/context/HeroTransitionContext";
import { CONFIG } from "@/config/constants";
import { useFrame, useThree } from "@react-three/fiber";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useLenis } from "lenis/react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { staticPhoneFrame } from "@/lib/phoneReveal";
import { portraitDesk } from "@/lib/mobileComposition";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { loopProgress, scrollTimeline, type LoopVariant } from "@/lib/scrollLoop";

interface HeroTransitionProviderProps {
  children: ReactNode;
  workstationReady: RefObject<boolean>;
  detailsOverflowViewports: number;
  loopVariant?: LoopVariant;
}

export function HeroTransitionProvider({
  children,
  workstationReady,
  detailsOverflowViewports,
  loopVariant,
}: HeroTransitionProviderProps) {
  const lenis = useLenis();
  const size = useThree(state => state.size);
  const contactHold = useFolioStudy()?.loopShader?.contactHold(size.width, size.height);
  const reducedMotion = usePrefersReducedMotion();
  const progressRef = useRef(0);
  const detailsScrollRef = useRef(0);
  const catchingUp = useRef(false);
  const revealProgressRef = useRef(0);
  const loopProgressRef = useRef(0);
  const modelAnchorRef = useRef({
    xFraction: 0,
    yFraction: 0,
    scale: CONFIG.model.DETAILS_POPUP_SCALE,
  });

  useFrame((_, delta) => {
    const timeline = scrollTimeline(window.innerHeight, detailsOverflowViewports, !!loopVariant, contactHold);
    const scroll = rootScrollLock.active ? rootScrollLock.y : lenis?.limit ? lenis.scroll : window.scrollY;
    const limit = lenis?.limit || timeline.limit;
    const returning = loopVariant && workstationReady.current && limit > 0
      ? loopProgress(scroll, timeline.loopStart, limit)
      : 0;
    loopProgressRef.current = returning;
    const pageScroll = returning > 0 || (loopVariant && scroll >= limit) ? 0 : scroll;
    progressRef.current = Math.min(Math.max(pageScroll / timeline.transition, 0), 1);
    detailsScrollRef.current = Math.min(Math.max(pageScroll - timeline.transition, 0), timeline.details);
    const requested = Math.min(Math.max((pageScroll - timeline.revealStart) / timeline.reveal, 0), 1);
    if (!workstationReady.current) {
      catchingUp.current = !reducedMotion && requested > 0;
      revealProgressRef.current = 0;
    } else if (catchingUp.current) {
      revealProgressRef.current = Math.min(requested, revealProgressRef.current + Math.min(delta, 0.05) / CONFIG.workstation.REVEAL_CATCH_UP_SECONDS);
      catchingUp.current = revealProgressRef.current < requested;
    } else {
      revealProgressRef.current = reducedMotion && portraitDesk(size.width, size.height)
        ? staticPhoneFrame(requested) : requested;
    }
  }, -4);

  return (
    <HeroTransitionContextProvider
      value={{
        workstationReady,
        progressRef,
        detailsScrollRef,
        revealProgressRef,
        loopProgressRef,
        loopVariant,
        modelAnchorRef,
      }}
    >
      {children}
    </HeroTransitionContextProvider>
  );
}
