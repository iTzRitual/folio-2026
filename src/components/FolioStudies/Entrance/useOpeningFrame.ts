import { useEffectEvent, useLayoutEffect } from "react";
import { useFolioStudy } from "@/context/FolioStudyContext";
import type { OpeningProps } from "./index";
import { openingHandoff } from "./progress";
import { typeset, type SignatureLayout } from "./signature";

type Stage = {
  layout: SignatureLayout;
  loading: number;
  elapsed: number;
  reveal: number;
};

export function useOpeningFrame(
  { progress, ready, onComplete, onPresent }: OpeningProps,
  end: number,
  draw: (frame: Stage) => void,
) {
  const clock = useFolioStudy()?.entryProgress;
  const canLeave = useEffectEvent(() => ready);
  const begin = useEffectEvent(() => onPresent?.());
  const finish = useEffectEvent(onComplete);
  const paint = useEffectEvent(draw);

  useLayoutEffect(() => {
    let frame = 0;
    let start: number | null = null;
    const done = openingHandoff(end);
    let layout = typeset(innerWidth, innerHeight);
    const resize = () => { layout = typeset(innerWidth, innerHeight); };
    const born = performance.now();
    let last = born;

    function animate(now: number) {
      if (start === null && canLeave()) {
        start = now;
        begin();
      }
      const reveal = start !== null ? clock?.read() ?? 1 : 0;
      const elapsed = Math.max(0, (start ?? now) - born);
      paint({ layout, loading: progress.current, elapsed, reveal });
      if (start !== null && done(reveal, now - last)) {
        finish();
        return;
      }
      last = now;
      frame = requestAnimationFrame(animate);
    }

    animate(born);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [clock, progress, end]);
}
