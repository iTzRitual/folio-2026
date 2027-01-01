"use client";

import { useEffect, useRef } from "react";
import { animatePile } from "./gravity";
import { field, tiles, stackTitle, stackSubtitle } from "@/lib/crtApps/tiles";
import styles from "./stack.module.css";

let artwork: Promise<PromiseSettledResult<void>[]> | undefined;

export default function Stack({ dark, compact }: { dark: boolean; compact: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof animatePile> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);

  function show(index: number) {
    window.clearTimeout(hideTimer.current);
    scene.current?.label(index);
  }

  useEffect(() => {
    const node = box.current;
    const label = tip.current;
    if (!node || !label) return;
    let cancelled = false;
    artwork ??= Promise.allSettled(tiles.map(({ src }) => {
      const image = new Image();
      image.src = src;
      return image.decode();
    }));
    artwork.then(() => {
      if (cancelled) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scene.current = animatePile(node, label, compact, still);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(hideTimer.current);
      drag.current = null;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [compact]);

  return <section className={styles.stack} data-dark={dark} aria-label="Tech stack">
    <div className={styles.heading}>
      <h1>{stackTitle}</h1>
      <p>{stackSubtitle}</p>
    </div>
    <div ref={box} className={styles.field}>
      {tiles.map(({ label: name, src, background, scale, size }, i) => <button
        key={name}
        type="button"
        aria-label={name}
        style={{
          backgroundColor: background,
          backgroundImage: "linear-gradient(160deg, #ffffff14, transparent 55%), url(" + src + ")",
          backgroundSize: "cover, " + scale + "%",
          width: size / field(compact).width * 100 + "%",
        }}
        onFocus={e => { if (e.currentTarget.matches(":focus-visible")) show(i); }}
        onBlur={() => show(-1)}
        onPointerMove={e => {
          const start = drag.current;
          if (!start) return show(i);
          if (start.id !== e.pointerId) return;
          if (!start.moved) {
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 4) return;
            start.moved = true;
            show(-1);
            scene.current?.grab(i, start.x, start.y);
          }
          scene.current?.move(e.clientX, e.clientY);
        }}
        onPointerLeave={e => {
          if (drag.current || e.currentTarget.matches(":focus-visible")) return;
          window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(() => show(-1), e.pointerType === "touch" ? 1100 : 80);
        }}
        onPointerDown={e => {
          if (drag.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          show(i);
        }}
        onPointerUp={e => {
          const start = drag.current;
          if (!start || start.id !== e.pointerId) return;
          drag.current = null;
          if (start.moved) scene.current?.release();
          else scene.current?.bounce(i);
        }}
        onLostPointerCapture={e => {
          if (drag.current?.id !== e.pointerId) return;
          drag.current = null;
          scene.current?.release();
          show(-1);
        }}
        onClick={e => {
          if (e.detail === 0) {
            show(i);
            scene.current?.bounce(i);
          }
        }}
      />)}
    </div>
    <canvas className={styles.tip} ref={tip} aria-hidden hidden />
  </section>;
}
