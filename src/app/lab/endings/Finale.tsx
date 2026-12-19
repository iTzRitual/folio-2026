"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MathUtils, type Mesh } from "three";
import { SceneVisibilityContext } from "@/context/SceneVisibilityContext";
import { SceneJourneyContext, type Journey } from "@/context/SceneJourneyContext";
import { CONFIG } from "@/config/constants";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { changeEvent } from "../footer/concepts";
import { phoneDisplay } from "./phoneDisplay";
import { createRecordJourney } from "@/components/RecordContact/camera";
import { settleScroll } from "@/components/RecordContact/settleScroll";
import { ContactLinks } from "@/components/RecordContact/Contact";
import { createMove } from "./camera";
import { studies, type StudyId } from "./studies";
import Arcade from "./one";
import { ArcadeFeed } from "./ArcadeFeed";
import Roomtone from "./two";
import Pond from "./three";
import Keys from "./four";
import CarryOn from "./five";
import styles from "./finale.module.css";

const endings = { turntable: null, arcade: Arcade, phone: Roomtone, window: Pond, keys: Keys, bag: CarryOn };

export function Finale({ children }: { children: ReactNode }) {
  const [id, setId] = useState<StudyId>(studies[0].id);
  const [progress, setProgress] = useState(0);
  const reduced = usePrefersReducedMotion();
  const travel = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const screen = useRef<HTMLCanvasElement>(null);
  const skyline = useRef<Mesh>(null);
  useLayoutEffect(() => {
    const push = id === "window" ? MathUtils.smoothstep(progress, .17, .61) : 0;
    skyline.current?.scale.setScalar(1 + 1.9 * push * push + .95 * push);
  }, [id, progress]);
  const journey = useMemo(() => {
    if (id === "turntable") return createRecordJourney(reduced);
    const move = createMove(id);
    const shot: Journey = { skyline, frame: (...args) => move(scroll.current, ...args) };
    if (id === "arcade") shot.signal = geometry => <ArcadeFeed geometry={geometry} screen={screen} scroll={scroll} />;
    if (id === "phone") shot.phone = { get progress() { return scroll.current; }, display: null };
    return shot;
  }, [id, reduced]);
  useLayoutEffect(() => journey.contact?.seek(progress), [journey, progress]);
  useEffect(() => {
    if (!journey.phone) return;
    const texture = phoneDisplay();
    journey.phone.display = texture;
    return () => texture.dispose();
  }, [journey]);
  const Ending = endings[id];
  useEffect(() => {
    if (!reduced && id === "turntable" && travel.current) return settleScroll(travel.current);
  }, [id, reduced]);

  useEffect(() => {
    const choose = (key: string) => {
      const selection = studies.find(item => item.id === key);
      if (selection) setId(selection.id);
    };
    const onSelection = (event: Event) => choose((event as CustomEvent<string>).detail);
    const onHash = () => choose(location.hash.slice(1));
    onHash();
    window.addEventListener(changeEvent, onSelection);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener(changeEvent, onSelection);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    const distance = travel.current!;
    const background = room.current!;
    let lastEnd = 0;
    const update = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      if (lastEnd && lastEnd !== end && scroll.current === 1) window.scrollTo(0, end);
      lastEnd = end;
      const raw = 1 - (end - window.scrollY) / distance.offsetHeight;
      const value = reduced ? Number(raw > .25) : raw < .002 ? 0 : raw >= .998 ? 1 : raw;
      if (scroll.current === value) return;
      scroll.current = value;
      setProgress(value);
    };
    const observer = new ResizeObserver(update);
    observer.observe(background);
    observer.observe(distance);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [reduced]);

  const back = useCallback(() => {
    if (travel.current) window.scrollTo({
      top: travel.current.offsetTop - window.innerHeight,
      behavior: reduced ? "instant" : "smooth",
    });
  }, [reduced]);

  const covered = id !== "turntable" && progress >= { arcade: .62, phone: .7, window: .73, keys: .62, bag: .96 }[id];
  const props = { progress, reduced, back, screen };
  return (
    <>
      <div ref={room} className={styles.room} inert={progress > 0}>
        <SceneJourneyContext value={journey}>
          <SceneVisibilityContext value={!covered}>{children}</SceneVisibilityContext>
        </SceneJourneyContext>
      </div>
      <div ref={travel} className={id === "turntable" ? styles.orbit : undefined} data-footer-distance="" style={{ height: CONFIG.footerLab.DISTANCE_VH + "dvh" }} />
      {journey.contact && <ContactLinks contact={journey.contact} />}
      {Ending && progress > 0 && (
        <footer className={styles.stage} data-ending={id} data-progress={progress} inert={progress < .65} aria-label="Contact">
          <Ending {...props} />
        </footer>
      )}
    </>
  );
}
