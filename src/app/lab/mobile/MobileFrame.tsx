"use client";

import { useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/constants";

export function MobileFrame() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [phonePreview, setPhonePreview] = useState(false);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    let timer = 0;
    let animation = 0;
    let controls: AbortController | undefined;
    const stop = () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(animation);
      controls?.abort();
    };

    const start = () => {
      stop();
      const phone = window.location.hash === "#phone";
      setPhonePreview(phone);
      if (!phone && window.location.hash !== "#desk") return;
      timer = window.setInterval(() => {
        const doc = frame.current?.contentDocument;
        const win = doc?.defaultView;
        const app = doc?.querySelector<HTMLElement>("[data-renderer-status]");
        if (!doc || !win || !app) return;
        if (app.dataset.rendererStatus === "failed") return stop();
        if (app.dataset.rendererStatus !== "ready" || doc.body.style.overflow === "hidden") return;
        window.clearInterval(timer);

        const end = (doc.querySelector<HTMLElement>("[data-record-distance]")?.offsetTop ?? doc.documentElement.scrollHeight) - win.innerHeight;
        if (!phone || win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          win.scrollTo(0, end);
          return;
        }

        controls = new AbortController();
        for (const event of ["pointerdown", "wheel", "keydown", "touchstart"]) {
          win.addEventListener(event, stop, { capture: true, passive: true, signal: controls.signal });
        }
        const distance = win.innerHeight * CONFIG.workstation.REVEAL_VIEWPORTS;
        const begin = performance.now() + 1800;
        const step = (now: number) => {
          const progress = Math.min(1, Math.max(0, (now - begin) / 5200));
          win.scrollTo(0, end - distance * (1 - progress));
          if (progress < 1) animation = window.requestAnimationFrame(step);
          else stop();
        };
        animation = window.requestAnimationFrame(step);
      }, 100);
    };
    start();
    window.addEventListener("hashchange", start);
    return () => {
      stop();
      window.removeEventListener("hashchange", start);
    };
  }, [replay]);

  return (
    <>
      <iframe ref={frame} title="Folio 2026" src="/" width={390} height={844}
        className="max-h-dvh max-w-full border-0 shadow-2xl" />
      {phonePreview && (
        <button type="button" onClick={() => setReplay(value => value + 1)}
          className="fixed right-6 bottom-6 hidden cursor-pointer rounded-full border border-white/30 px-5 py-3 text-sm text-white hover:bg-white/10 md:block">
          Powtórz przejście
        </button>
      )}
    </>
  );
}
