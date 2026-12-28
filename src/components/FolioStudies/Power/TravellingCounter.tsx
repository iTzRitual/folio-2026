import { useImperativeHandle, useRef, type CSSProperties, type Ref } from "react";
import { POWER } from "@/config/studyPower";
import { HERO_SAFE_WIDTH_CSS } from "@/lib/heroSafeZone";
import type { SignatureLayout } from "../Entrance/signature";
import { counterPose, field } from "./motion";
import css from "./Power.module.css";

export type DrawCounter = (layout: SignatureLayout, progress: number, reveal: number) => void;

const { minSize, maxSize, size } = POWER.counter;
const initial = {
  transform: `translateX(calc((100vw - ${HERO_SAFE_WIDTH_CSS}) / 2))`,
  fontSize: `clamp(${minSize}px, ${HERO_SAFE_WIDTH_CSS} * ${size}, ${maxSize}px)`,
  "--pitch": `max(2px, calc(var(--plate) * ${field.pitchRatio}))`,
  "--scan-ink": `color-mix(in srgb, var(--bg) ${POWER.line.opacity * 100}%, var(--phosphor))`,
  "--scan-width": `calc(var(--pitch) * ${POWER.line.height})`,
} as CSSProperties;

export function TravellingCounter({ ref }: { ref: Ref<DrawCounter> }) {
  const marker = useRef<HTMLDivElement>(null);
  const value = useRef<HTMLSpanElement>(null);
  const leading = useRef<HTMLSpanElement>(null);
  const digit = useRef<HTMLSpanElement>(null);

  useImperativeHandle(ref, () => {
    let previous: SignatureLayout | undefined;
    let position = -1;
    let sweep = 0;
    let exit = 0;
    let percent = 0;

    return (layout, progress, reveal) => {
      if (exit === 1 || (previous === layout && position === progress && !reveal)) return;
      const el = marker.current!;
      const pose = counterPose(layout, progress, reveal);
      if (layout !== previous) el.style.fontSize = `${pose.size}px`;
      if (layout !== previous || progress !== position) {
        el.style.transform = `translate3d(calc(${pose.anchor}px - ${progress * 100}%), 0, 0)`;
        previous = layout;
        position = progress;
      }
      const next = Math.floor(progress * 100);
      if (next !== percent) {
        leading.current!.textContent = String(Math.floor(next / 10));
        digit.current!.textContent = String(next % 10);
        percent = next;
      }
      if (pose.sweep !== sweep) {
        el.style.setProperty("--wash", `${pose.sweep * 100}%`);
        sweep = pose.sweep;
      }
      if (pose.exit !== exit) {
        value.current!.style.transform = `translateY(${-pose.exit * 100}%)`;
        el.hidden = pose.exit === 1;
        exit = pose.exit;
      }
    };
  }, []);

  return (
    <div ref={marker} style={initial} className={css.marker} data-loading-marker="">
      <span ref={value} className={css.figure}>
        <span className={css.counterSignal}>
          <span data-loading-value="" className={css.number}>
            <span ref={leading}>0</span><span ref={digit}>0</span>
          </span>
          <span className={css.unit}>%</span>
        </span>
      </span>
    </div>
  );
}
