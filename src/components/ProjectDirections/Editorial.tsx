"use client";

import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { projectCaptions, projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { GalleryFilm } from "./GalleryFilm";
import type { DirectionProps } from "./types";
import styles from "./Editorial.module.css";

const cuts = {
    magscan: 3,
    "galactic-reborn": 8,
    "folio-2026": 5,
    "vinyl-collection": 6,
    fingerboard: 6,
    sparkball: 5,
    "controller-configurator": 10,
    "gears-of-war-edits": 12,
};

const number = (value: number) => String(value).padStart(2, "0");
const range = (t: number, start: number, end: number) => Math.min(1, Math.max(0, (t - start) / (end - start)));
const uncover = (t: number) => 1 - (1 - t) ** 4;
const smooth = (t: number) => t * t * (3 - 2 * t);

function Arrow() {
    return (
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
            <path d="M3 29 28 4M5 4h23v23" />
        </svg>
    );
}

function Title({ item }: { item: (typeof projectsData)[number] }) {
    const cut = cuts[item.slug];
    return [item.title.slice(0, cut), item.title.slice(cut)].map((part, i) => {
        const word = part.trim().toUpperCase();
        const width = Math.min(38, 21 + 3.5 * word.length);
        const inset = i || word.length > 6 ? 0 : -5;
        return (
            <div key={i} className={i ? styles.end : styles.start}
                style={{ "--word-width": width + "%", "--word-height": word.length > 8 ? "29%" : "36%" } as CSSProperties}>
                <svg viewBox="0 0 200 71" preserveAspectRatio="none">
                    <text x={inset} y="69" fontSize="100" textLength="198" lengthAdjust="spacingAndGlyphs"
                        vectorEffect="non-scaling-stroke">{word}</text>
                </svg>
            </div>
        );
    });
}

export default function Editorial({ width, height, index, reduced, select, onFrame }: DirectionProps) {
    const stage = useRef<HTMLDivElement>(null);
    const item = projectsData[index];
    const heading = DETAILS_SECTION_HEADINGS.projects;

    useLayoutEffect(() => {
        const root = stage.current!;
        const plates = Array.from(root.querySelectorAll<HTMLElement>(`.${styles.plate}`), (plate) => ({
            plate,
            shutter: plate.querySelector<HTMLElement>(`.${styles.shutter}`)!,
            film: plate.querySelector<HTMLElement>(`.${styles.film}`)!,
        }));
        const labels = root.querySelectorAll<HTMLElement>(`.${styles.entry}`);
        const meter = root.querySelector<HTMLElement>(`.${styles.meter}`)!;
        const furniture = root.querySelector<HTMLElement>(`.${styles.furniture}`)!;
        let current = -1;
        let previous = -1;
        let changed = 0;
        let lastReveal = -1;

        return onFrame((frame) => {
            const enter = reduced ? 1 : frame.enter;
            const exit = reduced ? 0 : smooth(frame.exit);
            if (frame.index !== current) {
                previous = reduced || !frame.visible || enter < 0.3 ? -1 : current;
                current = frame.index;
                changed = frame.time;
            }

            const turn = previous < 0 ? 1 : smooth(range(frame.time - changed, 0, 0.34));
            const direction = current > previous ? 1 : -1;
            const spread = uncover(range(enter, 0.08, 0.52));
            const open = smooth(range(enter, 0.28, 0.96)) * (1 - exit);
            const first = uncover(range(enter, 0.01, 0.58));
            const second = uncover(range(enter, 0.16, 0.76));
            const drift = reduced ? 0 : Math.max(-1, Math.min(1, frame.focus - current));

            plates.forEach(({ plate, shutter, film }, i) => {
                const active = i === current;
                if (!active && (i !== previous || turn === 1)) {
                    plate.style.visibility = "hidden";
                    return;
                }
                plate.style.visibility = "inherit";
                plate.style.zIndex = active ? "1" : "0";
                const offset = direction * (active ? 1 - turn : -turn);
                plate.style.setProperty("--first", `${(1 - first + offset - exit) * 102}%`);
                plate.style.setProperty("--second", `${(second - 1 - offset + exit) * 102}%`);
                plate.style.setProperty("--credit", `${(1 - second + offset + exit) * 102}%`);

                const inset = (1 - open) * 49.5;
                const edge = 50 - 27 * spread;
                const wipe = active ? (1 - turn) * 100 : 0;
                const top = Math.max(inset, direction > 0 ? wipe : 0);
                const bottom = Math.max(inset, direction < 0 ? wipe : 0);
                shutter.style.clipPath = `inset(${top}% ${edge}% ${bottom}% ${edge}%)`;
                const x = reduced ? 0 : frame.pointerX * 0.85;
                const y = reduced ? 0 : frame.pointerY * 1.2 + drift * 2;
                film.style.transform = `translate(${x}%, ${y}%) scale(${reduced ? 1 : 1.075 + (1 - open) * 0.17})`;
            });

            meter.style.transform = `scaleX(${(1 + (reduced ? current : frame.focus)) / plates.length})`;
            const reveal = Math.min(enter, 1 - exit);
            if (reveal === lastReveal) return;
            lastReveal = reveal;
            furniture.style.opacity = String(uncover(range(enter, 0, 0.42)) * (1 - exit));
            labels.forEach((label, i) => {
                const shown = uncover(range(reveal, 0.32 + i * 0.055, 0.78 + i * 0.055));
                label.style.clipPath = shown === 1 ? "none" : `inset(0 0 ${100 * (1 - shown)}% 0)`;
            });
        });
    }, [onFrame, reduced]);

    return (
        <div ref={stage} className={styles.stage} style={{ width, height }}>
            <div className={styles.poster}>
                <div className={styles.furniture}>
                    <h2>{heading}</h2>
                    <span className={styles.arrow}><Arrow /></span>
                    <div className={styles.counter} aria-hidden="true">
                        {number(index + 1)}
                        <span><span className={styles.meter} /></span>
                        {number(projectsData.length)}
                    </div>
                </div>
                <a className={`${styles.cover} scene-focus`} href={item.link}
                    target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.title}`}>
                    {projectsData.map((project, i) => (
                        <div className={styles.plate} data-slug={project.slug} key={project.slug} aria-hidden="true">
                            <Title item={project} />
                            <div className={styles.shutter}>
                                <div className={styles.film}><GalleryFilm index={i} /></div>
                                <Title item={project} />
                            </div>
                            <div className={styles.credit}>
                                <div>{project.role}<span>{project.year}</span></div>
                            </div>
                        </div>
                    ))}
                </a>
            </div>
            <nav className={styles.index} aria-label={heading}>
                {projectsData.map((project, i) => (
                    <div className={styles.entry} key={project.slug}
                        onPointerMove={(event) => {
                            if (event.movementX || event.movementY) select(i);
                        }}
                        onPointerLeave={(event) => {
                            if (!event.currentTarget.querySelector(":focus-visible")) select(null);
                        }}
                        onFocus={(event) => {
                            if (event.target.matches(":focus-visible")) select(i);
                        }}
                        onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) select(null);
                        }}>
                        <a className={`${styles.link} scene-focus`} href={project.link}
                            data-gallery-project={project.slug} aria-current={index === i ? "true" : undefined}
                            target="_blank" rel="noopener noreferrer">
                            <span>{project.title}<Arrow /></span>
                            {!("litepaper" in project) && projectCaptions[project.slug] && (
                                <small>{projectCaptions[project.slug]}</small>
                            )}
                        </a>
                        {"litepaper" in project && (
                            <a className={`${styles.paper} scene-focus`} href={project.litepaper}
                                target="_blank" rel="noopener noreferrer">
                                {projectCaptions[project.slug]}<Arrow />
                            </a>
                        )}
                    </div>
                ))}
            </nav>
        </div>
    );
}
