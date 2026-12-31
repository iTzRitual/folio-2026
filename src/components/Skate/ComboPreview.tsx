import type { CSSProperties } from "react";
import { FLIPS } from "@/config/skateTricks";
import { describeSteps, previewRoute, type Combo } from "@/lib/skate/guide";
import { flickKeys } from "@/lib/skate/keyboard";
import { traceScale } from "./StrokeReplay";
import styles from "./guide.module.css";

export type Selection = { combo: Combo; nose: boolean; take: number };

function Stroke({ combo, nose, pad }: Omit<Selection, "take"> & { pad: boolean }) {
  const { points, duration } = previewRoute(combo, pad, nose);
  const { x, y, scale } = traceScale(points, pad);
  const path = points.map((p, i) => (i ? "L" : "M") + ((p.x - x) * scale).toFixed(2) + " " + ((p.y - y) * scale).toFixed(2)).join("");
  const end = points[points.length - 1], from = points[points.length - 2];
  const angle = Math.atan2(end.y - from.y, end.x - from.x) * 180 / Math.PI;
  return <svg viewBox="-56 -56 112 112" width="112" height="112" fill="none" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" className={styles.replay} style={{ "--duration": duration + "s" } as CSSProperties}>
    <circle r="52" stroke="currentColor" opacity=".22" strokeWidth="1.5" />
    {Array.from({ length: 8 }, (_, i) =>
      <path key={i} d={i % 2 ? "M0 47V49" : "M0 44V49"} stroke="currentColor" opacity=".52"
        strokeWidth="1.8" transform={`rotate(${i * 45})`} />)}
    <path d={path} stroke="currentColor" opacity=".3" strokeWidth="3" />
    <path d={path} pathLength="1" className={styles.trail} stroke="currentColor" strokeWidth="3" strokeDasharray="1 1" />
    <circle cx={-x * scale} cy={-y * scale} r="5" stroke="#090a0d" strokeWidth="2" fill="currentColor" />
    <path d="M-8 -7 0 0-8 7" stroke="currentColor" strokeWidth="3"
      transform={`translate(${(end.x - x) * scale} ${(end.y - y) * scale}) rotate(${angle})`} />
    <path d={path} pathLength="1" className={styles.playhead} stroke="#090a0d" strokeWidth="14" />
    <path d={path} pathLength="1" className={styles.playhead} stroke="currentColor" strokeWidth="10" />
  </svg>;
}

export function ComboPreview({ selection, pad, keyboard, replay }: { selection: Selection; pad: boolean; keyboard: boolean; replay: () => void }) {
  const { combo, nose, take } = selection;
  const [move, ...steps] = combo;
  const name = FLIPS[move].name;
  const hold = nose ? "I" : "K", taps = [...flickKeys(move)];
  const id = [move, nose, pad, take].join(":");
  return <div id="skate-combo-preview" className={styles.preview}>
    {keyboard ? <div key={id} className={styles.demo} aria-hidden="true">
      <kbd style={{ "--beats": taps.length + 1 } as CSSProperties}>{hold}</kbd>
      <div>{taps.map((key, index) => <kbd key={index} style={{ "--beat": index + 1 } as CSSProperties}>{key}</kbd>)}</div>
    </div> : <Stroke key={id} combo={combo} nose={nose} pad={pad} />}
    <div aria-live="polite" aria-atomic="true">
      <span>{nose ? "Nose" : "Tail"} · {keyboard ? "Keyboard" : pad ? "Right stick" : "One stroke"}</span>
      <h3>{name}</h3>
      <p>{keyboard ? `Hold ${hold}, tap ${taps.join(" then ")}, then release ${hold}.` : describeSteps(["load", ...steps], nose)}</p>
    </div>
    <button type="button" className={styles.repeat} onClick={replay} aria-label={"Replay " + name} title={keyboard ? "Replay keys" : "Replay stroke"}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.1 7" />
      </svg>
    </button>
  </div>;
}
