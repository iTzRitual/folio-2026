"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { DEFAULT_RECORD_FRAME, type RecordFrame } from "@/config/recordFrame";
import type { Journey } from "@/context/SceneJourneyContext";
import styles from "./cameraPanel.module.css";

type Control = [keyof RecordFrame, string, number, number, number, string];
const groups = {
  Camera: [
    ["xCm", "Position X", -50, 50, .5, "cm"],
    ["yCm", "Height Y", -25, 55, .5, "cm"],
    ["zCm", "Depth Z", -25, 60, .5, "cm"],
    ["fov", "Field of view", 35, 95, .5, "°"],
  ],
  Target: [
    ["targetXCm", "Target X", -45, 45, .5, "cm"],
    ["targetYCm", "Target Y", -40, 40, .5, "cm"],
    ["targetZCm", "Target Z", -50, 50, .5, "cm"],
    ["roll", "Camera roll", -25, 25, .5, "°"],
  ],
  Paper: [
    ["paperXPercent", "Horizontal", -40, 50, .5, "%"],
    ["paperYPercent", "Vertical", -45, 30, .5, "%"],
    ["paperScalePercent", "Size", 50, 140, 1, "%"],
    ["paperRoll", "Rotation", -25, 25, .5, "°"],
  ],
} satisfies Record<string, Control[]>;

type Group = keyof typeof groups;
const tabs = Object.keys(groups) as Group[];

function jump(to: "desk" | "turntable") {
  const section = document.querySelector<HTMLElement>("[data-record-distance]");
  if (!section) return;
  const start = section.offsetTop - innerHeight;
  window.scrollTo({ top: start + (to === "desk" ? 0 : section.offsetHeight), behavior: "instant" });
}

export default function CameraPanel({ contact }: { contact: NonNullable<Journey["contact"]> }) {
  const [open, setOpen] = useState(() => location.hash === "#turntable");
  const [atTop, setAtTop] = useState(false);
  const [tab, setTab] = useState<Group>("Camera");
  const [frame, setFrame] = useState(DEFAULT_RECORD_FRAME);
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");

  useLayoutEffect(() => contact.setFraming(frame), [contact, frame]);

  useEffect(() => {
    const followHash = () => {
      if (location.hash === "#turntable") {
        setOpen(true);
        jump("turntable");
      }
    };
    const id = requestAnimationFrame(followHash);
    window.addEventListener("hashchange", followHash);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("hashchange", followHash);
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  function update(next: RecordFrame) {
    setCopied(false);
    setFallback("");
    setFrame(next);
  }

  async function copy() {
    const value = JSON.stringify({ scene: "turntable", viewport: [innerWidth, innerHeight], ...frame });
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setFallback(value);
    }
  }

  return <aside className={styles.panel} data-top={atTop} aria-label="Turntable camera" data-lenis-prevent="">
    {!open ? <button className={styles.launch} onClick={() => { setOpen(true); jump("turntable"); }}>
      Turntable camera ↗
    </button> : <>
      <div className={styles.bar}>
        <strong>Turntable</strong>
        <button onClick={() => jump("desk")}>Desk</button>
        <button onClick={() => jump("turntable")}>End</button>
        <button aria-label={atTop ? "Move panel down" : "Move panel up"} onClick={() => setAtTop(!atTop)}>
          {atTop ? "↓" : "↑"}
        </button>
        <button aria-label="Hide camera controls" onClick={() => setOpen(false)}>−</button>
      </div>
      <div className={styles.tabs}>
        {tabs.map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
      </div>
      {groups[tab].map(([key, label, min, max, step, unit]) =>
        <label className={styles.slider} key={key}>
          <span>{label}</span>
          <input type="range" min={min} max={max} step={step} value={frame[key]} aria-label={label}
            onChange={event => update({ ...frame, [key]: event.currentTarget.valueAsNumber })} />
          <span>{frame[key]}{unit}</span>
        </label>
      )}
      <div className={styles.controls}>
        <button onClick={() => update(DEFAULT_RECORD_FRAME)}>Reset</button>
        <button onClick={copy} aria-live="polite">{copied ? "Copied ✓" : "Copy settings"}</button>
      </div>
      {fallback && <textarea readOnly aria-label="Camera settings" rows={4} autoFocus onFocus={e => e.currentTarget.select()} value={fallback}/>}
    </>}
  </aside>;
}
