import { useEffect, useRef } from "react";
import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { rootScrollLock, subscribeRootScrollLock } from "@/lib/rootScrollLock";
import type { Metrics } from "./layoutMetrics";
import styles from "./education.module.css";

const project = projectsData.find(item => item.slug === "controller-configurator")!;
const live = "https://r3f-controller-configurator-2025.vercel.app/";

function play(clip: HTMLVideoElement) {
  clip.playbackRate = 1.25;
  clip.play().catch(() => {});
}

export function Appendix({ metrics, visible }: { metrics: Metrics; visible: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();
  const { inline, education, em } = metrics;
  const { label, cover } = education.links[0];

  useEffect(() => {
    const clip = video.current;
    if (!clip || !visible || reduced) return;
    if (clip.ended) clip.currentTime = 0;
    let inView = false;
    const sync = () => {
      if (!inView || rootScrollLock.active || document.hidden) clip.pause();
      else if (!clip.ended) play(clip);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= .5;
      sync();
    }, { threshold: .5 });
    observer.observe(clip.parentElement!);
    const unsubscribe = subscribeRootScrollLock(sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clip.pause();
      observer.disconnect();
      unsubscribe();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [visible, reduced]);

  const replay = () => {
    if (!reduced && video.current?.paused) play(video.current);
  };

  return (
    <div className={styles.insert} data-visible={visible || undefined} inert={!visible}>
      <div>
        <div className={styles.appendix} data-inline={inline || undefined}
          style={{
            marginLeft: inline ? (cover?.width ?? 0) + CONFIG.qualifications.THUMB_GAP * em : 0,
            gridTemplateColumns: inline ? `6.4em 1fr ${CONFIG.qualifications.ACTION_WIDTH}em` : undefined,
          }}>
          <div className={styles.object} aria-hidden="true">
            <div className={styles.crop}>
              <video ref={video} muted playsInline preload="none" disablePictureInPicture
                src={project.loop} poster={project.preview} />
            </div>
          </div>
          <div className={styles.caption}>
            <h4>{project.title}</h4>
            <span style={{ fontSize: label.size }}>Appendix A</span>
          </div>
          <p>I modeled this controller in Blender, then used Three.js to let you rotate and recolor it in your browser.</p>
          <a className={styles.live} href={live} rel="noopener noreferrer" target="_blank"
            onMouseEnter={replay} onFocus={replay} aria-label="Try it live · Controller Configurator, opens in a new tab">
            <span className={styles.action} style={{ fontSize: label.size }}>Try it live</span>
          </a>
        </div>
      </div>
    </div>
  );
}
