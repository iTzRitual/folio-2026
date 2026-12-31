"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { CONFIG } from "@/config/constants";
import { useTheme } from "@/context/ThemeContext";
import { headerContent, heroContent } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { useFontsReady } from "@/hooks/useFontsReady";
import type { Publication } from "@/lib/qualificationsLayout";
import { Appendix } from "./Appendix";
import { educationMetrics, type Metrics } from "./layoutMetrics";
import styles from "./education.module.css";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: headerContent.timeZone,
  timeStyle: "long",
});

function Clock() {
  const [time, setTime] = useState(() => clock.format(new Date()));
  useEffect(() => {
    const interval = window.setInterval(() => setTime(clock.format(new Date())), 1000);
    return () => clearInterval(interval);
  }, []);
  return <time>{time}</time>;
}

function Masthead({ metrics }: { metrics: Metrics }) {
  const { theme, setTheme } = useTheme();
  const { edge, header, top, nameTop, signature, role, compact } = metrics;
  return (
    <header className={styles.masthead} style={{ paddingInline: edge, paddingTop: nameTop }}>
      <div className={styles.tools} style={{ top, insetInline: edge, fontSize: header }}>
        <Clock />
        <div role="group" aria-label="Color theme">
          {headerContent.themeOptions.map(option => (
            <button type="button" key={option} aria-label={option} aria-pressed={option === theme} onClick={() => setTheme(option)}>
              {option}
            </button>
          ))}
        </div>
        <a href={headerContent.contact.href}>{headerContent.contact.label}</a>
      </div>
      <div className={styles.signature}>
        <h1 style={{ fontSize: signature }}>{heroContent.title}</h1>
        <div style={{ fontSize: role, color: compact ? "var(--text-body)" : "var(--text-stacked)" }}>
          {heroContent.professions.map(role => <p key={role}>{role}</p>)}
        </div>
      </div>
    </header>
  );
}

const leaves = [
  [CONFIG.qualifications.BACK_TILT, "-next", "#bcbab7"],
  [CONFIG.qualifications.INNER_TILT, "-next", "#deddd9"],
  [CONFIG.qualifications.COVER_TILT, "", "#fff"],
] as const;

const colors = {
  textPrimary: "var(--text-primary)",
  textSecondary: "var(--text-secondary)",
  textBody: "var(--text-body)",
  textHint: "var(--text-hint)",
};

function Degree({ publication, metrics, end }: { publication: Publication; metrics: Metrics; end: number }) {
  const { thesis, cover, href, heading, label } = publication;
  const source = useRef<HTMLSpanElement>(null);
  const dismiss = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => dismiss.current?.(), []);
  if (!thesis || !cover) return null;
  const pdf = href + "#page=" + thesis.entry;
  const open = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const caller = event.currentTarget;
    try {
      const { openThesis } = await import("@/components/ThesisReader/reader");
      if (caller.isConnected && source.current) dismiss.current = openThesis(thesis, caller, source.current);
    } catch {
      window.location.assign(pdf);
    }
  };

  return (
    <div className={styles.degree} style={{ height: end - heading.y }}>
      {metrics.education.runs.filter(run => run.y >= heading.y && run.y < end && run !== label).map(run => {
        const Tag = run.text === thesis.field ? "h3" : "span";
        return (
          <Tag key={run.x + "-" + run.y} style={{
            left: run.x, top: run.y - heading.y, fontSize: run.size,
            letterSpacing: run.tracking + "em", color: colors[run.role],
          }}>{run.text}</Tag>
        );
      })}
      <a className={styles.read} href={pdf} target="_blank" rel="noopener noreferrer"
        style={{ scrollMarginTop: metrics.start }} onClick={open} aria-haspopup="dialog" aria-label={`View thesis · ${thesis.field}, PDF in Polish`}>
        <span className={styles.stack} ref={source} style={{ width: cover.width, height: cover.height }}>
          {leaves.map(([tilt, suffix, tint]) => (
            <span key={tilt} style={{
              backgroundColor: tint,
              backgroundImage: `url(/theses/${thesis.id}${suffix}.webp)`,
              rotate: -tilt + "deg",
              "--fan": -Math.sign(tilt) * CONFIG.qualifications.FAN + "deg",
            } as CSSProperties} />
          ))}
        </span>
        <span className={styles.action} style={{ left: label.x, top: label.y - heading.y, fontSize: label.size }}>
          {label.text}
        </span>
      </a>
    </div>
  );
}

function Education({ metrics, after }: { metrics: Metrics; after: boolean }) {
  const { em, width, heading, column, inset, start, education, rowGap } = metrics;
  return (
    <main className={styles.sheet} style={{
      width: column + width, paddingTop: start,
      gridTemplateColumns: column ? `${column}px 1fr` : "1fr", fontSize: em,
    }}>
      <h2 style={{ fontSize: heading, top: start }}>{DETAILS_SECTION_HEADINGS.education}</h2>
      <div className={styles.degrees} style={{ paddingTop: inset, gap: rowGap }}>
        {education.links.map((publication, index) => {
          const next = education.links[index + 1];
          const end = next ? next.heading.y - rowGap : education.height;
          return (
            <article key={publication.href} aria-label={publication.thesis?.degree}>
              <Degree publication={publication} metrics={metrics} end={end} />
              {publication.thesis?.id === "master" && <Appendix metrics={metrics} visible={after} />}
            </article>
          );
        })}
      </div>
    </main>
  );
}

export function EducationPreview() {
  const surface = useRef<HTMLDivElement>(null);
  const ready = useFontsReady();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [after, setAfter] = useState(true);

  useEffect(() => {
    if (!ready) return;
    const measure = () => {
      if (surface.current) setMetrics(educationMetrics(surface.current));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [ready]);

  return (
    <div ref={surface} className={styles.preview} data-compact={metrics?.compact || undefined}>
      {metrics && (
        <>
          <Masthead metrics={metrics} />
          <Education metrics={metrics} after={after} />
          <aside className={styles.compare} aria-label="Compare Education layouts" style={{ marginLeft: metrics.edge }}>
            <button type="button" aria-pressed={!after} onClick={() => setAfter(false)}>Before</button>
            <button type="button" aria-pressed={after} onClick={() => setAfter(true)}>After</button>
          </aside>
        </>
      )}
    </div>
  );
}
