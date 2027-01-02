"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SequenceControls, type Playback } from "@/components/ProjectPost/Frame";
import styles from "./player.module.css";

export const players = [
  { id: "A", name: "W kadrze" },
  { id: "B", name: "Podziałka" },
  { id: "C", name: "Klatki" },
] as const;

type Mode = typeof players[number]["id"];

const PlayerMode = createContext<Mode>("A");
const passage = {
  src: "/media/projects/folio-2026/story/passage.mp4",
  frames: 112, fps: 30, thumbnails: 12,
  Controls: PlayerControls,
};

export function PlayerStudy({ mode, children }: { mode?: Mode; children: ReactNode }) {
  return <PlayerMode value={mode ?? "A"}>
    <SequenceControls value={mode ? passage : null}>{children}</SequenceControls>
  </PlayerMode>;
}

const last = passage.frames - 1;
const ticks = Array.from({ length: passage.frames / 2 }, (_, i) =>
  <i key={i} style={{ "--tick": i / (passage.frames / 2 - 1) } as CSSProperties} />);
const frames = Array.from({ length: passage.thumbnails }, (_, i) =>
  <i key={i} style={{ backgroundPositionX: i / (passage.thumbnails - 1) * 100 + "%" }} />);

function time(frame: number) {
  return "0:" + (frame / passage.fps).toFixed(1).padStart(4, "0");
}

function counter(frame: number) {
  return String(frame + 1).padStart(3, "0");
}

function PlayerControls({ film, playing, toggle, seek }: Playback) {
  const mode = useContext(PlayerMode);
  const panel = useRef<HTMLDivElement>(null);
  const position = useRef<HTMLInputElement>(null);
  const resume = useRef(false);

  useLayoutEffect(() => {
    const video = film.current!;
    const bar = panel.current!;
    const input = position.current!;
    let handle = 0;
    let previous = -1;
    function paint() {
      const frame = Math.min(last, Math.floor(video.currentTime * passage.fps));
      if (frame === previous) return;
      previous = frame;
      input.value = String(frame);
      input.setAttribute("aria-valuetext", "Frame " + (frame + 1) + " of " + passage.frames);
      bar.style.setProperty("--progress", String(frame / last));
      bar.dataset.time = mode === "C" ? counter(frame) : time(frame);
    }
    function step() {
      paint();
      if (!video.paused) handle = requestAnimationFrame(step);
    }
    step();
    video.addEventListener("seeked", paint);
    video.addEventListener("timeupdate", paint);
    return () => {
      cancelAnimationFrame(handle);
      video.removeEventListener("seeked", paint);
      video.removeEventListener("timeupdate", paint);
    };
  }, [film, mode, playing]);

  return <div ref={panel} className={styles.controls} data-mode={mode} data-playing={playing || undefined}>
    <button type="button" className={styles.toggle} onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d={playing ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2.8a.7.7 0 0 1 1.05-.61l11.5 7.2a.72.72 0 0 1 0 1.22l-11.5 7.2A.7.7 0 0 1 5 17.2Z"} />
      </svg>
    </button>
    <div className={styles.track}>
      <div className={styles.meter} aria-hidden="true">
        {mode === "B" ? ticks : mode === "C" ? frames : null}
      </div>
      <input ref={position} aria-label="Video position" type="range" min="0" max={last} step="1" defaultValue="0"
        onPointerMove={event => {
          if (mode === "A" || event.pointerType === "touch") return;
          const box = event.currentTarget.getBoundingClientRect();
          const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
          const bar = panel.current!;
          bar.style.setProperty("--pointer", String(x));
          if (mode === "C") {
            const cell = Math.min(passage.thumbnails - 1, Math.floor(x * passage.thumbnails));
            bar.style.setProperty("--still", cell / (passage.thumbnails - 1) * 100 + "%");
          } else {
            event.currentTarget.parentElement!.dataset.hint = time(Math.round(x * last));
          }
        }}
        onPointerDown={() => { resume.current = playing; }}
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
          seek(frame === 0 ? 0 : (frame + .5) / passage.frames);
        }} />
    </div>
    <span aria-hidden="true" className={styles.total}>{mode === "C" ? passage.frames : time(passage.frames)}</span>
  </div>;
}

export function PlayerPicker({ mode, select }: { mode: Mode; select: (id: Mode) => void }) {
  const ref = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const dialog = ref.current!.closest("dialog")!;
    function press(event: KeyboardEvent) {
      if (!dialog.open || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if (event.key === "h") setHidden(value => !value);
      const player = players[Number(event.key) - 1];
      if (!player) return;
      event.preventDefault();
      select(player.id);
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [select]);

  useLayoutEffect(() => {
    const dialog = ref.current!.closest("dialog")!;
    const film = dialog.querySelector<HTMLVideoElement>(`video[src="${passage.src}"]`);
    if (!film) return;
    const article = dialog.querySelector("article")!;
    const frame = new ResizeObserver(() => {
      if (!dialog.open) return;
      const { top, height } = film.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(dialog).scrollPaddingTop) || 0;
      const heading = film.closest("section")?.getBoundingClientRect().top ?? top;
      const space = dialog.clientHeight - inset - height - 108;
      dialog.scrollTop += top - inset - Math.max(0, Math.min(top - heading + 6, space));
    });
    frame.observe(film);
    frame.observe(article);
    const stop = () => frame.disconnect();
    const events = ["wheel", "pointerdown", "keydown"];
    events.forEach(event => dialog.addEventListener(event, stop, { passive: true }));
    return () => {
      stop();
      events.forEach(event => dialog.removeEventListener(event, stop));
    };
  }, []);

  return <nav className={styles.picker} ref={ref} hidden={hidden} aria-label="Odtwarzacz" lang="pl">
    {players.map(({ id, name }, i) => <button key={id} type="button" aria-label={id + " · " + name}
      aria-pressed={mode === id} title={name} aria-keyshortcuts={String(i + 1)} onClick={() => select(id)}>{id}</button>)}
    <span>{players.find(item => item.id === mode)?.name}</span>
  </nav>;
}
