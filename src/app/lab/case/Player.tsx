"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { filmTime, SequenceTrack } from "@/components/ProjectPost/Controls";
import { passage } from "@/components/ProjectPost/stories/folio2026";
import styles from "./player.module.css";

export const players = [
  { id: "A", name: "W kadrze" },
  { id: "B", name: "Podziałka" },
  { id: "C", name: "Klatki" },
] as const;

type Mode = typeof players[number]["id"];

const thumbnails = 12;
const ticks = Array.from({ length: passage.frames / 2 }, (_, i) =>
  <i key={i} style={{ "--tick": i / (passage.frames / 2 - 1) } as CSSProperties} />);
const frames = Array.from({ length: thumbnails }, (_, i) =>
  <i key={i} style={{ backgroundPositionX: i / (thumbnails - 1) * 100 + "%" }} />);

function point(event: PointerEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const box = input.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  const track = input.parentElement!;
  track.style.setProperty("--pointer", String(x));
  return { track, x };
}

const ruler = {
  src: passage.src,
  className: styles.ruler,
  marks: ticks,
  onPointerMove(event: PointerEvent<HTMLInputElement>) {
    if (event.pointerType === "touch") return;
    const { track, x } = point(event);
    track.dataset.hint = filmTime(x * passage.frames / passage.fps);
  },
};

const strip = {
  src: passage.src,
  className: styles.strip,
  marks: frames,
  label: (frame: number) => String(frame + 1).padStart(3, "0"),
  onPointerMove(event: PointerEvent<HTMLInputElement>) {
    if (event.pointerType === "touch") return;
    const { track, x } = point(event);
    const cell = Math.min(thumbnails - 1, Math.floor(x * thumbnails));
    track.style.setProperty("--still", cell / (thumbnails - 1) * 100 + "%");
  },
};

export function PlayerStudy({ mode, children }: { mode?: Mode; children: ReactNode }) {
  return <SequenceTrack value={mode === "B" ? ruler : mode === "C" ? strip : null}>{children}</SequenceTrack>;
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
