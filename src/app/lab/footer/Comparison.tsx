"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CONFIG } from "@/config/constants";
import { changeEvent, concepts, readConcept, slug } from "./concepts";
import styles from "./comparison.module.css";

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

function getHash() {
  return location.hash;
}

export function Comparison() {
  const iframe = useRef<HTMLIFrameElement>(null);
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const concept = readConcept(hash);
  const [mobile, setMobile] = useState(false);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let animation = 0;
    const stop = () => {
      controller.abort();
      cancelAnimationFrame(animation);
    };
    const prepare = () => {
      animation = requestAnimationFrame(prepare);
      const win = iframe.current?.contentWindow;
      const doc = win?.document;
      const scene = doc?.querySelector<HTMLElement>("[data-renderer-status]");
      const spacer = doc?.querySelector<HTMLElement>("[data-footer-distance]");
      if (!win || !doc || !scene || !spacer) return;
      if (scene.dataset.rendererStatus === "failed") return stop();
      if (scene.dataset.rendererStatus !== "ready" || doc.body.style.overflow === "hidden") return;
      cancelAnimationFrame(animation);
      for (const event of ["pointerdown", "wheel", "keydown", "touchstart"]) {
        win.addEventListener(event, stop, { capture: true, passive: true, signal: controller.signal });
      }
      const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now() + CONFIG.footerLab.HOLD_MS;
      const move = (now: number) => {
        const end = doc.documentElement.scrollHeight - win.innerHeight;
        const t = reduced ? 1 : Math.max(0, Math.min(1, (now - start) / CONFIG.footerLab.PLAY_MS));
        win.scrollTo(0, end - spacer.offsetHeight * (1 - t * t * (3 - 2 * t)));
        if (t < 1 || (reduced && now < start)) animation = requestAnimationFrame(move);
        else stop();
      };
      if (!reduced) win.scrollTo(0, doc.documentElement.scrollHeight - win.innerHeight - spacer.offsetHeight);
      win.dispatchEvent(new CustomEvent(changeEvent, { detail: concept }));
      animation = requestAnimationFrame(move);
    };
    prepare();
    return stop;
  }, [concept, replay, mobile]);

  return (
    <main className={styles.lab} lang="pl">
      <nav aria-label="Wariant stopki">
        <b>Folio 2026 <span>/</span> Footer</b>
        <div>
          {concepts.map((name, i) => (
            <a key={name} href={"#" + slug(name)} aria-current={concept === name ? "page" : undefined}>
              <span>0{i + 1}</span> {name}
            </a>
          ))}
        </div>
        <div>
          <button type="button" className={styles.device} aria-pressed={mobile} onClick={() => setMobile(!mobile)}
            aria-label="Widok telefonu" title={mobile ? "Pełna szerokość" : "Widok telefonu"}>
            <svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18.5h2"/></svg>
          </button>
          <button type="button" onClick={() => setReplay(n => n + 1)} aria-label="Powtórz przejście" title="Powtórz przejście">
            <svg viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.4 8.4 0 1 1 1 7"/></svg>
          </button>
        </div>
      </nav>
      <iframe ref={iframe} src="/lab/footer/preview" title="Folio 2026" className={mobile ? styles.mobile : undefined} />
    </main>
  );
}
