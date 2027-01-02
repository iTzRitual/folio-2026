"use client";

import { useId, useRef, type CSSProperties } from "react";
import { CONFIG } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { POWER } from "@/config/studyPower";
import { SIGNATURE } from "@/config/studySignature";
import { SPACE } from "@/config/studySpace";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { heroContent } from "@/data/content";
import type { OpeningProps } from "../Entrance";
import { smooth, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { TravellingCounter, type DrawCounter } from "./TravellingCounter";
import { advanceSplit, approachName, field, first, last, meterPose, opening, plateTransform, powerPose, printWord, scanPosition, settledName, spacePose } from "./motion";
import css from "./Power.module.css";

const { em, ink, travel } = SIGNATURE;
const drive = {
  "--power-on": `${CONFIG.monitor.POWER_ON_SECONDS}s`,
  "--plate": field.width,
  "--span": POWER.span,
} as CSSProperties;
const initial = scanPosition(0);
const shift = (percent: number) => `translateY(${percent}%)`;

export function PowerSpace(props: OpeningProps) {
  return <Power {...props} space />;
}

export default function Power({ space, ...props }: OpeningProps & { space?: boolean }) {
  const device = useFolioStudy()?.device;
  const target = useRef<ReturnType<typeof settledName>>(undefined);
  const scene = props.destination === "scene";
  const backdrop = scene ? POWER.destination.scene : props.destination ? POWER.destination.paper : space ? SPACE.signal.paper : travel.paper;
  const inkRange = scene ? POWER.destination.clear : props.destination ? POWER.destination.ink : travel.ink;
  const meterStyle = {
    top: `${OFFSET.footer * 100}%`,
    letterSpacing: `${CONFIG.professionLabel.LETTER_SPACING}em`,
  };
  const meter = useRef<HTMLDivElement>(null);
  const drawCounter = useRef<DrawCounter>(null);
  const digits = useRef<HTMLSpanElement>(null);
  const readout = useRef({ layout: null as SignatureLayout | null, percent: 0, reveal: 0 });
  const name = useId();
  const lines = useId();
  const source = `#${name}`;
  const pattern = `url(#${lines})`;
  const paper = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const plate = useRef<SVGGElement>(null);
  const raster = useRef<HTMLDivElement>(null);
  const given = useRef<SVGTextElement>(null);
  const family = useRef<SVGTextElement>(null);
  const gate = useRef<HTMLDivElement>(null);
  const signal = useRef<HTMLDivElement>(null);
  const trace = useRef<SVGSVGElement>(null);
  const previous = useRef({ layout: null as SignatureLayout | null, edge: initial, reveal: 0, elapsed: 0, split: 0 });

  useOpeningFrame(props, travel.end, ({ layout, elapsed, loading, reveal }) => {
    drawCounter.current?.(layout, loading, reveal);
    const dial = meter.current;
    if (dial && loading > 0) {
      const last = readout.current;
      const percent = Math.floor(loading * 100);
      if (last.percent !== percent) {
        digits.current!.textContent = String(percent);
        last.percent = percent;
      }
      if (layout !== last.layout || reveal !== last.reveal) {
        const pose = meterPose(layout, reveal);
        if (layout !== last.layout) {
          dial.style.right = `${pose.right}px`;
          dial.style.fontSize = `${pose.size}px`;
          last.layout = layout;
        }
        dial.style.transform = `translateY(-50%) scale(${pose.scale})`;
        dial.style.setProperty("--roll", String(pose.roll));
        dial.style.setProperty("--spread", String(pose.spread));
        dial.style.opacity = String(pose.opacity);
        dial.hidden = !pose.opacity;
        last.reveal = reveal;
      }
    }

    const prev = previous.current;
    const edge = scanPosition(loading, reveal);
    if (reveal <= POWER.sweep[1] && Math.abs(prev.edge - edge) >= .01) {
      gate.current!.style.transform = shift(edge);
      const offset = shift(-edge);
      signal.current!.style.transform = offset;
      trace.current!.style.transform = offset;
      prev.edge = edge;
    }

    const split = advanceSplit(prev.split, loading, elapsed - prev.elapsed);
    prev.elapsed = elapsed;
    if (!reveal && !split) return;
    if (prev.layout !== layout) plate.current!.setAttribute("transform", plateTransform(layout));
    else if (prev.reveal === reveal && prev.split === split) return;

    let frame;
    if (props.destination) {
      if (!target.current || prev.layout !== layout) target.current = scene ? undefined : settledName();
      frame = approachName(spacePose(layout, 0, split, device), target.current, reveal);
      if (scene) surface.current!.style.transform = "scaleY(" + (1 - smooth(reveal, ...POWER.destination.collapse)) + ")";
    } else frame = space ? spacePose(layout, reveal, split, device) : powerPose(layout, reveal, split);
    given.current!.setAttribute("transform", printWord(frame.first));
    family.current!.setAttribute("transform", printWord(frame.last));
    prev.layout = layout;
    prev.split = split;
    if (prev.reveal === reveal) return;

    if (prev.reveal < POWER.sweep[1]) {
      if (reveal >= POWER.sweep[1]) raster.current!.hidden = true;
      else raster.current!.style.opacity = String(1 - smooth(reveal, ...POWER.sweep));
    }
    if (prev.reveal < backdrop[1] && reveal >= backdrop[1]) screen.current!.dataset.locked = "";
    surface.current!.style.opacity = String(1 - smooth(reveal, ...inkRange));
    paper.current!.style.opacity = String(1 - smooth(reveal, ...backdrop));
    prev.reveal = reveal;
  });

  return (
    <div className={css.sheet} style={drive}>
      <div className={css.paper} ref={paper} />
      <div className={css.screen} ref={screen}>
        <svg ref={surface} className={css.type} viewBox={`0 0 ${POWER.artboard.join(" ")}`}>
          <g id={name} ref={plate} fontSize={em} strokeWidth={ink} letterSpacing={OFFSET.tracking * em}>
            <text ref={given} transform={printWord(opening.first)}>{first}</text>
            <text ref={family} transform={printWord(opening.last)}>{last}</text>
          </g>
        </svg>
        <div className={css.field} ref={raster} style={{ aspectRatio: field.aspectRatio }}>
          <div className={css.gate} ref={gate} style={{ transform: shift(initial) }}>
            <div className={css.signal} ref={signal} style={{ transform: shift(-initial) }}>
              <div className={css.sync}>
                <svg className={css.warm} viewBox={field.view}><use href={source} /></svg>
                <svg className={css.cool} viewBox={field.view}><use href={source} /></svg>
                <svg className={css.video} viewBox={field.view}>
                  <defs>
                    <pattern id={lines} width={em} height={field.pitch} patternUnits="userSpaceOnUse">
                      <rect width={em} height={field.pitch} stroke="none" />
                      <rect width={em} height={field.pitch * POWER.line.height} stroke="none" fill="var(--bg)" opacity={POWER.line.opacity} />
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
      {props.counter === "travel" && <TravellingCounter ref={drawCounter} />}
      {props.counter === "fixed" && (
        <div ref={meter} hidden className={css.meter} style={meterStyle}>
          <div className={css.readout}>
            <span className={css.track}>
              <span className={css.hint}>{heroContent.scrollHint}</span>
              <span className={css.percent}><span ref={digits}>0</span>%</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
