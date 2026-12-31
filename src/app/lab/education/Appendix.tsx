import { useRef } from "react";
import { CONFIG } from "@/config/constants";
import { live, project } from "./controller";
import { ControllerFilm } from "@/components/ControllerFilm";
import type { Metrics } from "./layoutMetrics";
import styles from "./education.module.css";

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
