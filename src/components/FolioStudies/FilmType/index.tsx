"use client";

import { preload } from "react-dom";
import { useId, useRef, type CSSProperties } from "react";
import { outlines, positions } from "@/config/studyLetterforms";
import { FILM_TYPE as spec } from "@/config/studyFilmType";
import { SIGNATURE } from "@/config/studySignature";
import { heroContent } from "@/data/content";
import type { OpeningProps } from "@/components/FolioStudies/Entrance";
import type { SignatureLayout } from "@/components/FolioStudies/Entrance/signature";
import { useOpeningFrame } from "@/components/FolioStudies/Entrance/useOpeningFrame";
import { composition, frameTime, initial } from "./motion";
import css from "./FilmType.module.css";

const words = heroContent.title.split(" ");
const unfold = {
  "--duration": `${spec.enterMs}ms`,
  "--delay": `${spec.delayMs}ms`,
  "--fold": 1 - spec.fold,
} as CSSProperties;

export default function FilmType(props: OpeningProps) {
  preload(spec.source, { as: "image", fetchPriority: "high" });
  const leader = useId();
  const name = useId();
  const gate = useId();
  const paper = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const type = useRef<SVGGElement>(null);
  const strip = useRef<SVGGElement>(null);
  const frame = useRef<SVGRectElement>(null);
  const previous = useRef<{ layout?: SignatureLayout; time?: number; reveal?: number }>({});

  useOpeningFrame(props, SIGNATURE.travel.end, ({ layout, elapsed, reveal }) => {
    const prev = previous.current;
    const time = frameTime(elapsed);
    const resized = prev.layout !== layout;
    if (!resized && prev.time === time && prev.reveal === reveal) return;
    const pose = composition(layout, time, reveal);
    const svg = surface.current!;
    if (resized) svg.setAttribute("viewBox", `0 0 ${layout.cx * 2} ${layout.height}`);
    if (resized || reveal) {
      const group = type.current!;
      group.children[0].setAttribute("transform", pose.first);
      group.children[1].setAttribute("transform", pose.last);
      group.setAttribute("stroke-width", String(pose.weight));
      frame.current!.setAttribute("transform", pose.gate);
      paper.current!.style.opacity = String(pose.paper);
      svg.style.opacity = String(pose.ink);
      strip.current!.style.opacity = String(pose.film);
    }
    if (pose.film) strip.current!.setAttribute("transform", pose.image);
    prev.layout = layout;
    prev.time = time;
    prev.reveal = reveal;
  });

  return (
    <div className={css.sheet} aria-hidden="true">
      <div className={css.paper} ref={paper} />
      <svg className={css.type} ref={surface} style={unfold} viewBox={`0 0 ${spec.artboard.join(" ")}`}>
        <defs>
          <linearGradient id={leader} x2=".28" y2=".17" spreadMethod="reflect">
            <stop stopColor="var(--text-primary)" />
            <stop offset=".62" stopColor="#ff3825" />
            <stop offset="1" stopColor="#900e1d" />
          </linearGradient>
          <mask id={name} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <g ref={type} fill="white" stroke="white" strokeLinejoin="round" strokeWidth={initial.weight}>
              {words.map((word, row) => (
                <g key={word} transform={row ? initial.last : initial.first}>
                  <g className={css.word}>
                    {Array.from(word, (letter, i) => (
                      <path key={i} transform={`translate(${positions[row][i]} 0)`} d={outlines[letter] + (letter === "i" ? outlines.point : "")} />
                    ))}
                  </g>
                </g>
              ))}
            </g>
          </mask>
          <clipPath id={gate}>
            <rect ref={frame} transform={initial.gate} x="-.5" width="2" height=".5" />
          </clipPath>
        </defs>
        <g mask={`url(#${name})`}>
          <rect width="100%" height="100%" fill="var(--text-primary)" />
          <g className={css.projection} clipPath={`url(#${gate})`}>
            <g ref={strip} transform={initial.image}>
              <rect width="1" height={spec.shots.length / 2} fill={`url(#${leader})`} />
              <image href={spec.source} width="1" height={spec.shots.length / 2} preserveAspectRatio="none" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
