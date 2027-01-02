import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import { useContext, useEffect, useState, type RefObject } from "react";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { CONFIG } from "@/config/constants";
import { deferStudio } from "@/lib/studioLoading";
import { usePaperHand } from "../Hands/useGrip";

type Props = {
  progress: RefObject<number>;
  projectHand(hand: Mesh, progress: number): void;
};

export function LetterHand(props: Props) {
  const [load, setLoad] = useState(() => !deferStudio());
  useEffect(() => {
    if (load) return;
    const spacer = document.querySelector("[data-record-distance]");
    if (!spacer) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setLoad(true);
    }, { rootMargin: innerHeight * CONFIG.workstation.HAND_AHEAD_VIEWPORTS + "px" });
    observer.observe(spacer);
    return () => observer.disconnect();
  }, [load]);
  return load ? <PaperGrip {...props} /> : null;
}

function PaperGrip({ progress, projectHand }: Props) {
  const journey = useContext(SceneJourneyContext);
  const hand = usePaperHand();
  useStudioSubject(hand.model);
  useFrame(({ size }) => {
    if (!hand.model.parent?.visible) return;
    hand.pose(progress.current, size.width / size.height, journey?.contact?.progress);
    projectHand(hand.model, progress.current);
  }, .61);
  return <primitive object={hand.model} />;
}
