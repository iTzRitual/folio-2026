"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Shot } from "./types";

export function Picture({ shot, priority = false }: { shot: Shot; priority?: boolean }) {
  return <Image unoptimized draggable={false} src={shot.src} alt={shot.alt}
    width={shot.width} height={shot.height} loading={priority ? "eager" : "lazy"} />;
}

export function Sequence({ src, poster, caption }: { src: string; poster: Shot; caption?: string }) {
  const film = useRef<HTMLVideoElement>(null);
  const position = useRef<HTMLInputElement>(null);
  const seek = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = film.current;
    if (!node) return;
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) node.pause();
    });
    visibility.observe(node);
    return () => visibility.disconnect();
  }, []);
  return <figure data-sequence="">
    {failed ? <Picture shot={poster} /> : <>
      <video ref={film} src={src} muted playsInline poster={poster.src} preload="none" aria-label={poster.alt}
        width={poster.width} height={poster.height} onError={() => setFailed(true)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onLoadedMetadata={({ currentTarget: video }) => {
          if (seek.current != null) {
            video.currentTime = seek.current * video.duration;
            seek.current = null;
          }
        }}
        onTimeUpdate={({ currentTarget: video }) => {
          if (position.current && video.duration) position.current.value = String(video.currentTime / video.duration);
        }} />
      <div>
        <button type="button" onClick={() => {
          const video = film.current;
          if (!video) return;
          if (video.paused) void video.play().catch(() => setPlaying(false));
          else video.pause();
        }}>{playing ? "[ Pause ]" : "[ Play ]"}</button>
        <input ref={position} aria-label="Video position" type="range" min="0" max="1" step=".01" defaultValue="0"
          onInput={event => {
            const video = film.current;
            if (!video) return;
            video.pause();
            const t = event.currentTarget.valueAsNumber;
            if (video.duration) video.currentTime = t * video.duration;
            else {
              if (seek.current == null) video.load();
              seek.current = t;
            }
          }} />
      </div>
    </>}
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}
