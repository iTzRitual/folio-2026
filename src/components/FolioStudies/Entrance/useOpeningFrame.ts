import { useEffectEvent, useLayoutEffect } from "react";
import { ENTRANCE } from "@/config/studyEntrance";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { mobileComposition } from "@/lib/mobileComposition";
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
  { progress, ready, onComplete, onPresent, destination }: OpeningProps,
  end: number,
  draw: (frame: Stage) => void,
) {
  const { entryProgress: clock, device } = useFolioStudy() ?? {};
  const canLeave = useEffectEvent(() => ready);
  const begin = useEffectEvent(() => {
    if (!destination) onPresent?.();
    return destination;
  });
  const finish = useEffectEvent(onComplete);
  const paint = useEffectEvent(draw);

  useLayoutEffect(() => {
    let frame = 0;
    let start: number | null = null;
    let arrival = false;
    let reveal = 0;
    const done = openingHandoff(end);
    const measure = () => {
      const layout = typeset(innerWidth, innerHeight);
      const page = mobileComposition(innerWidth, innerHeight, device);
      if (page.studio) layout.width = page.content;
      return layout;
    };
    let layout = measure();
    const resize = () => { layout = measure(); };
    const born = performance.now();
    let last = born;

    function animate(now: number) {
      if (start === null && canLeave()) {
        start = now;
        arrival = !!begin();
      }
      if (start !== null) {
        reveal = arrival ? Math.min(end, reveal + end * Math.min(now - last, ENTRANCE.frameLimitMs) / ENTRANCE.destinationMs)
          : clock?.read() ?? 1;
      }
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
  }, [clock, device, progress, end]);
}
