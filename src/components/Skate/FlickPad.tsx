import { useRef, type PointerEvent } from "react";
import { FlickStroke, moves } from "@/lib/skate/gesture";
import type { SkateSession } from "@/lib/skate/session";
import styles from "./skate.module.css";

type Drag = PointerEvent<HTMLDivElement>;
type Motion = { id: number; stroke?: FlickStroke; grinding: boolean };

export function FlickPad({ run }: { run: SkateSession }) {
  const { input } = run.game;
  const motion = useRef<Motion>(undefined);
  const trail = useRef<SVGPathElement>(null);
  const label = useRef<HTMLDivElement>(null);

  function paint(e: Drag, path: FlickStroke) {
    const tag = label.current!;
    const move = path.move;
    tag.textContent = move ? moves[move] : "Flick ↑";
    tag.style.left = e.clientX + "px";
    tag.style.top = e.clientY + "px";
    trail.current!.setAttribute("d", path.path);
    e.currentTarget.dataset.drawing = "";
  }

  function sample(e: Drag) {
    const finger = motion.current;
    if (!finger || e.pointerId !== finger.id) return;
    const grind = Boolean(e.buttons & 2);
    if (finger.grinding !== grind) {
      input.set("grind", grind);
      finger.grinding = grind;
    }
    const drawing = Boolean(e.buttons & 1);
    if (drawing && !finger.stroke) {
      finger.stroke = new FlickStroke();
      input.set("jump", true);
    }
    if (!finger.stroke) return;
    const path = finger.stroke;
    if (e.type === "pointermove" && e.nativeEvent.getCoalescedEvents) {
      for (const point of e.nativeEvent.getCoalescedEvents()) path.add(point.clientX, point.clientY);
    }
    path.add(e.clientX, e.clientY);
    paint(e, path);
    if (!drawing) {
      const move = path.move;
      if (move) input.flick(move);
      else input.cancelJump();
      finger.stroke = undefined;
      delete e.currentTarget.dataset.drawing;
    }
  }

  function cancel(e: Drag) {
    if (motion.current?.id !== e.pointerId) return;
    if (motion.current.stroke) input.cancelJump();
    if (motion.current.grinding) input.set("grind", false);
    motion.current = undefined;
    delete e.currentTarget.dataset.drawing;
  }

  return <div className={styles.draw} aria-hidden="true"
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (motion.current || !(e.buttons & 3)) return;
      e.preventDefault();
      run.preferKeyboard();
      motion.current = { id: e.pointerId, grinding: false };
      e.currentTarget.setPointerCapture(e.pointerId);
      sample(e);
    }}
    onPointerMove={sample}
    onPointerUp={e => { sample(e); cancel(e); }}
    onPointerCancel={cancel}
    onLostPointerCapture={cancel}>
    <svg width="100%" height="100%" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
      <path ref={trail} />
    </svg>
    <div ref={label} />
  </div>;
}
