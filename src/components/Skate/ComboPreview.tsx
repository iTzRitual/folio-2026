import type { CSSProperties } from "react";
import { FLIPS } from "@/config/skateTricks";
import { describeSteps, previewRoute, type Combo } from "@/lib/skate/guide";
import { flickKeys } from "@/lib/skate/keyboard";
import { traceScale } from "./StrokeReplay";
import styles from "./skate.module.css";

export type Selection = { combo: Combo; nose: boolean; take: number };

export function ComboPreview({ selection, pad, keyboard, replay }: { selection: Selection; pad: boolean; keyboard: boolean; replay: () => void }) {
  const { combo, nose, take } = selection;
  const { points, directions, duration } = previewRoute(combo, pad, nose);
  const { x, y, scale } = traceScale(points, pad);
  const path = points.map((p, i) => (i ? "L" : "M") + ((p.x - x) * scale).toFixed(2) + " " + ((p.y - y) * scale).toFixed(2)).join("");
  const end = points[points.length - 1], from = points[points.length - 2];
  const angle = Math.atan2(end.y - from.y, end.x - from.x) * 180 / Math.PI;
  const name = FLIPS[combo[0]].name;
  return <div id="skate-combo-preview" className={styles.preview}>
    <svg viewBox="-56 -56 112 112" width="112" height="112" fill="none" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className={styles.replay} style={{ "--duration": duration + "s" } as CSSProperties}>
      <circle r="52" stroke="#828693" strokeWidth="1.8" fill="#0e101b" />
      {Array.from({ length: 8 }, (_, i) =>
        <path key={i} d={i % 2 ? "M0 47V49" : "M0 44V49"} stroke="#a9afbc" strokeWidth="2" transform={`rotate(${i * 45})`} />)}
      <path d={path} stroke="#454b5c" strokeWidth="3.7" />
      <g key={combo[0] + ":" + nose + ":" + pad + ":" + take}>
        <path d={path} pathLength="1" className={styles.trail} stroke="#ffda50" strokeWidth="3.7" strokeDasharray="1 1" />
        <circle cx={-x * scale} cy={-y * scale} r="4.3" stroke="#fffdf1" strokeWidth="2.6" fill="#100e14" />
        <path d="M5 0-7 -6-5 0-7 6Z" fill="#fffdf1" stroke="#100e14" strokeWidth="1.5"
          transform={`translate(${(end.x - x) * scale} ${(end.y - y) * scale}) rotate(${angle})`} />
        <path d={path} pathLength="1" className={styles.playhead} stroke="#100e14" strokeWidth="12" />
        <path d={path} pathLength="1" className={styles.playhead} stroke="#fffdf1" strokeWidth="8" />
      </g>
    </svg>
    <div aria-live="polite" aria-atomic="true">
      <span>{nose ? "Nose" : "Tail"} · {keyboard ? "Keyboard" : pad ? "Right stick" : "One stroke"}</span>
      <h3>{name}</h3>
      <p>{keyboard ? `Hold ${nose ? "I" : "K"}, tap ${[...flickKeys(combo[0])].join(" then ")}, then release ${nose ? "I" : "K"}.` : describeSteps(directions, nose)}</p>
    </div>
    <button className={styles.repeat} onClick={replay} aria-label={"Replay " + name} title="Replay stroke">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.1 7" />
      </svg>
    </button>
  </div>;
}
