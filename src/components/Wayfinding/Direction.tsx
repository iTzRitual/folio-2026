import type { FocusEvent, PointerEvent } from "react";
import { CONFIG } from "@/config/constants";
import styles from "./wayfinding.module.css";

const margin = new WeakMap<HTMLButtonElement, number>();

function safeCenter(target: HTMLButtonElement, clientX: number) {
  let edge = margin.get(target);
  if (!edge) {
    const caption = target.querySelector<HTMLElement>("[data-direction-caption]");
    edge = Math.ceil((caption?.offsetWidth ?? 0) / 2) + CONFIG.workstation.WAYFINDING.GAP;
    margin.set(target, edge);
  }
  return Math.max(edge, Math.min(window.innerWidth - edge, clientX));
}

export function focusCue(event: FocusEvent<HTMLButtonElement>) {
  const target = event.currentTarget;
  const x = parseFloat(target.style.left);
  target.style.setProperty("--focus-x", safeCenter(target, x) - x + "px");
}

export function attract(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType === "touch") return;
  const target = event.currentTarget;
  if (event.type === "pointerenter") margin.delete(target);
  const x = safeCenter(target, event.clientX);
  const { style } = target;
  style.setProperty("--pull-x", x - parseFloat(style.left) + "px");
  style.setProperty("--pull-y", event.clientY - parseFloat(style.top) + "px");
}

export function release(event: PointerEvent<HTMLButtonElement>) {
  margin.delete(event.currentTarget);
  event.currentTarget.style.removeProperty("--pull-x");
  event.currentTarget.style.removeProperty("--pull-y");
}

export function Direction({ label, right, caption }: { label: string; right?: boolean; caption?: string }) {
  return <span className={styles.sign} aria-hidden="true" data-right={right || undefined}>
    <svg width="12" height="14" viewBox="0 0 12 14" stroke="currentColor" strokeWidth="2" fill="none">
      <path d="M8.5 2 3.5 7l5 5" />
    </svg>
    <span>{label}</span>
    {caption && <span data-direction-caption="" className={styles.caption}>[ {caption} ]</span>}
  </span>;
}
