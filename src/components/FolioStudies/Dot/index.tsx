"use client";

import { useRef, type CSSProperties } from "react";
import { DOT } from "@/config/studyDot";
import { GLYPH_EM, outlines, positions } from "@/config/studyLetterforms";
import { SIGNATURE } from "@/config/studySignature";
import { heroContent } from "@/data/content";
import type { OpeningProps } from "../Entrance";
import { smooth, typeset, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { dotPose } from "./motion";
import css from "./Dot.module.css";

const [first, last] = heroContent.title.split(" ");
const board = typeset(2, 1);
const narrow = typeset(board.height, board.height);
const width = `min(calc(100vw - ${100 * (1 - narrow.width / narrow.height)}vh), ${100 * board.width / board.height}vh)`;
const opening = dotPose(board, 0, 0, 0);
const view = (size: number) => `0 0 ${size} ${size}`;

export default function Dot(props: OpeningProps) {
  const paper = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const given = useRef<SVGGElement>(null);
  const family = useRef<SVGGElement>(null);
  const point = useRef<SVGPathElement>(null);
  const previous = useRef<{ layout?: SignatureLayout; reveal?: number }>({});

  useOpeningFrame(props, DOT.end, ({ layout, loading, elapsed, reveal }) => {
    const svg = surface.current!;
    const changed = previous.current.layout !== layout;
    if (changed) {
      svg.setAttribute("viewBox", view(layout.width));
      svg.style.width = `${layout.width}px`;
      svg.style.top = `${layout.first.y}px`;
      previous.current.layout = layout;
    }
    if (!changed && reveal > 0 && previous.current.reveal === reveal) return;
    const pose = dotPose(layout, loading, elapsed, reveal);
    const row = family.current!;
    if (changed || previous.current.reveal !== reveal) {
      given.current!.setAttribute("transform", pose.first);
      row.setAttribute("transform", pose.last);
      pose.letters.forEach((transform, index) => row.children[index].setAttribute("transform", transform));
      svg.style.opacity = String(1 - smooth(reveal, ...DOT.ink));
      paper.current!.style.opacity = String(1 - smooth(reveal, ...DOT.paper));
      previous.current.reveal = reveal;
    } else if (!reveal) {
      row.children[0].setAttribute("transform", pose.letters[0]);
    }
    point.current!.setAttribute("transform", pose.point);
    point.current!.style.setProperty("--dot-accent", `${100 * (1 - smooth(reveal, ...DOT.accent))}%`);
  });

  function letter(char: string, row: number, index: number) {
    const distance = row ? index / (last.length - 1) : 1 - index / (first.length - 1);
    const transform = row ? opening.letters[index] : `translate(${positions[0][index]} 0)`;
    return (
      <g key={index} transform={transform}>
        <path
          d={outlines[char]}
          className={row && !index ? undefined : css.letter}
          style={{ animationDelay: `${DOT.waveMs * distance ** 2}ms` }}
        />
      </g>
    );
  }

  return (
    <div className={css.sheet}>
      <div className={css.paper} ref={paper} />
      <svg
        ref={surface}
        className={css.type}
        style={{
          width, top: `${100 * board.first.y / board.height}%`,
          "--duration": `${DOT.unfoldMs}ms`,
          "--fold": DOT.fold,
        } as CSSProperties}
        viewBox={view(board.width)}
        strokeWidth={SIGNATURE.ink * GLYPH_EM / SIGNATURE.em}
      >
        <g ref={given} transform={opening.first}>
          {Array.from(first, (char, i) => letter(char, 0, i))}
        </g>
        <g transform={opening.last} ref={family}>
          {Array.from(last, (char, i) => letter(char, 1, i))}
          <path ref={point} transform={opening.point} d={outlines.point} className={css.point} />
        </g>
      </svg>
    </div>
  );
}
