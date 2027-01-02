"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type ComponentType } from "react";
import type { LoaderProps, LoadingDestination } from "@/components/Loader";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { openingPercentHold, openingProgress } from "./progress";

export interface OpeningProps {
  progress: { readonly current: number };
  ready: boolean;
  onComplete: () => void;
  onPresent?: () => void;
  repeat: boolean;
  destination?: LoadingDestination;
  counter?: "fixed" | "travel";
}

type EntranceProps = LoaderProps & { Visual: ComponentType<OpeningProps>; counter?: OpeningProps["counter"] };

export function Entrance({ ref, ready, onComplete, onPresent, preparePage, Visual, counter, portfolioOnly }: EntranceProps) {
  const meter = useMemo(() => openingProgress(counter === "travel", portfolioOnly), [counter, portfolioOnly]);
  const progress = useRef(0);
  const canDismiss = useMemo(() => openingPercentHold(), []);
  const [leaving, setLeaving] = useState<"hero" | LoadingDestination>();
  const device = useFolioStudy()?.device;
  const post = useProjectPost();
  const reduced = usePrefersReducedMotion();
  const staged = useRef(false);
  const number = useRef<HTMLSpanElement>(null);
  useImperativeHandle(ref, () => meter, [meter]);

  const advance = useEffectEvent((ms: number) => {
    const printed = progress.current === 1;
    const entry = ready ? post?.prepareEntry() : undefined;
    const destination = ready && !entry ? preparePage?.() : undefined;
    if ((entry || destination) && !staged.current) {
      staged.current = true;
      onPresent?.();
    }
    const value = meter.step(ms, ready && entry !== "waiting");
    progress.current = value;
    if (reduced && number.current) {
      const percent = Math.floor(value * 100);
      number.current.textContent = counter ? `${percent}%` : String(percent).padStart(3, "0");
    }
    if (value < 1) return false;
    if (entry || destination || reduced || (!device && mobileComposition(innerWidth, innerHeight).compact)) {
      if (counter && !canDismiss(reduced || printed, ms)) return false;
      if (destination && !reduced) setLeaving(destination);
      else onComplete();
    } else setLeaving("hero");
    return true;
  });

  useEffect(() => {
    let last = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const done = advance(now - last);
      last = now;
      if (!done) frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (reduced && leaving) onComplete();
  }, [reduced, leaving, onComplete]);

  return (
    <div role="status" aria-label="Loading portfolio" className="fixed inset-0 z-50 pointer-events-none font-karla text-(--text-primary)">
      <div data-loader-count="" aria-hidden="true">
        {reduced ? (
          <span ref={number} data-loading-value="" className="fixed inset-0 grid place-items-center text-6xl font-extrabold tabular-nums">
            {counter ? "0%" : "000"}
          </span>
        ) : (
          <Visual progress={progress} ready={!!leaving} destination={leaving === "hero" ? undefined : leaving} onComplete={onComplete} onPresent={onPresent} repeat={IS_REPEAT_VISIT} counter={counter} />
        )}
      </div>
    </div>
  );
}
