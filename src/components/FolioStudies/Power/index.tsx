"use client";

import { useId, useRef, type CSSProperties } from "react";
import { CONFIG } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { POWER } from "@/config/studyPower";
import { SIGNATURE } from "@/config/studySignature";
import type { OpeningProps } from "../Entrance";
import { smooth, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { field, first, last, opening, powerPose, printWord, scanPosition } from "./motion";
import css from "./Power.module.css";

const { em, ink, travel } = SIGNATURE;
const drive = {
  "--power-on": `${CONFIG.monitor.POWER_ON_SECONDS}s`,
  "--plate": field.width,
  "--span": POWER.span,
} as CSSProperties;
const initial = scanPosition(0);
const shift = (percent: number) => `translateY(${percent}%)`;

export default function Power(props: OpeningProps) {
  const name = useId();
  const lines = useId();
  const source = `#${name}`;
  const pattern = `url(#${lines})`;
  const paper = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const given = useRef<SVGTextElement>(null);
  const family = useRef<SVGTextElement>(null);
  const gate = useRef<HTMLDivElement>(null);
  const signal = useRef<HTMLDivElement>(null);
  const trace = useRef<SVGSVGElement>(null);
  const previous = useRef({ layout: null as SignatureLayout | null, edge: initial, reveal: 0 });

  useOpeningFrame(props, travel.end, ({ layout, loading, reveal }) => {
    const prev = previous.current;
    if (reveal === 0) {
      const edge = scanPosition(loading);
      if (Math.abs(prev.edge - edge) < .01) return;
      gate.current!.style.transform = shift(edge);
      const offset = shift(-edge);
      signal.current!.style.transform = offset;
      trace.current!.style.transform = offset;
      prev.edge = edge;
      return;
    }

    const svg = surface.current!;
    if (prev.layout !== layout) svg.setAttribute("viewBox", `0 0 ${layout.cx * 2} ${layout.height}`);
    else if (prev.reveal === reveal) return;

    const frame = powerPose(layout, reveal);
    given.current!.setAttribute("transform", printWord(frame.first));
    family.current!.setAttribute("transform", printWord(frame.last));
    if (prev.reveal < travel.paper[1] && reveal >= travel.paper[1]) screen.current!.dataset.locked = "";
    svg.style.opacity = String(1 - smooth(reveal, ...travel.ink));
    paper.current!.style.opacity = String(1 - smooth(reveal, ...travel.paper));
    prev.layout = layout;
    prev.reveal = reveal;
  });

  return (
    <div className={css.sheet} style={drive}>
      <div className={css.paper} ref={paper} />
      <div className={css.screen} ref={screen}>
        <svg ref={surface} className={css.type} viewBox={`0 0 ${POWER.artboard.join(" ")}`}>
          <g id={name} fontSize={em} strokeWidth={ink} letterSpacing={OFFSET.tracking * em}>
            <text ref={given} transform={printWord(opening.first)}>{first}</text>
            <text ref={family} transform={printWord(opening.last)}>{last}</text>
          </g>
        </svg>
        <div className={css.field} style={{ aspectRatio: field.aspectRatio }} hidden={props.ready}>
          <div className={css.gate} ref={gate} style={{ transform: shift(initial) }}>
            <div className={css.signal} ref={signal} style={{ transform: shift(-initial) }}>
              <div className={css.sync}>
                <svg className={css.warm} viewBox={field.view}><use href={source} /></svg>
                <svg className={css.cool} viewBox={field.view}><use href={source} /></svg>
                <svg className={css.video} viewBox={field.view}>
                  <defs>
                    <pattern id={lines} width={em} height={field.pitch} patternUnits="userSpaceOnUse">
                      <rect width={em} height={field.pitch} stroke="none" />
                      <rect width={em} height={field.pitch * .32} stroke="none" fill="var(--bg)" opacity=".34" />
                    </pattern>
                  </defs>
                  <use href={source} fill={pattern} stroke={pattern} />
                </svg>
              </div>
            </div>
            <div className={css.retrace}>
              <svg ref={trace} viewBox={field.view} style={{ transform: shift(-initial) }}>
                <use href={source} />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className={css.beam}>
        <div className={css.line} />
        <div className={css.spot} />
      </div>
    </div>
  );
}
