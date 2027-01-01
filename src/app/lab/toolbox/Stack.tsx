"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { animatePile, field } from "./gravity";
import { tiles } from "./tiles";
import styles from "./stack.module.css";

export default function Stack({ dark, compact }: { dark: boolean; compact: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof animatePile> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const [label, setLabel] = useState("");
  const [run, replay] = useState(0);

  function show(name: string) {
    window.clearTimeout(hideTimer.current);
    setLabel(name);
  }

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      scene.current?.dispose();
      scene.current = animatePile(node, compact, reduced.matches && run === 0);
    };
    Promise.allSettled(Array.from(node.querySelectorAll("img"), img => img.decode())).then(start);
    return () => {
      cancelled = true;
      window.clearTimeout(hideTimer.current);
      drag.current = null;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [compact, run]);

  return <section className={styles.stack} data-dark={dark} aria-label="Tech stack">
    <div className={styles.heading}>
      <h1>Tech stack</h1>
      <output>{label}</output>
      <button type="button" aria-label="Replay drop" onClick={() => { setLabel(""); replay(run + 1); }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 11a8 8 0 1 1-3-5.3L20 8M20 2v6h-6" />
        </svg>
      </button>
    </div>
    <div key={run} ref={box} className={styles.field}>
      {tiles.map(({ label: name, src, background, scale, size, invert }, i) => <button
        key={name}
        type="button"
        aria-label={name}
        style={{ backgroundColor: background, width: size / field(compact).width * 100 + "%" }}
        onFocus={e => { if (e.currentTarget.matches(":focus-visible")) show(name); }}
        onBlur={() => setLabel("")}
        onPointerMove={e => {
          const start = drag.current;
          if (!start) return show(name);
          if (start.id !== e.pointerId) return;
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) start.moved = true;
          if (start.moved) scene.current?.move(e.clientX, e.clientY);
        }}
        onPointerLeave={e => {
          if (drag.current || e.currentTarget.matches(":focus-visible")) return;
          window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(() => setLabel(""), e.pointerType === "touch" ? 1400 : 240);
        }}
        onPointerDown={e => {
          if (drag.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          scene.current?.grab(i, e.clientX, e.clientY);
          show(name);
        }}
        onPointerUp={e => {
          const start = drag.current;
          if (!start || start.id !== e.pointerId) return;
          drag.current = null;
          scene.current?.release();
          if (!start.moved) scene.current?.bounce(i);
          show(name);
        }}
        onLostPointerCapture={e => {
          if (drag.current?.id !== e.pointerId) return;
          drag.current = null;
          scene.current?.release();
          setLabel("");
        }}
        onClick={e => {
          if (e.detail === 0) {
            show(name);
            scene.current?.bounce(i);
          }
        }}
      >
        <Image src={src} alt="" draggable={false} unoptimized loading="eager" width={128} height={128}
          style={{ width: scale + "%", filter: invert ? "invert(1)" : undefined }} />
      </button>)}
    </div>
  </section>;
}
