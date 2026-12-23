"use client";

import { useLenis } from "lenis/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/constants";
import { DRIFT_VARIANTS, isDrift, LOOP_VARIANTS, loopFamily, loopFromId, scrollTimeline, type LoopVariant } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";
import styles from "./LoopPreview.module.css";

const choices = {
  drift: ["Dryf", "M3 8c5 0 6-4 10-4s5 3 8 3M3 13c5 0 6-4 10-4s5 3 8 3M3 18c5 0 6-4 10-4s5 3 8 3"],
  orbit: ["Orbita", "M5 18C-2 9 10 0 18 6S17 24 8 20M4 13C-3 21 9 18 16 13S23 5 18 6"],
  raster: ["Piksele", "M3 4h7v7H3zM14 4h3v3h-3zM3 15h4v4H3zM12 13h5v5h-5zM20 9h1v1h-1zM20 20h1v1h-1z"],
  lens: ["Soczewka", "M12 3a9 9 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0"],
  prism: ["Pryzmat", "M3 7l4-3v13l-4 3zM10 7l4-3v13l-4 3zM17 7l4-3v13l-4 3z"],
  signal: ["Kineskop", "M2 12h20M12 7v10M5 7V5h3M16 5h3v2M5 17v2h3M16 19h3v-2"],
  return: ["Powrót do CRT", "M3 5h18v13H3zM8 9h8v5H8zM9 21h6"],
} satisfies Record<typeof LOOP_VARIANTS[number], [string, string]>;

const drifts = {
  drift: "Fala",
  "drift-slope": "Skos",
  "drift-vinyl": "Winyl",
};

const C = CONFIG.scrollLoop;
type Playback = "single" | "all" | "drifts";

function Glyph({ path }: { path: string }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>;
}

