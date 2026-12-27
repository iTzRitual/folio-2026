"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from "react";
import { CONFIG } from "@/config/constants";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";

export interface LoaderHandle {
  advanceAssets(progress: number): void;
  advanceWorkstation(progress: number): void;
}

interface LoaderProps {
  ref: Ref<LoaderHandle>;
  ready: boolean;
  onComplete: () => void;
}

const digits = Array.from({ length: 101 }, (_, n) => String(n).padStart(3, "0"));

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
  const target = useEffectEvent(() => {
    const { assets, workstation } = progress.current;
    const { HYDRATED, ASSETS_LOADED, FIRST_FRAME } = CONFIG.loader;
    if (ready && workstation === 1) return 100;
    const loaded = workstation > 0 ? 1 : assets;
    const scene = ready ? FIRST_FRAME : HYDRATED + (ASSETS_LOADED - HYDRATED) * loaded;
    return Math.min(99, Math.floor(scene + (100 - FIRST_FRAME) * workstation));
  });
  const finish = useEffectEvent(onComplete);

  useEffect(() => {
    const counter = counterRef.current!;
    const block = blockRef.current!;
    const viewport = windowRef.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      return move(block, `scaleX(${from})`, `scaleX(${to})`, (IS_REPEAT_VISIT ? CONFIG.loader.REVEAL_DURATION_REPEAT : CONFIG.loader.REVEAL_DURATION) * 1000, "cubic-bezier(.76,0,.24,1)");
    };
    const count = async () => {
      const start = performance.now();
      let shown = 0;
      const pace = () => {
        if (reduced || !animation) return;
        const { ASSETS_LOADED, PENDING_STEP_MS, FINISH_STEP_MS } = CONFIG.loader;
        const pending = Math.min(1, (100 - target()) / (100 - ASSETS_LOADED));
        const remaining = countTime - (performance.now() - start);
        const step = Math.max(FINISH_STEP_MS, remaining / (100 - shown), PENDING_STEP_MS * pending ** 2);
        animation.updatePlaybackRate(1 / step);
      };
      while (!cancelled && shown < 100) {
        const next = target();
        if (next > shown) {
          const steps = next - shown;
          const moving = move(counter, `translateY(-${shown}em)`, `translateY(-${next}em)`, steps, `steps(${steps}, end)`);
          wake.current = pace;
          pace();
          await moving;
          shown = next;
        } else {
          await new Promise<void>(resolve => { wake.current = resolve; });
        }
        wake.current = null;
      }
    };
    const run = async () => {
      await wipe("right", 0, 1);
      viewport.style.opacity = "1";
      await wipe("left", 1, 0);
      await count();
      if (cancelled) return;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      if (IS_REPEAT_VISIT) {
        animation = viewport.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: reduced ? 0 : CONFIG.loader.REVEAL_DURATION_REPEAT * 1000,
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
