"use client";

import { useRef } from "react";
import { OFFSET } from "@/config/studyOffset";
import { SIGNATURE } from "@/config/studySignature";
import { heroContent } from "@/data/content";
import type { OpeningProps } from "./index";
import { mix, smooth, typeset, type SignatureLayout } from "./signature";
import { useOpeningFrame } from "./useOpeningFrame";
import { numeral, wheelPose } from "./wheelPose";
import css from "./Signature.module.css";

const [first, last] = heroContent.title.split(" ");
const { wheel: spec, cap, em, ink, travel } = SIGNATURE;
const rows = Array.from({ length: spec.cells }, (_, i) => i - (spec.cells - 1) / 2);
const columns = [0, 1, 2];
const opening = wheelPose(typeset(...spec.artboard), 0, 0);

function digits(group: SVGGElement, value: number, height: number) {
  columns.forEach(i => {
    const column = group.children[i];
    rows.forEach((row, j) => {
      const slot = column.children[j];
      const glyph = numeral(value, height, i, row);
      slot.setAttribute("opacity", String(glyph?.opacity ?? 0));
      if (!glyph) return;
      if (slot.textContent !== glyph.char) slot.textContent = glyph.char;
      slot.setAttribute("transform", glyph.transform);
    });
  });
}

export default function Wheel(props: OpeningProps) {
  const given = useRef<SVGTextElement>(null);
  const family = useRef<SVGGElement>(null);
  const outgoing = useRef<SVGTextElement>(null);
  const incoming = useRef<SVGTextElement>(null);
  const loose = useRef<SVGTextElement>(null);
  const dial = useRef<SVGGElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const state = useRef({ value: 0, layout: null as SignatureLayout | null, time: 0, progress: -1, released: false });

  useOpeningFrame(props, travel.end, ({ layout, loading, elapsed, reveal }) => {
    const prev = state.current;
    const target = Math.floor(loading * 100);
    const next = mix(prev.value, target, -Math.expm1(-(elapsed - prev.time) / spec.settleMs));
    const value = target === 100 || target - next < .013 ? target : next;
    prev.time = elapsed;
    const resize = prev.layout !== layout;
    if (!resize && !reveal && prev.progress === loading && prev.value === value) return;

    const frame = wheelPose(layout, loading, reveal);
    const meter = dial.current!;
    const svg = surface.current!;
    if (resize) svg.setAttribute("viewBox", frame.view);
    given.current!.setAttribute("transform", frame.first);
    family.current!.setAttribute("transform", frame.last);
    if (reveal > 0) {
      if (!prev.released) {
        meter.children[2].children[(spec.cells - 1) / 2].setAttribute("visibility", "hidden");
        prev.released = true;
      }
      loose.current!.setAttribute("transform", frame.zero.transform);
      loose.current!.style.opacity = String(frame.zero.opacity);
      outgoing.current!.setAttribute("transform", frame.zero.transformO);
      outgoing.current!.style.opacity = String(frame.zero.opacityO);
      incoming.current!.style.opacity = String(frame.zero.ink);
    }
    if (frame.spread > 0) {
      if (prev.value !== value || resize) digits(meter, value, frame.height);
      meter.setAttribute("transform", frame.dial);
    }
    meter.style.opacity = String(frame.spread);
    svg.style.opacity = String(1 - smooth(reveal, ...travel.ink));
    paper.current!.style.opacity = String(1 - smooth(reveal, ...travel.paper));
    prev.value = value;
    prev.layout = layout;
    prev.progress = loading;
  });

  return (
    <div className={css.sheet}>
      <div className={css.paper} ref={paper} />
      <svg ref={surface} className={css.type} fontSize={em} viewBox={opening.view}>
        <g className={css.counter}>
          <g ref={dial} className={css.wheel} textAnchor="middle" transform={opening.dial}>
            {columns.map(i => (
              <g key={i}>
                {rows.map(offset => {
                  const glyph = numeral(0, opening.height, i, offset);
                  return (
                    <text key={offset} y={em * cap / 2} opacity={glyph?.opacity ?? 0} transform={glyph?.transform}>
                      {glyph?.char}
                    </text>
                  );
                })}
              </g>
            ))}
          </g>
        </g>
        <g className={css.names} strokeWidth={ink} letterSpacing={OFFSET.tracking * em}>
          <g><text ref={given} transform={opening.first}>{first}</text></g>
          <g>
            <g ref={family} data-surname={last} transform={opening.last}>
              <text>{last[0]}</text>
              <text ref={outgoing} x={0} transform={opening.zero.transformO}>{last[1]}</text>
              <text ref={incoming} x={spec.exchange.letterX} opacity="0">{last[1]}</text>
              <text x={spec.exchange.afterX}>{last.slice(2)}</text>
            </g>
          </g>
        </g>
        <text ref={loose} className={css.wheel} textAnchor="middle" opacity="0" y={em * cap / 2}>0</text>
      </svg>
    </div>
  );
}
