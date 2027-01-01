import { useCallback, useLayoutEffect, useRef, type PointerEvent, type Ref } from "react";
import { FlickPointer } from "@/lib/skate/gesture";
import type { SkateSession } from "@/lib/skate/session";
import type { PointerTrail } from "./PointerTrail";
import styles from "./skate.module.css";

type Drag = PointerEvent<HTMLDivElement>;
type Motion = { id: number; target: HTMLDivElement; pointer: FlickPointer };

export function FlickPad({ run, trail, ref }: { run: SkateSession; trail: PointerTrail; ref: Ref<HTMLDivElement> }) {
  const input = run.controls;
  const motion = useRef<Motion>(undefined);
  const label = useRef<HTMLDivElement>(null);

  const cancel = useCallback((e?: Drag) => {
    const finger = motion.current;
    if (!finger || (e && finger.id !== e.pointerId)) return;
    motion.current = undefined;
    if (finger.pointer.drawing) {
      trail.clear();
      if (label.current) label.current.textContent = "";
    }
    finger.pointer.cancel();
    delete finger.target.dataset.drawing;
    if (finger.target.hasPointerCapture(finger.id)) finger.target.releasePointerCapture(finger.id);
  }, [trail]);

  useLayoutEffect(() => {
    const stop = () => {
      cancel();
      trail.clear();
    };
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [cancel, run.resets, trail]);

  function paint(e: Drag, text: string) {
    const tag = label.current!;
    tag.textContent = text;
    const y = Math.max(0, Math.min(window.innerHeight, e.clientY));
    const offset = e.pointerType === "touch" ? 36 : 10;
    const dx = "clamp(8px, " + (e.clientX + 11) + "px, 100vw - 100% - 8px)";
    const dy = y > offset + 32 ? "calc(" + (y - offset) + "px - 100%)" : (y + offset) + "px";
    tag.style.transform = "translate(" + dx + ", " + dy + ")";
    e.currentTarget.dataset.drawing = "";
  }

  function sample(e: Drag) {
    const finger = motion.current;
    if (!finger || e.pointerId !== finger.id) return;
    if (run.paused || run.leaving || (e.type === "pointermove" && !e.buttons)) return cancel(e);
    const buttons = e.type === "pointerup" ? 0 : e.buttons;
    const points = finger.pointer.drawing && e.type === "pointermove" ? e.nativeEvent.getCoalescedEvents?.() : undefined;
    const stroke = finger.pointer.sample(buttons, e.clientX, e.clientY, points, e.nativeEvent.timeStamp);
    if (!stroke) return;
    paint(e, stroke.label);
    trail.draw(stroke.points, finger.pointer.drawing);
    if (!finger.pointer.drawing) delete e.currentTarget.dataset.drawing;
  }

  return <div ref={ref} className={styles.draw} role="application" tabIndex={0}
    aria-describedby={run.lesson ? "skate-lesson" : undefined}
    aria-label={run.lesson ? "Practice " + run.lesson.current.title : "Ride fingerboard. W A S D to ride, K to ollie, I to nollie, J or L to flip, U or O to shove. Hold G for manual, Shift and G for nose manual. Rails catch on contact. Hold E for lip tricks. P for tricks, Escape to exit."}
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (motion.current || !(e.buttons & 3)) return;
      e.preventDefault();
      run.selectDevice("pointer");
      e.currentTarget.focus({ preventScroll: true });
      e.currentTarget.setPointerCapture(e.pointerId);
      motion.current = { id: e.pointerId, target: e.currentTarget, pointer: new FlickPointer(input, e.shiftKey) };
      sample(e);
    }}
    onPointerMove={sample}
    onPointerUp={e => { sample(e); cancel(e); }}
    onPointerCancel={cancel}
    onLostPointerCapture={cancel}>
    <div aria-hidden="true" ref={label} style={{ left: 0, top: 0 }} />
  </div>;
}
