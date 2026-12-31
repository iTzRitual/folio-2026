import type { CSSProperties } from "react";
import { moveLabel } from "@/lib/skate/gesture";
import { describeGesture, moveOf, previewRoute, strokeBeats, type Device, type Gesture } from "@/lib/skate/guide";
import { flickKeys, type SkateFlick } from "@/lib/skate/keyboard";
import { MouseButton, RideKey } from "./RideKeys";
import { tracePath, traceTip } from "./StrokeReplay";
import styles from "./guide.module.css";

type Diagram = { gesture: Gesture; nose?: boolean; device: Device };

export function Stroke({ gesture, nose = false, device, replay = false }: Diagram & { replay?: boolean }) {
  const pad = device === "pad";
  const route = previewRoute(gesture, pad, nose);
  const { path, start, end, angle } = tracePath(route.points, pad);
  let timing: CSSProperties | undefined;
  if (replay) {
    const { load, flick } = strokeBeats(route);
    timing = { "--duration": route.duration + "s", "--load": load, "--flick": flick } as CSSProperties;
  }
  return <svg viewBox={replay ? "-56 -56 112 112" : "-48 -48 96 96"} width="40" height="40" fill="none"
    strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={describeGesture(gesture, pad, nose)}
    className={replay ? styles.replay : styles.flick} style={timing}>
    {(pad || replay) && <circle r={replay ? 52 : 45} stroke="currentColor" opacity=".32" strokeWidth={replay ? 1.5 : 2.5} />}
    {replay && Array.from({ length: 8 }, (_, i) =>
      <path key={i} d={i % 2 ? "M0 47V49" : "M0 44V49"} stroke="currentColor" opacity=".52"
        strokeWidth="1.8" transform={`rotate(${i * 45})`} />)}
    <path d={path} stroke="#48d6ff" strokeWidth={replay ? 8 : 10} opacity=".26" />
    <path d={path} pathLength="1" className={styles.trail} stroke="#d7fbff" strokeWidth={replay ? 3.5 : 5} />
    <circle cx={start.x} cy={start.y} r={replay ? 5 : 7} stroke="white" strokeWidth={replay ? 3.4 : 4.5} fill="#090a0d" />
    <path d={traceTip} fill="white" stroke="#090a0d" strokeWidth="2" paintOrder="stroke"
      transform={`translate(${end.x} ${end.y}) rotate(${angle}) scale(${replay ? 1 : 1.3})`} />
    {replay && <path d={path} pathLength="1" className={styles.playhead} stroke="white" strokeWidth="11" />}
  </svg>;
}

export function keyInstructions(move: SkateFlick, nose: boolean) {
  const hold = nose ? "I" : "K", taps = [...flickKeys(move)];
  return taps.length ? `Hold ${hold}, tap ${taps.join(" then ")}, then release ${hold}.` : "Tap " + hold + ".";
}

export function Keys({ move, nose, demo = false }: { move: SkateFlick; nose: boolean; demo?: boolean }) {
  const hold = nose ? "I" : "K", taps = [...flickKeys(move)];
  return <span className={demo ? styles.demo : styles.keySequence} role="img" aria-label={keyInstructions(move, nose)}>
    {demo && (taps.length ? "Hold" : "Tap")}
    <RideKey style={{ "--beats": taps.length + 1 } as CSSProperties}>{hold}</RideKey>
    {taps.length > 0 && <>
      {demo ? "Tap" : "+"}
      {taps.map((key, index) => <RideKey key={index} style={{ "--beat": index + 1 } as CSSProperties}>{key}</RideKey>)}
      {demo && <>Release <RideKey>{hold}</RideKey></>}
    </>}
  </span>;
}

export function TrickPreview({ gesture, nose = false, device, take, replay }: Diagram & { take: number; replay: () => void }) {
  const move = moveOf(gesture);
  const name = moveLabel(move, nose);
  const id = [move, nose, device, take].join(":");
  return <div id="skate-trick-preview" className={styles.preview}>
    <Stroke key={id} gesture={gesture} nose={nose} device={device} replay />
    <div aria-live="polite" aria-atomic="true">
      <h3>{name}</h3>
      <p className={styles.instruction}>
        {device === "keyboard" ? <MouseButton /> : device === "pad" ? <RideKey pad>RS</RideKey> : null}
        {describeGesture(gesture, device === "pad", nose)}
      </p>
      {device === "keyboard" && <Keys key={id} move={move} nose={nose} demo />}
    </div>
    <button type="button" className={styles.repeat} onClick={replay} aria-label={"Replay " + name} title="Replay trick">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.1 7" />
      </svg>
    </button>
  </div>;
}
