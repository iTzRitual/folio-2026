import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/constants";
import { sceneStops } from "../RecordContact/settleScroll";

export function useStudioLoading(interactive: boolean, portfolioOnly: boolean, report?: (fraction: number) => void) {
  const [requested, request] = useState(!portfolioOnly);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const complete = useRef(false);
  const progress = useCallback((fraction: number) => {
    report?.(fraction);
    if (fraction < 1 || complete.current) return;
    complete.current = true;
    setReady(true);
  }, [report]);

  useEffect(() => {
    if (!interactive || ready) return;
    const spacer = document.querySelector<HTMLElement>("[data-record-distance]");
    if (!spacer) return;
    const signal = new AbortController();
    const options = { signal: signal.signal, passive: true };
    const policy = CONFIG.workstation;
    let lastY = window.scrollY;
    let lastTime = performance.now();
    let stops = sceneStops(spacer);
    const check = () => {
      const now = performance.now();
      const y = window.scrollY;
      const speed = (y - lastY) / Math.max(1, now - lastTime);
      lastY = y;
      lastTime = now;
      if (!requested && (y >= innerHeight * policy.PREPARE_AFTER_VIEWPORTS ||
        y + speed * policy.PREPARE_AHEAD_MS >= stops.bio)) request(true);
      setWaiting(y > stops.bio + 1);
    };
    const resize = new ResizeObserver(() => {
      stops = sceneStops(spacer);
      check();
    });
    resize.observe(spacer);
    const intent = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-passage=studio], [data-enter-desk]")) request(true);
    };
    window.addEventListener("scroll", check, options);
    window.addEventListener("pointerdown", intent, options);
    window.addEventListener("pointerover", intent, options);
    window.addEventListener("focusin", intent, options);
    return () => {
      signal.abort();
      resize.disconnect();
    };
  }, [interactive, ready, requested]);
  return { requested, ready, waiting: waiting && !ready, progress };
}
