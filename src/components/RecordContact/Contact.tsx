"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject, type ReactNode } from "react";
import { activeTravel, moveScene, sceneStops, settleScroll } from "./settleScroll";
import { useLenis, type LenisRef } from "lenis/react";
import type { DeskStop } from "./deskStop";
import dynamic from "next/dynamic";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext, type Journey } from "@/context/SceneJourneyContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { portraitDesk } from "@/lib/mobileComposition";
import { staticPhoneFrame } from "@/lib/phoneReveal";
import { LOOP_VIEWPORTS } from "@/lib/scrollLoop";
import { rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { CONFIG } from "@/config/constants";
import { heroContent } from "@/data/content";
import { sheetWidth, sheetHeight } from "./letterPose";
import { Letter } from "./Letter";
import { contactTarget, createRecordJourney } from "./camera";
import { SceneAction, SceneTooltip } from "../Workstation/SceneAction";
import styles from "./contact.module.css";
import music from "../Collection/deckPlayer.module.css";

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
      data-messages={messages ? "" : undefined} hidden>
      <main aria-label="CV and contact">
        <h1 className="sr-only">{heroContent.title} — CV and contact</h1>
        <Letter alternatePrint={alternatePrint} renderControls={messages ? controls =>
          <Messages screen={messages} reduced={reduced} lockRef={phoneLock} controls={controls} />
          : undefined} />
      </main>
    </div>
    <SceneAction ref={element => player.attach(element)} item="record" label={player.action} aria-haspopup="dialog" className={styles.record}
      onClick={event => player.activate(event.currentTarget, !event.detail)} hidden />
    <SceneAction ref={back} item="back" label="Back to desk" aria-hidden="true" tabIndex={-1} style={{ position: "fixed", zIndex: 20 }}
      onClick={() => visit?.("desk")} hidden />
    <SceneTooltip />
  </>;
}

