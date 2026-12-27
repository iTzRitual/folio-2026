"use client";

import { useRef } from "react";
import type { OpeningProps } from "../Entrance";
import { smooth, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { exposure, masks, placement, sweep } from "./placement";
import styles from "./arrival.module.css";

export default function Arrival(props: OpeningProps) {
  const mark = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const state = useRef<{
    layout: SignatureLayout;
    paths: ReturnType<typeof placement>;
    fronts: NodeListOf<HTMLElement>;
    letters: NodeListOf<HTMLElement>;
    previous: number;
  } | null>(null);

  useOpeningFrame(props, sweep[1], ({ layout, loading, reveal }) => {
    const node = mark.current!;
    if (state.current?.layout !== layout) {
      state.current = {
        layout,
        paths: placement(node.getBoundingClientRect(), layout),
        fronts: node.querySelectorAll<HTMLElement>(`.${styles.front}`),
        letters: node.querySelectorAll<HTMLElement>(`.${styles.slot}`),
        previous: -1,
      };
    }
    const current = state.current;
    if (current.previous !== loading) {
      const x = exposure.startX - exposure.travelX * loading;
      const y = exposure.travelY * (1 - loading);
      const transform = `translate3d(${x}%, ${y}%, 0)`;
      current.fronts.forEach(front => { front.style.transform = transform; });
      current.previous = loading;
    }
    if (reveal === 0) return;
    current.letters.forEach((letter, index) => Object.assign(letter.style, current.paths[index](reveal)));
    paper.current!.style.transform = `translate3d(${100 * smooth(reveal, ...sweep)}%, 0, 0)`;
  });

  return (
    <div className={styles.screen} aria-hidden="true">
      <div className={styles.paper} ref={paper} />
      <div ref={mark} data-ready={props.ready} className={styles.mark}>
        {masks.map(maskImage => (
          <div className={styles.slot} key={maskImage}>
            <div className={styles.glyph} style={{ maskImage }}>
              <div className={styles.grain} />
              <div className={styles.front} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
