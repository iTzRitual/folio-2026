"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject, type ReactNode } from "react";
import { settleScroll } from "./settleScroll";
import type { LenisRef } from "lenis/react";
import type { DeskStop } from "./deskStop";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { SceneJourneyContext, type Journey } from "@/context/SceneJourneyContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { LOOP_VIEWPORTS } from "@/lib/scrollLoop";
import type { RootScrollLockLease } from "@/lib/rootScrollLock";
import { CONFIG } from "@/config/constants";
import { sheetWidth, sheetHeight } from "./letterPose";
import { Letter } from "./Letter";
import { createRecordJourney } from "./camera";
import styles from "./contact.module.css";

const CameraPanel = dynamic(() => import("./CameraPanel"), { ssr: false });
const Messages = dynamic(() => import("./Messages"), { ssr: false });

export function ContactLinks({ contact, phoneLock }: {
  contact: NonNullable<Journey["contact"]>;
  phoneLock?: RefObject<RootScrollLockLease | null>;
}) {
  const { player, links, messages } = contact;
  useLayoutEffect(() => {
    const onVisibility = () => { if (document.hidden) player.stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      player.dispose();
    };
  }, [player]);
  return <>
    <div ref={links} className={styles.actions} style={{ width: sheetWidth, height: sheetHeight }}
      data-messages={messages ? "" : undefined} role="group" aria-label="Contact" hidden>
      <Letter alternatePrint={contact.alternatePrint} renderControls={messages ? controls =>
        <Messages screen={messages} reduced={contact.reduced} lockRef={phoneLock} controls={controls} />
        : undefined} />
    </div>
    <button ref={element => player.attach(element)} type="button" className={styles.record}
      aria-label="Play Afterglow" aria-pressed="false" onClick={() => player.toggle()} hidden />
  </>;
}

export function RecordContact({ children, stop, lenisRef, showCamera, loopEnabled, ready }: {
  children: ReactNode;
  stop: DeskStop;
  lenisRef: RefObject<LenisRef | null>;
  showCamera: boolean;
  ready: boolean;
  loopEnabled: boolean;
}) {
  const room = useRef<HTMLDivElement>(null);
  const travel = useRef<HTMLDivElement>(null);
  const phoneLock = useRef<RootScrollLockLease | null>(null);
  const scroll = useRef(0);
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();
  const previewMessages = pathname === "/lab/messages" || pathname === "/lab/hands";
  const messages = previewMessages || pathname === "/" || pathname === "/debug";
  const journey = useMemo(() => createRecordJourney(reduced, messages), [reduced, messages]);

  useLayoutEffect(() => {
    if (!previewMessages || !ready) return;
    const frame = requestAnimationFrame(() => {
      const spacer = travel.current!;
      const end = spacer.offsetTop + spacer.offsetHeight - window.innerHeight;
      const lenis = lenisRef.current?.lenis;
      if (lenis) lenis.scrollTo(end, { immediate: true });
      else window.scrollTo(0, end);
    });
    return () => cancelAnimationFrame(frame);
  }, [previewMessages, ready, lenisRef]);

  useLayoutEffect(() => {
    const spacer = travel.current!;
    const scene = room.current!;
    const preview = pathname === "/lab/loops";
    const inRoom = preview || messages;
    const active = inRoom && !reduced;
    const detach = active ? stop.listen() : undefined;
    const release = active ? settleScroll(spacer, () => lenisRef.current?.lenis) : undefined;
    const arrive = () => {
      if (journey.contact) journey.contact.arrival = 0;
    };
    let start = 0, distance = 1;
    const update = () => {
      const y = active ? stop.read(arrive, lenisRef.current?.lenis) : window.scrollY;
      scroll.current = Math.max(0, Math.min(1, (y - start) / distance));
      journey.contact?.seek(scroll.current);
      if (preview && scroll.current === 1 && journey.contact) journey.contact.progress = 1;
      const away = inRoom && scroll.current > .09;
      if (scene.inert !== away) scene.inert = away;
    };
    const measure = () => {
      const atEnd = scroll.current >= .998 && window.scrollY <= start + distance + 1;
      start = spacer.offsetTop - window.innerHeight;
      distance = Math.max(1, spacer.offsetHeight);
      if (atEnd || phoneLock.current) {
        phoneLock.current?.update(start + distance);
        window.scrollTo(0, start + distance);
        lenisRef.current?.lenis?.resize();
      }
      if (active) stop.measure(start, start + distance);
      update();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    observer.observe(spacer);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    measure();
    return () => {
      detach?.();
      release?.();
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
    };
  }, [pathname, reduced, journey, stop, lenisRef, messages]);

  return <SceneJourneyContext value={journey}>
    <div ref={room}>{children}</div>
    <div ref={travel} data-record-distance="" style={{ height: CONFIG.workstation.CONTACT_VH + "dvh" }} />
    {loopEnabled && <div data-loop-distance="" style={{ height: LOOP_VIEWPORTS * 100 + "dvh" }} />}
    {showCamera && journey.contact && <CameraPanel contact={journey.contact} />}
    {journey.contact && <ContactLinks contact={journey.contact} phoneLock={phoneLock} />}
  </SceneJourneyContext>;
}
