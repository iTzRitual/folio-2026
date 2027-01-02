"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Controls } from "./Controls";
import type { Shot } from "./types";

export function Picture({ shot, priority = false }: { shot: Shot; priority?: boolean }) {
  return <Image unoptimized draggable={false} src={shot.src} alt={shot.alt}
    width={shot.width} height={shot.height} loading={priority ? "eager" : "lazy"} />;
}

type SequenceProps = { src: string; poster: Shot; caption?: string; fps?: number; frames?: number };

export function Sequence({ src, poster, caption, fps = 30, frames = 0 }: SequenceProps) {
  const film = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(frames / fps);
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
          if (Number.isFinite(video.duration)) setDuration(video.duration);
          if (pending.current != null) {
            video.currentTime = pending.current * video.duration;
            pending.current = null;
          }
        }} />
      <Controls src={src} film={film} fps={fps} duration={duration} playing={playing} toggle={toggle} seek={seek} />
    </div>}
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}