export default function LoopPreview({ variant, onChange, overflowViewports, reducedMotion }: {
  variant: LoopVariant;
  onChange: (variant: LoopVariant) => void;
  overflowViewports: number;
  reducedMotion: boolean;
}) {
  const lenis = useLenis();
  const family = loopFamily(variant);
  const range = useRef<HTMLInputElement>(null);
  const number = useRef<HTMLOutputElement>(null);
  const progress = useRef(0);
  const frame = useRef(0);
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const display = useCallback((p: number) => {
    progress.current = p;
    if (range.current) {
      range.current.value = String(Math.round(p * 1000));
      range.current.setAttribute("aria-valuetext", `${Math.round(p * 100)}%`);
      range.current.style.setProperty("--progress", `${p * 100}%`);
    }
    if (number.current) number.current.value = `${Math.round(p * 100)}%`;
  }, []);

  const seek = useCallback((fraction: number) => {
    if (rootScrollLock.active) return;
    const { loopStart, limit } = scrollTimeline(window.innerHeight, overflowViewports, true);
    const y = fraction >= 1 ? 0 : Math.floor(loopStart + ((lenis?.limit ?? limit) - loopStart) * fraction);
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else window.scrollTo(0, y);
    display(fraction);
  }, [display, lenis, overflowViewports]);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setPlaying(null);
  }, []);

  const select = useCallback((next: LoopVariant) => {
    onChange(next);
    window.history.replaceState(window.history.state, "", "#" + next);
  }, [onChange]);

  const play = useCallback((next: LoopVariant, mode: Playback, from = 0) => {
    cancelAnimationFrame(frame.current);
    select(next);
    seek(from);
    if (reducedMotion) return;
    setPlaying(mode);
    let start: number | undefined;
    const sequence: readonly LoopVariant[] = mode === "drifts" ? DRIFT_VARIANTS : LOOP_VARIANTS;
    let index = sequence.indexOf(next);
    const tick = (now: number) => {
      if (rootScrollLock.active) return stop();
      start ??= now - from * C.PREVIEW_DURATION_MS;
      const elapsed = now - start;
      const p = Math.min(1, elapsed / C.PREVIEW_DURATION_MS);
      seek(p);
      if (p === 1) {
        if (mode === "single" || index === sequence.length - 1) return stop();
        if (elapsed >= C.PREVIEW_DURATION_MS + C.PREVIEW_HOLD_MS) {
          select(sequence[++index]);
          seek(0);
          start = now;
        }
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [reducedMotion, seek, select, stop]);

  useEffect(() => {
    if (!lenis && !reducedMotion) return;
    const initial = loopFromId(location.hash.slice(1)) ?? loopFromId(new URLSearchParams(location.search).get("loop"));
    if (initial) onChange(initial);
    const first = requestAnimationFrame(() => {
      stop();
      seek(0);
    });
    const sync = () => {
      const { loopStart, limit } = scrollTimeline(innerHeight, overflowViewports, true);
      const y = window.scrollY;
      display(y === 0 ? 1 : Math.max(0, Math.min(1, (y - loopStart) / ((lenis?.limit ?? limit) - loopStart))));
    };
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || rootScrollLock.active) return;
      if (event.target instanceof HTMLElement && event.target.closest("textarea, input:not([type=range]), [contenteditable]")) return;
      if (event.key === "Escape") setCollapsed(value => !value);
      if (/^[abc]$/i.test(event.key)) play(DRIFT_VARIANTS["abc".indexOf(event.key.toLowerCase())], "single");
      if (/^[1-7]$/.test(event.key)) play(LOOP_VARIANTS[Number(event.key) - 1], "single");
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(event.key)) stop();
    };
    const interrupt = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-loop-controls]")) return;
      stop();
    };
    window.addEventListener("scroll", sync);
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("pointerdown", interrupt, true);
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(frame.current);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("keydown", key);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("pointerdown", interrupt, true);
    };
  }, [display, lenis, onChange, overflowViewports, play, reducedMotion, seek, stop]);

  return <aside lang="pl" aria-label="Podgląd pętli przewijania" className={styles.panel} data-loop-controls="" data-lenis-prevent-touch data-collapsed={collapsed}>
    <div className={styles.row}>
      <button type="button" className={styles.play} aria-label={playing ? "Wstrzymaj" : "Odtwórz przejście"}
        disabled={reducedMotion} onClick={() => playing ? stop() : play(variant, "single", progress.current >= 1 ? 0 : progress.current)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
          <path d={playing ? "M3 2h3.5v12H3zM9.5 2H13v12H9.5z" : "M4 1.8v12.4L14 8z"} />
        </svg>
      </button>
      <strong>{isDrift(variant) ? "Dryf · " + drifts[variant] : choices[family][0]}</strong>
      <input ref={range} type="range" min="0" max="1000" defaultValue="0"
        aria-label="Postęp przejścia" onPointerDown={stop}
        onChange={event => { stop(); seek(Number(event.target.value) / 1000); }} />
      <output ref={number} aria-live="off">0%</output>
      <button type="button" aria-label="Wróć do CV" title="Wróć do CV" onClick={() => { stop(); seek(0); }}>
        <Glyph path="M4 9a8 8 0 1 1 0 6M4 3v6h6" />
      </button>
      <button type="button" className={styles.all} aria-label={playing === "all" ? "Zatrzymaj serię" : "Pokaż 7 przejść"} disabled={reducedMotion} aria-pressed={playing === "all"}
        onClick={() => playing === "all" ? stop() : play(LOOP_VARIANTS[0], "all")}>
        <Glyph path="M3 6h16M3 12h9M3 18h6M16 12l6 4-6 4z" />
        <span>{playing === "all" ? "Zatrzymaj" : "Pokaż 7"}</span>
      </button>
      <button type="button" aria-label={collapsed ? "Rozwiń panel" : "Zwiń panel"} title="Esc" onClick={() => setCollapsed(!collapsed)}>
        <Glyph path={collapsed ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
      </button>
    </div>
    {!collapsed && <div className={styles.options}>
      {LOOP_VARIANTS.map((id, i) => <button key={id} type="button" aria-label={`${i + 1}. ${choices[id][0]}`}
        title={choices[id][0]} aria-pressed={family === id} onClick={() => play(id, "single")}>
        <Glyph path={choices[id][1]} />
        <span>0{i + 1}</span>
      </button>)}
    </div>}
    {isDrift(variant) && !collapsed && playing !== "all" && !reducedMotion && (
      <div role="group" aria-label="Warianty Dryfu" className={styles.drifts}>
        {DRIFT_VARIANTS.map((id, i) => <button type="button" key={id}
          aria-label={`${"ABC"[i]}. ${drifts[id]}`} aria-pressed={variant === id}
          onClick={() => play(id, "single")}>
          <span>{"ABC"[i]}</span>{drifts[id]}
        </button>)}
        <button type="button" aria-pressed={playing === "drifts"} aria-label="Porównaj trzy wersje Dryfu"
          onClick={() => playing === "drifts" ? stop() : play("drift", "drifts")}>
          <Glyph path={playing === "drifts" ? "M8 5v14M16 5v14" : "M3 6h16M3 12h9M3 18h6M16 12l6 4-6 4z"} />
          {playing === "drifts" ? "Stop" : "Porównaj"}
        </button>
      </div>
    )}
    {reducedMotion && !collapsed && <p>Ograniczony ruch w systemie. Przeciągnij suwak, aby zobaczyć łagodne przenikanie.</p>}
  </aside>;
}
