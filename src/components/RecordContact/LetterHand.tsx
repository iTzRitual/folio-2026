import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import { useContext, type RefObject } from "react";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { usePaperHand } from "../Hands/useGrip";

type Props = {
  progress: RefObject<number>;
  projectHand(hand: Mesh, progress: number): void;
};

export function LetterHand({ progress, projectHand }: Props) {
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
