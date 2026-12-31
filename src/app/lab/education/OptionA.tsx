import { useId } from "react";
import { live, project } from "./controller";
import type { Metrics } from "./layoutMetrics";
import education from "./education.module.css";
import styles from "./optionA.module.css";


export function OptionA({ metrics, children }: { metrics: Metrics; children: React.ReactNode }) {
  const description = useId();
  const { inline, em, start, education: { links, runs } } = metrics;
  const { label, action } = links[0];
  const indent = runs[0].x;

  return (
    <div className={styles.entry}>
      {children}
      <a className={styles.note} href={live} target="_blank" rel="noopener noreferrer"
        data-inline={inline || undefined}
        aria-label={`Try it live · ${project.title}, Appendix A (opens in a new tab)`}
        aria-describedby={description}
        style={{ fontSize: label.size, scrollMarginTop: start }}>
        <span className={styles.caption}>
          <span>
            <span className={styles.reference} style={{ width: inline ? indent : undefined }}>Appendix A</span>
            {project.title}
          </span>
          <span className={styles.credit}>Blender model · Three.js web app</span>
        </span>
        <span className={education.action} style={{ width: inline ? action.width : undefined }}>Try it live</span>
        <span className={styles.thumb} aria-hidden="true" style={{ right: `calc(100% - ${indent - em * .45}px)` }}>
          <span className={education.crop} style={{ backgroundImage: `url(${project.preview})` }} />
        </span>
      </a>
      <span hidden id={description}>I modeled the controller in Blender and built the web app with Three.js.</span>
    </div>
  );
}