export function RecordContact({ children, pathname, openSection, stop, lenisRef, showCamera, loopEnabled, ready }: {
  children: ReactNode;
  pathname: string;
  stop: DeskStop;
  openSection: NonNullable<Journey["openSection"]>;
  lenisRef: RefObject<LenisRef | null>;
  showCamera: boolean;
  ready: boolean;
  loopEnabled: boolean;
}) {
  const room = useRef<HTMLDivElement>(null);
  const travel = useRef<HTMLDivElement>(null);
  const deskLock = useRef<RootScrollLockLease | null>(null);
  const returningToHero = useRef(false);
  const phoneLock = useRef<RootScrollLockLease | null>(null);
  const reduced = usePrefersReducedMotion();
  const previewMessages = pathname === "/lab/messages" || pathname === "/lab/hands";
  const study = useFolioStudy();
  const messages = !!study || previewMessages || pathname === "/" || pathname === "/debug";
  const journey = useMemo(() => createRecordJourney(reduced, messages), [reduced, messages]);
  const visit = useCallback<NonNullable<Journey["visit"]>>((stage, immediate = false) => {
    const spacer = travel.current;
    if (!spacer || rootScrollLock.active) return;
    const lenis = lenisRef.current?.lenis;
    const stops = sceneStops(spacer);
    if (stage === "home" || immediate || reduced || !lenis) {
      const top = stage === "home" ? 0 : stops[stage];
      if (lenis) lenis.scrollTo(top, { immediate: true, programmatic: false });
      else window.scrollTo({ top, behavior: "instant" });
    } else if (stage === "bio") {
      const { MIN_SECONDS, TRAVEL_SECONDS } = CONFIG.workstation.REST;
      moveScene(lenis, stops, stage, MIN_SECONDS + TRAVEL_SECONDS);
    } else moveScene(lenis, stops, stage);
  }, [reduced, lenisRef]);
  const value = useMemo<Journey>(() => ({
    ...journey, visit, deskLock, returningToHero,
    openSection(section, keyboard) {
      stop.resetGesture();
      openSection(section, keyboard);
    },
  }), [journey, visit, openSection, stop]);
  const onScroll = useCallback<DeskStop["nativeScroll"]>(lenis => {
    returningToHero.current = !!lenis.isScrolling && lenis.userData.returningToHero === true;
    stop.nativeScroll(lenis);
    const scene = room.current;
    if (scene?.inert && lenis.actualScroll < lenis.dimensions.height) scene.inert = false;
  }, [stop]);
  useLenis(onScroll);

  useLayoutEffect(() => {
    if (!ready || !(previewMessages || (study?.loopShader && location.hash === "#cv"))) return;
    const frame = requestAnimationFrame(() => {
      const spacer = travel.current!;
      const end = sceneStops(spacer).cv;
      const lenis = lenisRef.current?.lenis;
      if (lenis) lenis.scrollTo(end, { immediate: true });
      else window.scrollTo(0, end);
    });
    return () => cancelAnimationFrame(frame);
  }, [previewMessages, ready, lenisRef, study]);

  useLayoutEffect(() => {
    const spacer = travel.current!;
    const scene = room.current!;
    const preview = pathname === "/lab/loops";
    const inRoom = preview || messages;
    const active = inRoom && (!reduced || (!!study?.device && window.matchMedia("(pointer: coarse)").matches));
    const detach = active ? stop.listen(preview ? undefined : journey.contact) : undefined;
    const release = active ? settleScroll(spacer, () => lenisRef.current?.lenis, stop.cameraReturning, reduced) : undefined;
    const arrive = () => {
      if (journey.contact) journey.contact.arrival = 0;
    };
    let stops = sceneStops(spacer);
    let anchor: "desk" | "cv" | undefined;
    const update = () => {
      if (anchor && Math.abs(window.scrollY - stops[anchor]) > 1 && sceneStops(spacer)[anchor] !== stops[anchor]) return;
      const y = active ? stop.read(arrive, lenisRef.current?.lenis) : window.scrollY;
      const { bio, desk, cv } = stops;
      anchor = Math.abs(y - desk) <= 1 ? "desk" : Math.abs(y - cv) <= 1 ? "cv" : undefined;
      const progress = y <= desk + 1 ? 0 : y >= cv - 1 ? 1 : (y - desk) / (cv - desk);
      journey.contact?.seek(progress);
      if (journey.contact && y < bio + (desk - bio) * CONFIG.workstation.BROWSER_REVEAL_START) {
        journey.contact.progress = 0;
        journey.contact.arrival = 1;
      }
      if (preview && progress === 1 && journey.contact) journey.contact.progress = 1;
      const holdingPhone = reduced && portraitDesk(innerWidth, innerHeight) && staticPhoneFrame((y - bio) / (desk - bio)) === CONFIG.mobile.PHONE.REST;
      const away = inRoom && (holdingPhone || contactTarget(progress, reduced) > .09);
      if (scene.inert !== away) scene.inert = away;
    };
    const measure = () => {
      const previous = stops;
      stops = sceneStops(spacer);
      if (active) stop.measure(stops.desk, stops.cv);
      if (previous.desk !== stops.desk || previous.cv !== stops.cv || previous.bio !== stops.bio) {
        const lenis = lenisRef.current?.lenis;
        const resize = activeTravel(lenis);
        const destination = phoneLock.current ? "cv" : deskLock.current ? "desk" : anchor;
        if (resize && !rootScrollLock.active) {
          resize(stops);
        } else if (destination) {
          deskLock.current?.update(stops.desk);
          phoneLock.current?.update(stops.cv);
          window.scrollTo({ top: stops[destination], behavior: "instant" });
          lenis?.resize();
        }
      }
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
  }, [pathname, reduced, journey, stop, lenisRef, messages, study?.device]);

  return <SceneJourneyContext value={value}>
    <div ref={room}>{children}</div>
    <dialog ref={journey.contact?.musicHost} data-music-host="" aria-label="Album player" className={music.host} />
    <div ref={travel} data-record-distance="" style={{ height: CONFIG.workstation.CONTACT_VH + "dvh" }} />
    {loopEnabled && <div data-loop-distance="" style={{ height: LOOP_VIEWPORTS * 100 + "dvh" }} />}
    {showCamera && journey.contact && <CameraPanel contact={journey.contact} />}
    {journey.contact && <ContactLinks contact={journey.contact} visit={visit} phoneLock={phoneLock} />}
  </SceneJourneyContext>;
}
