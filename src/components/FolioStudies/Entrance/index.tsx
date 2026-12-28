"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type ComponentType } from "react";
import type { LoaderProps } from "@/components/Loader";
import { ENTRANCE } from "@/config/studyEntrance";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { mobileComposition } from "@/lib/mobileComposition";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { openingProgress } from "./progress";

export interface OpeningProps {
  progress: { readonly current: number };
  ready: boolean;
  onComplete: () => void;
  onPresent?: () => void;
  repeat: boolean;
  percentage?: boolean;
}

type EntranceProps = LoaderProps & { Visual: ComponentType<OpeningProps>; percentage?: boolean };

export function Entrance({ ref, ready, onComplete, onPresent, Visual, percentage }: EntranceProps) {
  const meter = useMemo(() => openingProgress(), []);
  const progress = useRef(0);
  const heldMs = useRef(0);
  const [leaving, setLeaving] = useState(false);
  const reduced = usePrefersReducedMotion();
  const number = useRef<HTMLSpanElement>(null);
  useImperativeHandle(ref, () => meter, [meter]);

  const advance = useEffectEvent((ms: number) => {
    const complete = progress.current === 1;
    const value = meter.step(ms, ready);
    progress.current = value;
    if (reduced && number.current) {
      const percent = Math.floor(value * 100);
      number.current.textContent = percentage ? `${percent}%` : String(percent).padStart(3, "0");
    }
    if (value < 1) return false;
    if (reduced || mobileComposition(innerWidth, innerHeight).compact) {
      if (percentage) {
        if (complete) heldMs.current += Math.min(ms, ENTRANCE.frameLimitMs);
        if (heldMs.current < ENTRANCE.percentHoldMs) return false;
      }
      onComplete();
    } else setLeaving(true);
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
          <span ref={number} className="fixed inset-0 grid place-items-center text-6xl font-extrabold tabular-nums">
            {percentage ? "0%" : "000"}
          </span>
        ) : (
          <Visual progress={progress} ready={leaving} onComplete={onComplete} onPresent={onPresent} repeat={IS_REPEAT_VISIT} percentage={percentage} />
        )}
      </div>
    </div>
  );
}
