import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import { usePaperHand } from "../Hands/useGrip";
import { useStudioSubject } from "../Workstation/StudioRoom";

export function LetterHand({ progress }: { progress: RefObject<number> }) {
  const hand = usePaperHand();
  useStudioSubject(hand.model);
  useFrame(({ size }) => {
    if (hand.model.parent?.visible) hand.pose(progress.current, size.width / size.height);
  }, .61);
  return <primitive object={hand.model} />;
}
