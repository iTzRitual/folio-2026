"use client";

import { useRef } from "react";
import { preload } from "react-dom";
import { ENTRANCE } from "@/config/studyEntrance";
import { OFFSET } from "@/config/studyOffset";
import type { OpeningProps } from "./index";
import { smooth } from "./signature";
import { useOpeningFrame } from "./useOpeningFrame";
import css from "./Print.module.css";

const timing = ENTRANCE.print;

export default function Print(props: OpeningProps) {
  preload("/folio-studies/contour.webp", { as: "image", crossOrigin: "anonymous", fetchPriority: "high" });
  const stamp = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const carrier = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const last = useRef(-1);

  useOpeningFrame(props, timing.end, ({ layout, loading, reveal }) => {
    const drawing = stamp.current!;
    if (loading !== last.current) {
      const [from, to] = timing.scan;
      const edge = (from + loading * (to - from)) * 100;
      drawing.style.setProperty("--edge", edge.toFixed(2) + "%");
      const label = String(Math.floor(loading * 100)).padStart(3, "0");
      if (number.current!.textContent !== label) number.current!.textContent = label;
      last.current = loading;
    }
    if (reveal === 0) return;
    const { width, height } = layout;
    const skullHeight = Math.min(width * OFFSET.skull.widthLimit, height * OFFSET.skull.height);
    const x = width * (OFFSET.skull.center - .5);
    const y = height * (OFFSET.skull.top - .5) + skullHeight / 2;
    const arc = smooth(reveal, ...timing.travel);
    const scale = 1 + arc * (skullHeight * timing.handoff / (height * timing.height) - 1);
    drawing.style.transform = `translate3d(${x * arc}px, ${y * (1 - (1 - arc) ** 1.38)}px, 0) scale(${scale})`;
    drawing.style.opacity = String(1 - smooth(reveal, ...timing.overlay));
    carrier.current!.style.opacity = String(1 - smooth(reveal, ...timing.label));
    paper.current!.style.opacity = String(1 - smooth(reveal, ...timing.background));
  });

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
