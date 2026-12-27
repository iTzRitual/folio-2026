"use client";

import { useEffect, useRef } from "react";
import { preload } from "react-dom";
import { CONFIG } from "@/config/constants";
import { FOIL } from "@/config/studyFoil";
import { OFFSET } from "@/config/studyOffset";
import { SIGNATURE } from "@/config/studySignature";
import { heroContent } from "@/data/content";
import { mobileComposition } from "@/lib/mobileComposition";
import type { OpeningProps } from "../Entrance";
import { smooth, typeset, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { foilPose, printWord } from "./motion";
import { reflection } from "./reflection";
import css from "./Foil.module.css";

const [first, last] = heroContent.title.split(" ");
const { em, ink, travel } = SIGNATURE;
const media = `(prefers-reduced-motion: no-preference) and (min-width: ${CONFIG.mobile.MAX_WIDTH + 1}px)`;
const board = typeset(FOIL.span[1] * em, FOIL.span[0] * em);
const opening = foilPose(board, 0);
const view = ({ cx, height }: SignatureLayout) => `0 0 ${cx * 2} ${height}`;

export default function Foil(props: OpeningProps) {
  preload(FOIL.source, { as: "image", fetchPriority: "high", media });
  const { ready, progress } = props;
  const given = useRef<SVGTextElement>(null);
  const family = useRef<SVGTextElement>(null);
  const silver = useRef<SVGUseElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const effect = useRef<ReturnType<typeof reflection>>(null);
  const previous = useRef<SignatureLayout | null>(null);

  useEffect(() => {
    if (ready || !matchMedia(media).matches || mobileComposition(innerWidth, innerHeight).compact) return;
    const plate = new Image();
    plate.onload = () => {
      if (light.current && progress.current < FOIL.startBefore) effect.current = reflection(light.current, plate);
    };
    plate.decoding = "async";
    plate.src = FOIL.source;
    return () => {
      plate.onload = null;
      effect.current?.dispose();
      effect.current = null;
    };
  }, [ready, progress]);

  useOpeningFrame(props, travel.end, ({ layout, loading, elapsed, reveal }) => {
    const svg = surface.current!;
    if (previous.current !== layout || reveal > 0) {
      if (previous.current !== layout) svg.setAttribute("viewBox", view(layout));
      const pose = foilPose(layout, reveal);
      given.current!.setAttribute("transform", printWord(pose.first));
      family.current!.setAttribute("transform", printWord(pose.last));
      previous.current = layout;
    }
    silver.current!.style.opacity = String(1 - smooth(loading, ...FOIL.silver));
    if (loading < 1) {
      effect.current?.draw(layout, loading, elapsed);
    } else {
      light.current!.style.opacity = "0";
      svg.style.opacity = String(1 - smooth(reveal, ...travel.ink));
      paper.current!.style.opacity = String(1 - smooth(reveal, ...travel.paper));
    }
  });

  return (
    <div className={css.sheet} data-entry-foil="">
      <div className={css.paper} ref={paper} />
      <svg ref={surface} className={css.type} fontSize={em} viewBox={view(board)}>
        <defs>
          <linearGradient id="foil-silver" x1="0" x2=".21" y1="0" y2="1">
            <stop stopColor="#526074" />
            <stop offset=".23" stopColor="#e9f4ff" />
            <stop offset=".43" stopColor="#8599b9" />
            <stop offset=".5" stopColor="#ffffff" />
            <stop offset=".535" stopColor="#323843" />
            <stop offset=".78" stopColor="#9ba4b1" />
            <stop offset=".88" stopColor="#eff3ff" />
            <stop offset="1" stopColor="#728094" />
          </linearGradient>
          <g id="foil-letters" strokeWidth={ink} letterSpacing={OFFSET.tracking * em}>
            <text ref={given} transform={printWord(opening.first)}>{first}</text>
            <text ref={family} transform={printWord(opening.last)}>{last}</text>
          </g>
        </defs>
        <use href="#foil-letters" fill="currentColor" stroke="currentColor" />
        <use ref={silver} href="#foil-letters" fill="url(#foil-silver)" stroke="url(#foil-silver)" />
      </svg>
      <div className={css.light} ref={light} />
    </div>
  );
}
