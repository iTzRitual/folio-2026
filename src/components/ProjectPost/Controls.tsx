"use client";

import { createContext, useContext, useLayoutEffect, useRef, type PointerEventHandler, type ReactNode, type RefObject } from "react";
import styles from "./controls.module.css";

type Track = {
  src: string;
  className: string;
  marks: ReactNode;
  onPointerMove: PointerEventHandler<HTMLInputElement>;
  label?: (frame: number) => string;
};

export const SequenceTrack = createContext<Track | null>(null);

export function filmTime(seconds: number) {
  const ticks = Math.round(seconds * 100);
  const minutes = Math.floor(ticks / 6000);
  const whole = String(Math.floor(ticks / 100) % 60).padStart(2, "0");
  return minutes + ":" + whole + "." + String(ticks % 100).padStart(2, "0");
}

type Props = {
  film: RefObject<HTMLVideoElement | null>;
  src: string;
  fps: number;
  duration: number;
  playing: boolean;
  toggle: () => void;
  seek: (fraction: number) => void;
};

export function Controls({ film, src, fps, duration, playing, toggle, seek }: Props) {
  const custom = useContext(SequenceTrack);
  const track = custom?.src === src ? custom : null;
  const panel = useRef<HTMLDivElement>(null);
  const position = useRef<HTMLInputElement>(null);
  const resume = useRef(false);
  const last = duration ? Math.max(1, Math.round(duration * fps) - 1) : 100;

  useLayoutEffect(() => {
    const video = film.current!;
    const bar = panel.current!;
    const input = position.current!;
    let handle = 0;
    let previous = -1;
    function paint() {
      const elapsed = video.currentTime;
      const frame = Math.min(last, Math.floor(elapsed * fps + 1e-4));
      const label = track?.label?.(frame) ?? filmTime(elapsed);
      if (bar.dataset.time !== label) bar.dataset.time = label;
      if (input.valueAsNumber !== frame) input.value = String(frame);
      if (previous !== frame) {
        previous = frame;
        bar.style.setProperty("--progress", String(frame / last));
        input.setAttribute("aria-valuetext", "Frame " + (frame + 1) + " of " + (last + 1));
      }
    }
    function step() {
      paint();
      if (!video.paused) handle = requestAnimationFrame(step);
    }
    step();
    video.addEventListener("seeking", paint);
    video.addEventListener("seeked", paint);
    video.addEventListener("timeupdate", paint);
    return () => {
      cancelAnimationFrame(handle);
      video.removeEventListener("seeking", paint);
      video.removeEventListener("seeked", paint);
      video.removeEventListener("timeupdate", paint);
    };
  }, [film, fps, last, track, playing]);

  return <div ref={panel} className={styles.controls + " " + (track?.className ?? styles.overlay)}
    data-playing={playing || undefined}>
    <button type="button" className={styles.toggle} onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
      {track && <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d={playing ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2.8a.7.7 0 0 1 1.05-.61l11.5 7.2a.72.72 0 0 1 0 1.22l-11.5 7.2A.7.7 0 0 1 5 17.2Z"} />
      </svg>}
    </button>
    <div className={styles.track} data-track="">
      <div className={styles.meter} data-meter="" aria-hidden="true">{track?.marks}</div>
      <input ref={position} aria-label="Video position" type="range" min="0" max={last} step="1" defaultValue="0"
        onPointerMove={track?.onPointerMove}
        onPointerDown={event => {
          resume.current = playing;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={() => {
          if (resume.current && film.current?.paused) toggle();
          resume.current = false;
        }}
        onPointerCancel={() => { resume.current = false; }}
        onKeyDown={event => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!event.repeat) toggle();
          }
        }}
        onInput={event => {
          const frame = event.currentTarget.valueAsNumber;
          seek(!duration || frame === last ? frame / last : frame / (fps * duration));
        }} />
    </div>
    {!!duration && <span aria-hidden="true" className={styles.total}>{track?.label?.(last) ?? filmTime(duration)}</span>}
  </div>;
}
