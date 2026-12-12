"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CONFIG } from "@/config/constants";
import { SceneVisibilityContext } from "@/context/SceneVisibilityContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { changeEvent, concepts, slug, type Concept } from "./concepts";
import { Signal } from "./Signal";
import { Postcard } from "./Postcard";
import { SideB } from "./SideB";
import "./study.css";

const range = (n: number, from: number, to: number) => Math.min(1, Math.max(0, (n - from) / (to - from)));

export function Study({ children }: { children: ReactNode }) {
  const [concept, setConcept] = useState<Concept>(concepts[0]);
  const [active, setActive] = useState(false);
  const [covered, setCovered] = useState(false);
  const study = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const change = (event: Event) => setConcept((event as CustomEvent<Concept>).detail);
    window.addEventListener(changeEvent, change);
    return () => window.removeEventListener(changeEvent, change);
  }, []);

  useEffect(() => {
    const root = study.current!;
    const background = room.current!;
    const distance = spacer.current!;
    const panel = footer.current!;
    let last = -1;
    let previousEnd = 0;
    const update = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      if (last >= .98 && previousEnd !== end) window.scrollTo(0, end);
      previousEnd = end;
      const bounds = distance.getBoundingClientRect();
      const p = range(window.innerHeight - bounds.top, 0, bounds.height);
      if (p === last) return;
      last = p;
      const t = reduced ? (p > .25 ? 1 : 0) : p;
      const content = range(t, .35, .91);
      const visible = t > .002;
      background.inert = visible;
      panel.inert = t < .55;
      root.toggleAttribute("data-scrolling", visible);
      setCovered(t >= .98);
      root.style.setProperty("--p", String(t));
      root.style.setProperty("--enter", String(1 - (1 - content) ** 3));
      root.style.setProperty("--shut", String(range(t, .02, .34)));
      root.style.setProperty("--flash", String(range(t, .2, .34) * (1 - range(t, .34, .47))));
      root.style.setProperty("--flip", String(range(t, 0, .48)));
      root.style.setProperty("--turn", String(range(t, .48, .94)));
      setActive(t > .23);
    };
    const observer = new ResizeObserver(update);
    observer.observe(background);
    observer.observe(distance);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [reduced]);

  const goBack = () => {
    window.scrollTo({ top: spacer.current!.offsetTop - window.innerHeight, behavior: reduced ? "instant" : "smooth" });
  };
  return (
    <div className="ending" ref={study} data-study={slug(concept)} data-covered={covered ? "" : undefined}>
      <div className="ending-room" ref={room}>
        <SceneVisibilityContext value={!covered}>{children}</SceneVisibilityContext>
      </div>
      <div ref={spacer} data-footer-distance="" style={{ height: CONFIG.footerLab.DISTANCE_VH + "dvh" }} />
      <footer ref={footer} className="ending-stage" aria-label="Contact">
        {concept === "Signal" && <Signal active={active} reduced={reduced} back={goBack} />}
        {concept === "Postcard" && <Postcard back={goBack} />}
        {concept === "Side B" && <SideB active={active} back={goBack} />}
      </footer>
    </div>
  );
}
