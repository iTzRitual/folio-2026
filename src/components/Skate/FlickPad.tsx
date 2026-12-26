import { useCallback, useLayoutEffect, useRef, type PointerEvent } from "react";
import { FlickPointer } from "@/lib/skate/gesture";
import type { SkateSession } from "@/lib/skate/session";
import styles from "./skate.module.css";

type Drag = PointerEvent<HTMLDivElement>;
type Motion = { id: number; target: HTMLDivElement; pointer: FlickPointer };

export function FlickPad({ run }: { run: SkateSession }) {
  const { input } = run.game;
  const motion = useRef<Motion>(undefined);
  const trail = useRef<SVGPathElement>(null);
  const label = useRef<HTMLDivElement>(null);

  const cancel = useCallback((e?: Drag) => {
    const finger = motion.current;
    if (!finger || (e && finger.id !== e.pointerId)) return;
    motion.current = undefined;
    if (finger.pointer.drawing) {
      trail.current?.removeAttribute("d");
      if (label.current) label.current.textContent = "";
    }
    finger.pointer.cancel();
    delete finger.target.dataset.drawing;
    if (finger.target.hasPointerCapture(finger.id)) finger.target.releasePointerCapture(finger.id);
  }, []);

  useLayoutEffect(() => {
    const stop = () => cancel();
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [cancel, run.resets]);

  function paint(e: Drag, stroke: { label: string; path: string }) {
    const tag = label.current!;
    tag.textContent = stroke.label;
    const y = Math.max(0, Math.min(window.innerHeight, e.clientY));
    const offset = e.pointerType === "touch" ? 36 : 10;
    const dx = "clamp(8px, " + (e.clientX + 11) + "px, 100vw - 100% - 8px)";
    const dy = y > offset + 32 ? "calc(" + (y - offset) + "px - 100%)" : (y + offset) + "px";
    tag.style.transform = "translate(" + dx + ", " + dy + ")";
    trail.current!.setAttribute("d", stroke.path);
    e.currentTarget.dataset.drawing = "";
  }

  function sample(e: Drag) {
    const finger = motion.current;
    if (!finger || e.pointerId !== finger.id) return;
    if (run.paused || run.leaving || (e.type === "pointermove" && !e.buttons)) return cancel(e);
    const buttons = e.type === "pointerup" ? 0 : e.buttons;
    const points = finger.pointer.drawing && e.type === "pointermove" ? e.nativeEvent.getCoalescedEvents?.() : undefined;
    const stroke = finger.pointer.sample(buttons, e.clientX, e.clientY, points);
    if (!stroke) return;
    paint(e, stroke);
    if (!finger.pointer.drawing) delete e.currentTarget.dataset.drawing;
  }

  return <div className={styles.draw} aria-hidden="true"
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (motion.current || !(e.buttons & 3)) return;
      e.preventDefault();
      run.preferKeyboard();
      e.currentTarget.setPointerCapture(e.pointerId);
      motion.current = { id: e.pointerId, target: e.currentTarget, pointer: new FlickPointer(input) };
      sample(e);
    }}
    onPointerMove={sample}
    onPointerUp={e => { sample(e); cancel(e); }}
    onPointerCancel={cancel}
    onLostPointerCapture={cancel}>
    <svg width="100%" height="100%" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
      <path ref={trail} />
    </svg>
    <div ref={label} style={{ left: 0, top: 0 }} />
  </div>;
}
