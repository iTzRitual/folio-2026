import type { PointerEvent } from "react";
import { CONFIG } from "@/config/constants";
import styles from "./wayfinding.module.css";

const { REACH, PULL, RADIUS } = CONFIG.workstation.WAYFINDING;

export function attract(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType === "touch") return;
  const { style } = event.currentTarget;
  const dx = event.clientX - parseFloat(style.left);
  const dy = event.clientY - parseFloat(style.top);
  const distance = Math.hypot(dx, dy);
  const falloff = Math.max(0, Math.min(1, (RADIUS - distance) / REACH));
  const strength = Math.min(PULL, REACH / (distance || 1)) * falloff * (2 - falloff);
  style.setProperty("--pull-x", (dx * strength).toFixed(2) + "px");
  style.setProperty("--pull-y", (dy * strength).toFixed(2) + "px");
}

export function release(event: PointerEvent<HTMLButtonElement>) {
  event.currentTarget.style.removeProperty("--pull-x");
  event.currentTarget.style.removeProperty("--pull-y");
}

export function Direction({ label, right }: { label: string; right?: boolean }) {
  return <span className={styles.sign} aria-hidden="true" data-right={right || undefined}>
    <svg width="12" height="14" viewBox="0 0 12 14" stroke="currentColor" strokeWidth="2" fill="none">
      <path d="M8.5 2 3.5 7l5 5" />
    </svg>
    <span>{label}</span>
  </span>;
}
