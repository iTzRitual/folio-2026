"use client";

import Image from "next/image";
import { useId, useLayoutEffect, useRef, type CSSProperties } from "react";
import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";
import { getProjectAudit, type AuditFrame } from "@/data/projectAudit";
import styles from "./workAudit.module.css";

type Project = (typeof projectsData)[number];

type WorkAuditProps = {
    project: Project;
    onClose: () => void;
    onNext: () => void;
};

function Arrow({ angle = 0 }: { angle?: number }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path transform={`rotate(${angle} 12 12)`} d="M2 12h19m-9-9 9 9-9 9" />
        </svg>
    );
}

function SourceLink({ href, children }: { href: string; children: string }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer">
            {children} <span className="sr-only">(opens in a new tab)</span>
            <Arrow angle={-45} />
        </a>
    );
}

function Frame({ frame }: { frame: AuditFrame }) {
    return (
        <div className={styles.mount}>
            <div className={styles.print}>
                <Image src={frame.still} alt={frame.alt} width={1280} height={800} unoptimized />
            </div>
        </div>
    );
}

function folioNumber(value: number) {
    return String(value).padStart(2, "0");
}

export default function WorkAudit({ project, onClose, onNext }: WorkAuditProps) {
    const page = useRef<HTMLElement>(null);
    const audit = useRef<HTMLElement>(null);
    const titleId = useId();
    const questionId = useId();
    const study = getProjectAudit(project);

    useLayoutEffect(() => {
        const root = page.current;
        if (!root) return;
        root.scrollTop = 0;
        root.focus({ preventScroll: true });
    }, [project.slug]);

    function readAudit() {
        if (!page.current || !audit.current) return;
        page.current.scrollTo({
            top: audit.current.offsetTop,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
        audit.current.focus({ preventScroll: true });
    }

    return (
        <article
            ref={page}
            tabIndex={0}
            aria-labelledby={titleId}
            data-lenis-prevent
            data-work-audit={project.slug}
            className={styles.page}
            style={{ "--accent": CONFIG.projectFlight.TINTS[project.slug] } as CSSProperties}
        >
            <nav className={styles.bar} aria-label="Project navigation">
                <button type="button" onClick={onClose} aria-label="Close and return to Featured Projects">
                    <Arrow angle={180} /> Projects
                </button>
                <span>
                    <span className={styles.series}>Case study </span>
                    {folioNumber(study.position)} / {folioNumber(projectsData.length)}
                </span>
                <button type="button" onClick={readAudit}>Read audit <Arrow angle={90} /></button>
            </nav>

            <header className={styles.cover}>
                <div className={styles.spread}>
                    <h1 id={titleId} aria-label={project.title}>
                        <span>{study.leftTitle}</span>
                        <span>{study.rightTitle}</span>
                    </h1>
                    <div className={styles.portrait}>
                        <Image src={study.cover} alt={study.coverAlt} width={1280} height={800} unoptimized loading="eager" />
                    </div>
                </div>
                <div className={styles.byline}>
                    <p className={styles.credit}>
                        <strong>{project.role}</strong>
                        <span>{study.year}</span>
                    </p>
                    <p className={styles.intro}>{study.intro}</p>
                </div>
            </header>

            <section key={project.slug} className={styles.sequence} aria-label={`Making ${project.title}`}>
                {study.frames.map((frame, position) => (
                    <figure key={frame.title}>
                        <Frame frame={frame} />
                        <figcaption>
                            <span className={styles.figure}>Fig. {folioNumber(position + 1)}</span>
                            <h2>{frame.title}</h2>
                            <p>{frame.caption}</p>
                        </figcaption>
                    </figure>
                ))}
            </section>

            <section ref={audit} tabIndex={-1} aria-labelledby={questionId} className={styles.audit}>
                <div>
                    <p className={styles.label}>Project audit</p>
                    <h2 id={questionId}>{study.question}</h2>
                </div>
                <div className={styles.notes}>
                    <dl>
                        <dt>The challenge</dt>
                        <dd>{study.challenge}</dd>
                        <dt>My approach</dt>
                        <dd>{study.decision}</dd>
                        <dt>What I’d test</dt>
                        <dd>{study.test}</dd>
                    </dl>
                    <div className={styles.links}>
                        <SourceLink href={project.link}>{study.linkLabel}</SourceLink>
                        {"litepaper" in project && (
                            <SourceLink href={project.litepaper}>Open the litepaper</SourceLink>
                        )}
                    </div>
                </div>
            </section>

            <footer className={styles.footer}>
                <button type="button" onClick={onNext} className={styles.next}>
                    <span className={styles.label}>Next project</span>
                    <span className={styles.nextTitle}>{study.next.title} <Arrow /></span>
                </button>
            </footer>
        </article>
    );
}
