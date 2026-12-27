"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { preload } from "react-dom";
import { ENTRANCE } from "@/config/studyEntrance";
import { OFFSET } from "@/config/studyOffset";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";
import type { OpeningProps } from "./index";
import css from "./Print.module.css";

const timing = ENTRANCE.print;

const ease = (value: number, [start, end]: readonly [number, number]) => {
  const x = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return x * x * (3 - 2 * x);
};

function destination() {
  const { marginX } = calculateHeroSafeZone({ viewportWidth: innerWidth, viewportHeight: innerHeight });
  const width = innerWidth - 2 * marginX;
  const height = Math.min(width * OFFSET.skull.widthLimit, innerHeight * OFFSET.skull.height);
  return {
    x: width * (OFFSET.skull.center - .5),
    y: innerHeight * (OFFSET.skull.top - .5) + height / 2,
    size: height * timing.handoff,
  };
}

export default function Print({ progress, ready, onComplete, onPresent }: OpeningProps) {
  preload("/folio-studies/contour.webp", { as: "image", crossOrigin: "anonymous", fetchPriority: "high" });
  const intro = useFolioStudy()?.entryProgress;
  const stamp = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const carrier = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const leaving = useEffectEvent(() => ready);
  const begin = useEffectEvent(() => onPresent?.());
  const finish = useEffectEvent(onComplete);

  useEffect(() => {
    const drawing = stamp.current!;
    const counter = number.current!;
    const rule = carrier.current!;
    const background = paper.current!;
    let last = -1;
    let start = 0;
    let target = destination();
    const update = () => { target = destination(); };
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const p = progress.current;
      if (p !== last) {
        const [from, to] = timing.scan;
        const edge = (from + p * (to - from)) * 100;
        drawing.style.setProperty("--edge", edge.toFixed(2) + "%");
        const label = String(Math.floor(p * 100)).padStart(3, "0");
        if (counter.textContent !== label) counter.textContent = label;
        last = p;
      }
      if (!start && leaving()) {
        start = now;
        begin();
      }
      if (start) {
        const t = intro?.read() ?? 1;
        const arc = ease(t, timing.travel);
        const scale = 1 + arc * (target.size / (innerHeight * timing.height) - 1);
        drawing.style.transform = "translate3d(" + (target.x * arc) + "px," +
          (target.y * (1 - (1 - arc) ** 1.38)) + "px,0) scale(" + scale + ")";
        drawing.style.opacity = String(1 - ease(t, timing.overlay));
        rule.style.opacity = String(1 - ease(t, timing.label));
        background.style.opacity = String(1 - ease(t, timing.background));
        if (t >= timing.end || now - start > timing.maxWaitMs) {
          finish();
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
    };
  }, [progress, intro]);

  return (
    <div className={css.sheet}>
      <div className={css.paper} ref={paper} />
      <div className={css.plate}>
        <div className={css.stamp} ref={stamp}>
          <div className={css.layer + " " + css.sketch} />
          <div className={css.layer + " " + css.ink} />
          <div className={css.sweep}><div className={css.wash} /></div>
          <div className={css.carrier} ref={carrier}>
            <span className={css.leader} ref={number}>000</span>
          </div>
        </div>
      </div>
    </div>
  );
}
