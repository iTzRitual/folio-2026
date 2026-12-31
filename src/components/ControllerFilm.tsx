"use client";

import { useEffect, useRef, type RefObject } from "react";
import { controllerConfigurator as project } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { rootScrollLock, subscribeRootScrollLock } from "@/lib/rootScrollLock";

export function ControllerFilm({ replay, onVideo }: {
  replay?: RefObject<HTMLAnchorElement | null>;
  onVideo?: (clip: HTMLVideoElement) => () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const clip = video.current;
    if (!clip || reduced) return;
    const cleanup = onVideo?.(clip);
    const link = replay?.current;
    let inView = false;
    const sync = (event?: Event) => {
      if (!inView || rootScrollLock.active || document.hidden) {
        clip.pause();
      } else if (clip.paused && (!clip.ended || event?.type === "mouseenter" || event?.type === "focus")) {
        clip.playbackRate = link ? 1.25 : 1;
        clip.play().catch(() => {});
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .5;
      sync();
    }, { threshold: .5 });
    observer.observe(clip.parentElement!);
    const unsubscribe = subscribeRootScrollLock(sync);
    document.addEventListener("visibilitychange", sync);
    link?.addEventListener("mouseenter", sync);
    link?.addEventListener("focus", sync);
    return () => {
      inView = false;
      clip.pause();
      observer.disconnect();
      unsubscribe();
      cleanup?.();
      document.removeEventListener("visibilitychange", sync);
      link?.removeEventListener("mouseenter", sync);
      link?.removeEventListener("focus", sync);
    };
  }, [reduced, replay, onVideo]);

  return (
    <video key={reduced ? "poster" : replay ? "once" : "loop"} ref={video} muted playsInline loop={!replay}
      aria-hidden="true" preload="none" disablePictureInPicture draggable={false}
      src={reduced ? undefined : project.loop} poster={project.preview} />
  );
}
