"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import type { Shot } from "./types";

export type Playback = {
  film: RefObject<HTMLVideoElement | null>;
  playing: boolean;
  toggle: () => void;
  seek: (fraction: number) => void;
};

export const SequenceControls = createContext<{ src: string; Controls: ComponentType<Playback> } | null>(null);

export function Picture({ shot, priority = false }: { shot: Shot; priority?: boolean }) {
  return <Image unoptimized draggable={false} src={shot.src} alt={shot.alt}
    width={shot.width} height={shot.height} loading={priority ? "eager" : "lazy"} />;
}

export function Sequence({ src, poster, caption }: { src: string; poster: Shot; caption?: string }) {
  const override = useContext(SequenceControls);
  const Controls = override?.src === src ? override.Controls : null;
  const film = useRef<HTMLVideoElement>(null);
  const position = useRef<HTMLInputElement>(null);
  const pending = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = film.current;
    if (!node) return;
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) node.pause();
    });
    visibility.observe(node);
    return () => {
      visibility.disconnect();
      node.pause();
    };
  }, []);

  function toggle() {
    const video = film.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }

  function seek(fraction: number) {
    const video = film.current;
    if (!video) return;
    video.pause();
    if (video.duration) video.currentTime = fraction * video.duration;
    else {
      if (pending.current == null) video.load();
      pending.current = fraction;
    }
  }

  return <figure data-sequence="">
    {failed ? <Picture shot={poster} /> : <div data-clip="">
      <video ref={film} src={src} muted playsInline poster={poster.src} preload="none" aria-label={poster.alt}
        width={poster.width} height={poster.height} onError={() => setFailed(true)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onLoadedMetadata={({ currentTarget: video }) => {
          if (pending.current != null) {
            video.currentTime = pending.current * video.duration;
            pending.current = null;
          }
        }}
        onTimeUpdate={({ currentTarget: video }) => {
          if (position.current && video.duration) position.current.value = String(video.currentTime / video.duration);
        }} />
      {Controls ? <Controls film={film} playing={playing} toggle={toggle} seek={seek} /> : <div data-basic="">
        <button type="button" onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <input ref={position} aria-label="Video position" type="range" min="0" max="1" step=".01" defaultValue="0"
          onInput={event => seek(event.currentTarget.valueAsNumber)} />
      </div>}
    </div>}
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}
