import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import { usePaperHand } from "../Hands/useGrip";

export function LetterHand({ progress }: { progress: RefObject<number> }) {
  const hand = usePaperHand();
  useFrame(({ size }) => {
    if (hand.model.parent?.visible) hand.pose(progress.current, size.width / size.height);
  }, .61);
  return <primitive object={hand.model} />;
}
