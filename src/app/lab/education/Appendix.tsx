import { useEffect, useRef, type RefObject } from "react";
import { CONFIG } from "@/config/constants";
import { live, project } from "./controller";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { rootScrollLock, subscribeRootScrollLock } from "@/lib/rootScrollLock";
import type { Metrics } from "./layoutMetrics";
import styles from "./education.module.css";

export function ControllerFilm({ replay }: { replay?: RefObject<HTMLAnchorElement | null> }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const clip = video.current;
    if (!clip || reduced) return;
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
      document.removeEventListener("visibilitychange", sync);
      link?.removeEventListener("mouseenter", sync);
      link?.removeEventListener("focus", sync);
    };
  }, [reduced, replay]);

  return (
    <video key={reduced ? "poster" : replay ? "once" : "loop"} ref={video} muted playsInline loop={!replay}
      aria-hidden="true" preload="none" disablePictureInPicture draggable={false}
      src={reduced ? undefined : project.loop} poster={project.preview} />
  );
}

export function Appendix({ metrics, visible, film }: { metrics: Metrics; visible: boolean; film: boolean }) {
  const liveLink = useRef<HTMLAnchorElement>(null);
  const { inline, education, em } = metrics;
  const { label, cover } = education.links[0];

  return (
    <div className={styles.insert} data-visible={visible || undefined} inert={!visible}>
      <div>
        <div className={styles.appendix} data-inline={inline || undefined}
          style={{
            marginLeft: inline ? (cover?.width ?? 0) + CONFIG.qualifications.THUMB_GAP * em : 0,
            gridTemplateColumns: inline ? `6.4em 1fr ${CONFIG.qualifications.ACTION_WIDTH}em` : undefined,
          }}>
          <div className={styles.object} aria-hidden="true">
            <div className={film ? styles.film : styles.crop}>
              {visible && <ControllerFilm replay={film ? undefined : liveLink} />}
            </div>
          </div>
          <div className={styles.caption}>
            <h4>{project.title}</h4>
            <span style={{ fontSize: label.size }}>Appendix</span>
          </div>
          <p>I modeled this controller in Blender, then used Three.js to let you rotate and recolor it in your browser.</p>
          <a className={styles.live} ref={liveLink} href={live} rel="noopener noreferrer" target="_blank"
            aria-label="Try it live · Controller Configurator, opens in a new tab">
            <span className={styles.action} style={{ fontSize: label.size }}>Try it live</span>
          </a>
        </div>
      </div>
    </div>
  );
}
