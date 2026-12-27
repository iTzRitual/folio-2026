import { useEffectEvent, useLayoutEffect } from "react";
import { SIGNATURE } from "@/config/studySignature";
import { useFolioStudy } from "@/context/FolioStudyContext";
import type { OpeningProps } from "./index";
import { typeset, type SignatureLayout } from "./signature";

type Stage = {
  layout: SignatureLayout;
  loading: number;
  elapsed: number;
  reveal: number;
};

export function useSignature({ progress, ready, onComplete, onPresent }: OpeningProps, draw: (frame: Stage) => void) {
  const clock = useFolioStudy()?.entryProgress;
  const canLeave = useEffectEvent(() => ready);
  const begin = useEffectEvent(() => onPresent?.());
  const finish = useEffectEvent(onComplete);
  const paint = useEffectEvent(draw);

  useLayoutEffect(() => {
    let frame = 0;
    let start = 0;
    let layout = typeset(innerWidth, innerHeight);
    const resize = () => { layout = typeset(innerWidth, innerHeight); };
    const born = performance.now();

    function animate(now: number) {
      if (!start && canLeave()) {
        start = now;
        begin();
      }
      const reveal = start ? clock?.read() ?? 1 : 0;
      const elapsed = Math.max(0, (start || now) - born);
      paint({ layout, loading: progress.current, elapsed, reveal });
      if (start && (reveal >= SIGNATURE.travel.end || now - start > SIGNATURE.travel.maxWaitMs)) {
        finish();
        return;
      }
      frame = requestAnimationFrame(animate);
    }

    animate(born);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [clock, progress]);
}
