"use client";

import { Fragment, useLayoutEffect, useRef } from "react";
import { projectCaptions, projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { GalleryFilm } from "./GalleryFilm";
import type { DirectionProps } from "./types";
import styles from "./Cases.module.css";

const count = projectsData.length;
const radians = Math.PI / 180;

function smooth(t: number) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

function Arrow() {
    return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M2 14 14 2M3 2h11v11" />
        </svg>
    );
}

export default function Cases({ width, height, index, select, onFrame, reduced }: DirectionProps) {
    const stage = useRef<HTMLElement>(null);
    const h = Math.min(height * 0.75, width * 0.275);
    const w = h * 1.6;
    const depth = h * 0.116;
    const activeWidth = w + h * 0.08;
    const gutter = h * 0.045;
    const pitch = (width - 2 * gutter - activeWidth) / (count - 1);
    const item = projectsData[index];

    useLayoutEffect(() => {
        const root = stage.current;
        if (!root || !h) return;
        const cases = Array.from(root.querySelectorAll<HTMLAnchorElement>("[data-gallery-project]"), link => ({
            link,
            box: link.querySelector<HTMLElement>(`.${styles.box}`)!,
            glint: link.querySelector<HTMLElement>(`.${styles.glint}`)!,
            shade: link.querySelector<HTMLElement>(`.${styles.shade}`)!,
        }));
        const lens = h * 5;
        const current = root.querySelector<HTMLElement>(`.${styles.current}`)!;
        const captions = root.querySelectorAll<HTMLElement>(`.${styles.caption}`);
        let previous = -1;
        let labelTime = 0;
        let origin = 0;
        let previousEnter = 0;
        return onFrame(frame => {
            const focus = reduced ? frame.index : frame.focus;
            const enter = reduced ? 1 : frame.enter;
            const exit = reduced ? 0 : smooth(frame.exit);
            const px = reduced ? 0 : frame.pointerX;
            const py = reduced ? 0 : frame.pointerY;
            const drift = reduced ? 0 : Math.sin(frame.time * 0.85);
            const spread = (1 - (1 - smooth(enter / 0.86)) ** 2) * (1 - exit);
            root.style.opacity = String(smooth(enter / 0.15) * (1 - exit));
            if (!previousEnter || enter < previousEnter) origin = frame.index;
            previousEnter = enter;
            if (previous !== frame.index) {
                previous = frame.index;
                labelTime = 0;
            }
            labelTime += frame.delta;
            const reveal = reduced ? 1 : smooth(Math.min(labelTime / 0.22, (enter - 0.22) / 0.44));
            current.style.transform = `translateY(${(1 - reveal) * 55}%)`;
            current.style.opacity = String(reveal);
            captions.forEach(label => { label.style.opacity = String(reveal); });
            let x = gutter;

            cases.forEach(({ link, box, glint, shade }, i) => {
                const offset = i - focus;
                const distance = Math.abs(offset);
                const side = offset < 0 ? -1 : 1;
                const pull = smooth(1 - distance);
                const slot = pitch + (activeWidth - pitch) * pull;
                const delay = 0.045 * (count - 1 - Math.abs(i - origin));
                const turn = smooth((enter - delay) / 0.78) * (1 - exit);
                const fan = 1 - pull;
                const restingScale = 1 - fan * (0.214 + 0.022 * distance);
                const scale = restingScale - 0.46 * fan * pull - (1 - turn) * 0.27;
                const angle = Math.acos(Math.min(0.9, pitch / (w * restingScale))) / radians;
                const yaw = -side * angle * fan + (5 + px * 6 + drift * 1.4) * pull + px * fan * 1.6;
                const startYaw = i <= origin ? 81 : -81;
                const ry = startYaw * (1 - turn) + yaw * turn;
                const rx = -13 * (1 - turn) - 2.5 - py * (2 + 3 * pull);
                const rz = side * (1.7 + distance * 1.2) * fan + pull * (px * 1.1 - 0.85) - 9 * (1 - turn);
                const a = Math.abs(ry) * radians;
                const edge = (w * Math.cos(a) + depth * Math.sin(a)) / 2;
                const edgeZ = (w * Math.sin(a) - depth * Math.cos(a)) / 2;
                const inset = edge * scale / (1 - edgeZ * scale / lens) - slot * 0.422;
                const center = x + slot / 2;
                const stack = width / 2 + offset * h * 0.105;
                const dx = (stack - center) * (1 - spread) - side * inset * fan ** 2 * spread;
                const dy = h * (0.32 * (1 - spread) - 0.08 * Math.sin(Math.PI * turn) + fan * 0.035);
                const z = lens * (1 - 1 / scale);

                const left = i === 0 ? 0 : Math.round(x);
                const right = i === count - 1 ? width : Math.round(x + slot);
                link.style.width = `${right - left}px`;
                link.style.transform = `translateX(${left}px)`;
                box.style.left = `${center - left}px`;
                link.style.zIndex = String(Math.round(1000 - distance * 100));
                box.style.transform = `translate3d(${dx}px,${dy}px,0) perspective(${lens}px) translateZ(${z}px) rotateZ(${rz}deg) rotateX(${rx}deg) rotateY(${ry}deg)`;
                shade.style.opacity = String(fan);
                shade.style.transform = `scaleX(${side})`;
                glint.style.transform = `translateX(${-105 + 138 * turn + 28 * px + 6 * drift + ry * 0.64}%)`;
                glint.style.opacity = String(0.3 + 0.42 * fan + 0.58 * (1 - turn));
                x += slot;
            });
        });
    }, [activeWidth, depth, gutter, h, onFrame, pitch, reduced, w, width]);

    return (
        <section
            ref={stage}
            className={styles.stage}
            aria-label={DETAILS_SECTION_HEADINGS.projects}
            style={{ fontSize: h }}
            onPointerLeave={() => select(null)}
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) select(null);
            }}
        >
            <div className={styles.header}>
                <h2>{DETAILS_SECTION_HEADINGS.projects}</h2>
                <div className={styles.label}>
                    <div className={styles.current}>
                        <a className={`scene-focus ${styles.title}`} href={item.link} target="_blank" rel="noopener noreferrer">
                            {item.title} <Arrow />
                        </a>
                    </div>
                </div>
            </div>
            {projectsData.map((project, i) => (
                <Fragment key={project.slug}>
                    <a
                        data-gallery-project={project.slug}
                        className={`scene-focus ${styles.slot}`}
                        aria-label={project.title}
                        aria-current={index === i ? "true" : undefined}
                        href={project.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onFocus={() => select(i)}
                        onPointerMove={() => select(i)}
                    >
                        <div className={styles.box} aria-hidden="true" style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2 }}>
                            <div className={styles.face} style={{ transform: `translateZ(${depth / 2}px)` }}>
                                <div className={styles.film}><GalleryFilm index={i} /></div>
                                <div className={styles.shade} />
                                <div className={styles.glint} />
                            </div>
                            {[-1, 1].map(side => (
                                <div key={side} className={styles.spine} style={{
                                    width: depth,
                                    marginLeft: -depth / 2,
                                    transform: `rotateY(${side * 90}deg) translateZ(${w / 2}px)`,
                                }}>
                                    <span>0{i + 1}</span>
                                    {project.title}
                                </div>
                            ))}
                            {[-1, 1].map(side => (
                                <div key={side} className={styles.edge} style={{
                                    height: depth,
                                    marginTop: -depth / 2,
                                    transform: `rotateX(${side * 90}deg) translateZ(${h / 2}px)`,
                                }} />
                            ))}
                        </div>
                    </a>
                    {"litepaper" in project ? (
                        <a
                            className={`scene-focus ${styles.caption}`}
                            hidden={index !== i}
                            href={project.litepaper}
                            target="_blank"
                            rel="noopener noreferrer"
                            onFocus={() => select(i)}
                        >
                            {projectCaptions[project.slug]} <Arrow />
                        </a>
                    ) : projectCaptions[project.slug] && (
                        <span className={styles.caption} hidden={index !== i}>
                            {projectCaptions[project.slug]}
                        </span>
                    )}
                </Fragment>
            ))}
        </section>
    );
}
