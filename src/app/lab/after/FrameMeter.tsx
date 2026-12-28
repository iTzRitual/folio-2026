"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE_SECONDS } from "@/config/studyMeter";
import { frameSample } from "./measure";
import styles from "./meter.module.css";

const scale = (value: number) => value.toLocaleString("pl-PL", { maximumFractionDigits: 2 });

export function FrameMeter() {
  const [visible, setVisible] = useState(true);
  const [remaining, setRemaining] = useState(0);
  const [summary, setSummary] = useState("");
  const frame = useRef(0);

  useEffect(() => {
    function interrupt() {
      if (!frame.current) return;
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      setRemaining(0);
      setSummary("Pomiar przerwany");
    }
    if (!visible) return;
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener("visibilitychange", interrupt, { signal });
    window.addEventListener("resize", interrupt, { signal });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame.current);
    };
  }, [visible]);

  function measure() {
    const canvas = document.querySelector<HTMLCanvasElement>(".js-only-app canvas");
    if (!canvas || frame.current || document.hidden) return;
    const width = canvas.clientWidth;
    if (!width) return;
    const sample = frameSample();
    let seconds = SAMPLE_SECONDS;
    setRemaining(seconds);
    setSummary("");
    function tick(time: number) {
      if (!canvas?.isConnected || !canvas.width) {
        frame.current = 0;
        setRemaining(0);
        setSummary("Pomiar przerwany");
        return;
      }
      const result = sample(time, canvas.width / width);
      if (typeof result === "number") {
        if (result !== seconds) {
          seconds = result;
          setRemaining(seconds);
        }
        frame.current = requestAnimationFrame(tick);
        return;
      }
      const { low, high, rate, p95 } = result;
      const density = scale(low) + (low === high ? "" : "–" + scale(high));
      frame.current = 0;
      setRemaining(0);
      setSummary(rate + " kl./s  ·  p95 " + p95 + " ms  ·  " + density + "×");
    }
    frame.current = requestAnimationFrame(tick);
  }

  if (!visible) return null;
  return (
    <aside className={styles.meter} lang="pl" aria-label="Pomiar płynności" data-frame-meter="">
      {summary && <span role="status">{summary}</span>}
      <button type="button" onClick={measure} disabled={remaining > 0}>
        {remaining ? "Pomiar · " + remaining + " s" : summary ? "Powtórz" : "Zmierz " + SAMPLE_SECONDS + " s"}
      </button>
      <button type="button" onClick={() => setVisible(false)} aria-label="Zamknij pomiar">×</button>
    </aside>
  );
}
