"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";

export const PlayingFilm = createContext(-1);

export function GalleryFilm({ index }: { index: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const selected = useContext(PlayingFilm) === index;
  const item = projectsData[index];

  useEffect(() => {
    const node = video.current;
    if (!node || !selected) return;
    const play = () => {
      if (document.hidden) node.pause();
      else void node.play().catch(() => {});
    };
    const timer = window.setTimeout(() => {
      document.addEventListener("visibilitychange", play);
      play();
    }, node.readyState > 1 ? 0 : CONFIG.projectPreview.PLAY_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", play);
      node.pause();
    };
  }, [selected]);

  return (
    <video ref={video} data-gallery-film={item.slug} poster={item.preview} src={item.loop}
      aria-hidden="true" muted playsInline loop preload="none"
      style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }} />
  );
}
