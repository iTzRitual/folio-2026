"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject, type ReactNode } from "react";
import { settleScroll } from "./settleScroll";
import { useLenis, type LenisRef } from "lenis/react";
import type { DeskStop } from "./deskStop";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { SceneJourneyContext, type Journey } from "@/context/SceneJourneyContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { LOOP_VIEWPORTS } from "@/lib/scrollLoop";
import { rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { CONFIG } from "@/config/constants";
import { sheetWidth, sheetHeight } from "./letterPose";
import { Letter } from "./Letter";
import { createRecordJourney } from "./camera";
import { SceneAction, SceneTooltip } from "../Workstation/SceneAction";
import styles from "./contact.module.css";

const CameraPanel = dynamic(() => import("./CameraPanel"), { ssr: false });
const Messages = dynamic(() => import("./Messages"), { ssr: false });

export function ContactLinks({ contact, phoneLock, visit }: {
  contact: NonNullable<Journey["contact"]>;
  visit?: Journey["visit"];
  phoneLock?: RefObject<RootScrollLockLease | null>;
}) {
  const { player, links, messages, alternatePrint, reduced, back } = contact;
  return <>
    <div ref={links} className={styles.actions} style={{ width: sheetWidth, height: sheetHeight }}
      data-messages={messages ? "" : undefined} role="group" aria-label="Contact" hidden>
      <Letter alternatePrint={alternatePrint} renderControls={messages ? controls =>
        <Messages screen={messages} reduced={reduced} lockRef={phoneLock} controls={controls} />
        : undefined} />
    </div>
    <SceneAction ref={element => player.attach(element)} label="Spin record" data-scene-on="Pause record" className={styles.record}
      aria-pressed={!reduced} onClick={() => player.toggle()} hidden />
    <SceneAction ref={back} label="Back to desk" style={{ position: "fixed", zIndex: 20 }}
      onClick={() => visit?.("desk")} hidden />
    <SceneTooltip />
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
  const visit = useCallback((stage: "desk" | "cv") => {
    const spacer = travel.current;
    if (!spacer || rootScrollLock.active) return;
    const y = spacer.offsetTop - innerHeight + (stage === "cv" ? spacer.offsetHeight : 0);
    const lenis = lenisRef.current?.lenis;
    if (reduced || !lenis) window.scrollTo({ top: y, behavior: "instant" });
    else lenis.scrollTo(y, {
      duration: CONFIG.workstation.REST.VISIT_SECONDS,
      easing: t => t * t * (3 - 2 * t),
    });
  }, [reduced, lenisRef]);
  const value = useMemo(() => ({ ...journey, visit }), [journey, visit]);
  useLenis(stop.nativeScroll);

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
    const detach = active ? stop.listen(preview ? undefined : journey.contact) : undefined;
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
      const atDesk = start > 0 && Math.abs(window.scrollY - start) <= 1;
      const atEnd = scroll.current >= .998 && window.scrollY <= start + distance + 1;
      start = spacer.offsetTop - window.innerHeight;
      distance = Math.max(1, spacer.offsetHeight);
      if (atDesk || atEnd || phoneLock.current) {
        phoneLock.current?.update(start + distance);
        window.scrollTo(0, atDesk && !phoneLock.current ? start : start + distance);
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

  return <SceneJourneyContext value={value}>
    <div ref={room}>{children}</div>
    <div ref={travel} data-record-distance="" style={{ height: CONFIG.workstation.CONTACT_VH + "dvh" }} />
    {loopEnabled && <div data-loop-distance="" style={{ height: LOOP_VIEWPORTS * 100 + "dvh" }} />}
    {showCamera && journey.contact && <CameraPanel contact={journey.contact} />}
    {journey.contact && <ContactLinks contact={journey.contact} visit={visit} phoneLock={phoneLock} />}
  </SceneJourneyContext>;
}
