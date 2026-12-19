"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CONFIG } from "@/config/constants";
import { changeEvent, concepts, slug } from "./concepts";
import styles from "./comparison.module.css";

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

function getHash() {
  return location.hash;
}

type Choice = { id: string; label: string };
const legacy = concepts.map(label => ({ id: slug(label), label }));

export function Comparison({ studies }: { studies?: readonly Choice[] }) {
  const options = studies ?? legacy;
  const iframe = useRef<HTMLIFrameElement>(null);
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const selection = options.find(item => "#" + item.id === hash) ?? options[0];
  const concept = studies ? selection.id : selection.label;
  const [manual, setManual] = useState(false);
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
      if (scene.dataset.rendererStatus === "failed") {
        if (!studies) return stop();
      } else if (scene.dataset.rendererStatus !== "ready" || doc.body.style.overflow === "hidden") return;
      cancelAnimationFrame(animation);
      for (const event of ["pointerdown", "wheel", "keydown", "touchstart"]) {
        win.addEventListener(event, stop, { capture: true, passive: true, signal: controller.signal });
      }
      const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now() + CONFIG.footerLab.HOLD_MS;
      const orbit = concept === "turntable";
      const move = (now: number) => {
        const end = doc.documentElement.scrollHeight - win.innerHeight;
        const t = reduced ? 1 : Math.max(0, Math.min(1, (now - start) / (orbit ? 4500 : CONFIG.footerLab.PLAY_MS)));
        win.scrollTo(0, end - spacer.offsetHeight * (1 - (orbit ? t : t * t * (3 - 2 * t))));
        if (t < 1 || (reduced && now < start)) animation = requestAnimationFrame(move);
        else stop();
      };
      if (!reduced || manual) win.scrollTo(0, doc.documentElement.scrollHeight - win.innerHeight - spacer.offsetHeight);
      win.dispatchEvent(new CustomEvent(changeEvent, { detail: concept }));
      if (manual) stop();
      else animation = requestAnimationFrame(move);
    };
    prepare();
    return stop;
  }, [concept, replay, mobile, manual, studies]);

  return (
    <main className={styles.lab} lang="pl">
      <nav data-new={studies ? "" : undefined} aria-label="Wariant stopki">
        <b>Folio 2026 <span>/</span> {studies ? "Finały" : "Footer"}</b>
        <div>
          {options.map(({ id, label }, i) => (
            <a key={id} href={"#" + id} aria-current={selection.id === id ? "page" : undefined}>
              <span>0{i + 1}</span> {label}
            </a>
          ))}
        </div>
        <div>
          {studies && <button type="button" aria-pressed={manual} onClick={() => setManual(value => !value)}
            aria-label="Przewijanie ręczne" title={manual ? "Odtwórz automatycznie" : "Zacznij przy biurku i przewijaj ręcznie"}>
            <svg viewBox="0 0 24 24">{manual ? <path d="M7 4l12 8-12 8z" /> : <path d="M8 5v14M16 5v14"/>}</svg>
          </button>}
          <button type="button" className={styles.device} aria-pressed={mobile} onClick={() => setMobile(!mobile)}
            aria-label="Widok telefonu" title={mobile ? "Pełna szerokość" : "Widok telefonu"}>
            <svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18.5h2"/></svg>
          </button>
          <button type="button" onClick={() => setReplay(n => n + 1)} aria-label="Powtórz przejście" title="Powtórz przejście">
            <svg viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.4 8.4 0 1 1 1 7"/></svg>
          </button>
        </div>
      </nav>
      <iframe ref={iframe} src={studies ? "/lab/endings/preview" : "/lab/footer/preview"} title="Folio 2026" className={mobile ? styles.mobile : undefined} />
    </main>
  );
}
