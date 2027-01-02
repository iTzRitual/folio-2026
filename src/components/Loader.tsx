"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from "react";
import { CONFIG } from "@/config/constants";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";

export interface LoaderHandle {
  advanceAssets(progress: number): void;
  advanceWorkstation(progress: number): void;
}

export type LoadingDestination = "section" | "scene";

export interface LoaderProps {
  portfolioOnly?: boolean;
  preparePage?: () => LoadingDestination | undefined;
  ref: Ref<LoaderHandle>;
  ready: boolean;
  onComplete: () => void;
  onPresent?: () => void;
}

const digits = Array.from({ length: 101 }, (_, n) => String(n).padStart(3, "0"));
const position = (value: number) => `translateY(-${value}em)`;
const estimates = digits.slice(0, -1).map((_, value) => ({
  transform: position(value),
  offset: Math.log(100 / (100 - value)) / Math.log(100),
  easing: "step-end",
}));

export function Loader({ ref, ready, onComplete }: LoaderProps) {
  const counterRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const wake = useRef<(() => void) | null>(null);
  const progress = useRef({ assets: 0, workstation: 0 });
  useImperativeHandle(ref, () => {
    function advance(stage: keyof typeof progress.current, value: number) {
      if (!Number.isFinite(value) || value <= progress.current[stage]) return;
      progress.current[stage] = Math.min(1, value);
      wake.current?.();
    }
    return {
      advanceAssets: value => advance("assets", value),
      advanceWorkstation: value => advance("workstation", value),
    };
  }, []);
  const pace = useEffectEvent(() => {
    const { assets, workstation } = progress.current;
    const { ASSET_BOOST, SCENE_BOOST, ROOM_BOOST } = CONFIG.loader;
    if (ready && workstation === 1) return 0;
    return 1 + assets * ASSET_BOOST + (ready ? SCENE_BOOST : 0) + workstation * ROOM_BOOST;
  });
  const finish = useEffectEvent(onComplete);

  useEffect(() => {
    const counter = counterRef.current!;
    const block = blockRef.current!;
    const viewport = windowRef.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealTime = reduced ? 0 : 1000 * (IS_REPEAT_VISIT ? CONFIG.loader.REVEAL_DURATION_REPEAT : CONFIG.loader.REVEAL_DURATION);
    const countTime = 1000 * (IS_REPEAT_VISIT ? CONFIG.loader.ODOMETER_DURATION_REPEAT : CONFIG.loader.ODOMETER_DURATION);
    let cancelled = false;
    let animation: Animation | undefined;

    const move = async (el: HTMLElement, from: string, to: string, duration: number, easing: string) => {
      animation = el.animate([{ transform: from }, { transform: to }], { duration: reduced ? 0 : duration, easing, fill: "both" });
      await animation.finished;
      el.style.transform = to;
      animation.cancel();
    };
    const wipe = (origin: string, from: number, to: number) => {
      block.style.transformOrigin = origin;
      return move(block, `scaleX(${from})`, `scaleX(${to})`, revealTime, "cubic-bezier(.76,0,.24,1)");
    };
    const count = async () => {
      const { ESTIMATE_MS, FINISH_STEP_MS, MAX_FINISH_MS, PULSE_DELAY_MS, PULSE_MS, PULSE_OPACITY } = CONFIG.loader;
      const start = performance.now() + revealTime;
      const estimate = counter.animate(estimates, { delay: revealTime, duration: ESTIMATE_MS, fill: "both" });
      const pulse = reduced ? undefined : counter.animate([{ opacity: 1 }, { opacity: PULSE_OPACITY }], {
        delay: PULSE_DELAY_MS, duration: PULSE_MS, direction: "alternate", iterations: Infinity, easing: "ease-in-out",
      });
      let shown = 0;
      try {
        await wipe("left", 1, 0);
        if (cancelled) return;
        await new Promise<void>(resolve => {
          wake.current = () => {
            const rate = pace();
            if (cancelled || rate === 0) resolve();
            else if (estimate.playState !== "finished" && rate !== estimate.playbackRate) estimate.updatePlaybackRate(rate);
          };
          wake.current();
        });
        if (cancelled) return;
        const progress = estimate.effect?.getComputedTiming().progress ?? 0;
        shown = estimates.findLastIndex(frame => frame.offset <= progress);
      } finally {
        wake.current = null;
        estimate.cancel();
        pulse?.cancel();
      }
      const steps = 100 - shown;
      const remaining = countTime - (performance.now() - start);
      const duration = Math.max(remaining, Math.min(MAX_FINISH_MS, steps * FINISH_STEP_MS));
      await move(counter, position(shown), position(100), duration, `steps(${steps}, end)`);
    };
    const run = async () => {
      await wipe("right", 0, 1);
      if (cancelled) return;
      viewport.style.opacity = "1";
      await count();
      if (cancelled) return;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      if (IS_REPEAT_VISIT) {
        animation = viewport.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: revealTime,
          fill: "forwards",
        });
        await animation.finished;
      } else {
        await wipe("left", 0, 1);
        viewport.style.opacity = "0";
        await wipe("right", 1, 0);
      }
      if (!cancelled) finish();
    };
    void run().catch(error => { if (!cancelled) throw error; });
    return () => {
      cancelled = true;
      animation?.cancel();
      wake.current?.();
      wake.current = null;
    };
  }, []);
  useEffect(() => { wake.current?.(); }, [ready]);

  return (
    <div role="status" aria-label="Loading portfolio" className="fixed inset-0 z-50 flex items-center justify-center text-(--text-primary) font-karla font-extrabold text-6xl pointer-events-none">
      <div className="block-line-wrapper" aria-hidden="true">
        <div ref={blockRef} className="block-revealer bg-(--text-primary)" style={{ transform: "scaleX(0)", height: "100%" }} />
        <div ref={windowRef} className="h-[1em] overflow-hidden leading-none opacity-0 px-4 tabular-nums">
          <div ref={counterRef} data-loader-count="" className="text-center">
            {digits.map(value => <div key={value} className="h-[1em]">{value}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
