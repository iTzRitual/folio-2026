"use client";

import { useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/constants";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import Home from "../../page";
import styles from "./hands.module.css";

const start = CONFIG.workstation.PAPER.REACH_START;

const track = () => document.querySelector<HTMLElement>("[data-record-distance]");

function seek(value: number) {
  const spacer = track();
  if (!spacer) return;
  const t = start + (1 - start) * value;
  window.scrollTo({ top: spacer.offsetTop - innerHeight + spacer.offsetHeight * t, behavior: "instant" });
}

function Timeline() {
  const slider = useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = useState(false);
  const stop = () => setPlaying(false);

  useEffect(() => {
    const sync = () => {
      const spacer = track();
      if (!slider.current || !spacer?.offsetHeight) return;
      const t = (window.scrollY + innerHeight - spacer.offsetTop) / spacer.offsetHeight;
      slider.current.valueAsNumber = Math.max(0, Math.min(1, (t - start) / (1 - start)));
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const from = slider.current!.valueAsNumber;
    const replay = from > .998;
    const begin = performance.now() + (replay ? 1400 : 0);
    let id: number;
    const step = (now: number) => {
      const next = (replay ? 0 : from) + Math.max(0, now - begin) / 2350;
      seek(Math.min(1, next));
      if (next < 1) id = requestAnimationFrame(step);
      else stop();
    };
    id = requestAnimationFrame(step);
    const interrupt = (event: TouchEvent) => {
      if (!(event.target instanceof Element && event.target.closest("[data-lenis-prevent]"))) stop();
    };
    window.addEventListener("wheel", stop);
    window.addEventListener("touchstart", interrupt);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", interrupt);
    };
  }, [playing]);

  return <div className={styles.panel} role="group" aria-label="CV pickup controls" data-lenis-prevent="">
    <button type="button" aria-label={playing ? "Pause" : "Play pickup"} onClick={() => setPlaying(!playing)}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor">
        <path d={playing ? "M3 2h3.5v12H3zm6.5 0H13v12H9.5z" : "M4 1.5 14 8 4 14.5Z"} />
      </svg>
    </button>
    <input type="range" min="0" max="1" defaultValue="1" step=".001" ref={slider}
      aria-label="CV pickup" onChange={event => { stop(); seek(event.currentTarget.valueAsNumber); }} />
  </div>;
}

export function HandPreview() {
  const reduced = usePrefersReducedMotion();
  return <>
    <Home />
    {!reduced && <Timeline />}
  </>;
}
