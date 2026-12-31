import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Group } from "three";
import { CONFIG } from "@/config/constants";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { discovered } from "@/lib/sceneHints";
import { acquireRootScrollLock, rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { actionProjection, projectParts } from "../Workstation/actionProjection";
import { SceneAction } from "../Workstation/SceneAction";
import { sceneStops } from "../RecordContact/settleScroll";
import { useSelection } from "../RecordContact/useSelection";
import { Direction } from "../Wayfinding/Direction";
import styles from "../Wayfinding/wayfinding.module.css";
import { appleAlbum, catalogue, edition, featuredRecord, inFront, kineticEdition } from "./catalogue";
import { Journey } from "./journey";
import { DeckPlayer, type DeckView } from "./DeckPlayer";
import { Lightbox } from "./Lightbox";
import type { stage } from "./theatre";
import type { stage as studioStage } from "./roomStage";

const origin = (): [number, number] => [0, 0];
const prepare = (name: string) => name === "d" || name === "e" ? import("./roomStage") : import("./theatre");
type View = ReturnType<typeof stage> | ReturnType<typeof studioStage>;
type Reservation = { session: Journey; view?: View; until: number };

function playerReturnTarget(opener: HTMLButtonElement | null) {
  const available = (button: HTMLButtonElement) =>
    button.isConnected && !button.disabled && !button.closest("[hidden],[inert]") && button.getClientRects().length > 0;
  if (opener && available(opener)) return opener;
  return Array.from(document.querySelectorAll<HTMLButtonElement>([
    "[data-cabinet-platter]", '[data-scene-item="player"]', '[data-scene-item="record"]',
    "[data-shelf-link]", 'button[aria-label="Back to desk"]',
  ].join(","))).find(available);
}

function anchorDesk(lease?: RefObject<RootScrollLockLease | null>) {
  const lock = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
  if (lease) lease.current = lock;
  return () => {
    if (lease?.current === lock) lease.current = null;
    lock.release();
  };
}

type Props = {
  room: RefObject<Group | null>;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number }>;
  portrait: boolean;
  gaming: { readonly session: unknown };
};

export function RecordCollection({ room, framing, portrait, gaming }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const passage = useFolioStudy()?.passage;
  const frame = useContext(SceneJourneyContext);
  const deskLock = frame?.deskLock;
  const cabinet = frame?.contact?.cabinet;
  const player = frame?.contact?.player;
  const host = frame?.contact?.musicHost;
  const { revealProgressRef, loopProgressRef } = useHeroTransition();
  const front = useRef<HTMLButtonElement>(null);
  const featured = catalogue[useSelection()?.index ?? featuredRecord];
  const [rack] = useState(() => projectParts(catalogue.map(album => album.title), "minX"));
  const atRest = () => framing.current.active || cabinet?.ready;
  const reduced = usePrefersReducedMotion();
  const [sleeve] = useState(() => actionProjection("RecordSleeve"));
  const [album, setAlbum] = useState<number>();
  const [compact, setCompact] = useState(false);
  const [place, setPlace] = useState<DeckView>("cabinet");
  const pending = useRef<{ keyboard: boolean } | null>(null);
  const restore = useRef<"object" | "player" | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const closePlayer = useCallback((keyboard = false) => {
    if (keyboard) {
      const target = host?.current?.matches(":modal") ? host.current : playerReturnTarget(opener.current);
      target?.focus({ preventScroll: true });
    }
    opener.current = null;
    restore.current = null;
    setAlbum(undefined);
    player?.setPlaying(false);
  }, [host, player]);
  const [session, setSession] = useState<Journey | null>(null);
  const current = useRef<View | null>(null);
  const visited = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const gl = useThree(state => state.gl);

  const reserved = useRef<Reservation | null>(null);
  const dwell = useRef(0);
  const hoverAt = useRef(0);

  function releaseStock() {
    const held = reserved.current;
    reserved.current = null;
    held?.view?.dispose();
  }

  function prefetch() {
    const networking = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (networking.connection?.saveData || document.hidden || session || reserved.current || restore.current || !button.current ||
      button.current.hidden || !atRest()) return;
    const variant = edition();
    const kinetic = kineticEdition();
    const load = prepare(variant);
    if (variant !== "d" && variant !== "e") {
      void load.catch(() => undefined);
      return;
    }
    const source = { x: .5, y: .5, height: 0, width: 0, portrait };
    const held: Reservation = {
      session: new Journey(variant,source,reduced,false,frame?.contact?.player,kinetic),
      until: performance.now() + CONFIG.workstation.VINYL.PREVIEW_RETAIN_MS,
    };
    reserved.current = held;
    void load.then(module => {
      if (reserved.current === held) held.view = module.stage(gl,held.session);
    }).catch(() => { if (reserved.current === held) releaseStock(); });
  }

  const previewStock = useEffectEvent(prefetch);
  useEffect(() => {
    const onVisibilityChange = () => { if (document.hidden) releaseStock(); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      releaseStock();
    };
  }, [gl]);

  function show(el: HTMLButtonElement, keyboard: boolean, requested?: string | null) {
    if (rootScrollLock.active || !atRest() || session || el.hidden) return;
    opener.current = el;
    const r = el.getBoundingClientRect();
    const source = {
      x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight,
      height: r.height / window.innerHeight, width: r.width / window.innerWidth, portrait, cabinet: !!cabinet?.ready,
    };
    const candidate = reserved.current?.session;
    if (candidate && (candidate.original !== (player ? player.current()?.index ?? featuredRecord : 0) || candidate.deck !== player ||
      candidate.kinetic !== kineticEdition() || candidate.edition !== edition())) releaseStock();
    const opened = reserved.current?.session ?? new Journey(edition(), source, reduced, keyboard, player, kineticEdition());
    if (opened === candidate) opened.enter(source, keyboard);
    if (visited.current || requested) opened.skipHint();
    visited.current = true;
    if (el === button.current) discovered.mark("sleeve");
    dwell.current = Infinity;
    if (requested) opened.startAt(requested,true);
    setSession(opened);
  }

  useLayoutEffect(() => {
    player?.setPanelExpanded(album !== undefined && !compact);
  }, [player, album, compact]);

  const fromDeck = useEffectEvent((source: HTMLButtonElement, keyboard: boolean) => {
    if (!player || session || rootScrollLock.active) return;
    if (player.hasAlbum) {
      opener.current = source;
      if (album !== undefined && !compact) {
        restore.current = null;
        setCompact(true);
        return;
      }
      restore.current = keyboard ? "player" : null;
      if (album === undefined) player.setPlaying(!reduced);
      setAlbum(player.current()?.index ?? featuredRecord);
      setCompact(false);
      return;
    }
    if (atRest()) return show(source, keyboard);
    if (frame?.contact?.progress === 1) {
      pending.current = { keyboard };
      frame.visit?.("desk");
    }
  });
  useEffect(() => {
    if (!player?.library) return;
    const unbind = player.bindLibrary((source, keyboard) => fromDeck(source, keyboard));
    const clear = () => { pending.current = null; };
    window.addEventListener("wheel", clear, { passive: true });
    window.addEventListener("pointerdown", clear);
    return () => {
      unbind();
      window.removeEventListener("wheel", clear);
      window.removeEventListener("pointerdown", clear);
    };
  }, [player]);

  const preview = useEffectEvent((el: HTMLButtonElement) =>
    show(el, false, new URLSearchParams(location.search).get("record")));
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" && process.env.NEXT_PUBLIC_FOLIO_STUDIES !== "1") return;
    const start = new URLSearchParams(location.search).get("start");
    if (start !== "desk" && start !== "vinyl" && start !== "cabinet") return;
    const controller = new AbortController();
    const { signal } = controller;
    const until = performance.now() + 60000;
    let present = 0;
    let moved = false;
    let frame = 0;
    const cancel = () => controller.abort();
    for (const key of ["pointerdown", "wheel", "keydown"]) {
      window.addEventListener(key, cancel, { signal, passive: true });
    }
    function seek(time: number) {
      if (signal.aborted || time > until) return cancel();
      if (!moved) {
        const spacer = document.querySelector<HTMLElement>("[data-record-distance]");
        const stops = spacer && sceneStops(spacer);
        if (stops && document.querySelector('.js-only-app[data-renderer-status="ready"]') && !document.querySelector("[data-loader-count]")) {
          window.scrollTo({ top: stops.desk, behavior: "instant" });
          if (start === "desk") return cancel();
          moved = true;
        }
      } else if (button.current && !button.current.hidden) {
        if (start === "cabinet") {
          cabinet?.approach(true);
          return cancel();
        }
        if (!present) {
          previewStock();
          present = time;
        }
        if (time - present >= 550) {
          preview(button.current);
          return cancel();
        }
      }
      frame = requestAnimationFrame(seek);
    }
    frame = requestAnimationFrame(seek);
    return () => {
      cancel();
      cancelAnimationFrame(frame);
    };
  }, [cabinet]);

  useFrame(({ size, camera }) => {
    const lens = framing.current;
    const scene = room.current;
    const inStudio = revealProgressRef.current >= CONFIG.workstation.BROWSER_REVEAL_START &&
      !loopProgressRef.current && !isCaseStudyActive();
    const skate = album !== undefined && host?.current?.matches(":modal");
    if (session?.changing) cabinet?.approach(true);
    const view = skate ? "skate" : lens.focused || gaming.session ? "crt" : frame?.contact?.progress ? "cv"
      : cabinet?.wanted ? "cabinet" : "desk";
    if (place !== view) {
      setPlace(view);
      if (album !== undefined && !session?.changing) setCompact(true);
    }
    if (session?.changing) {
      if (album !== session.selected && appleAlbum(session.selected)) setAlbum(session.selected);
    } else if (album !== undefined && !inStudio && !gaming.session && !skate) closePlayer();
    const desk = !!scene?.visible && atRest() && !lens.focused && !lens.zoom && !rootScrollLock.active &&
      !isCaseStudyActive() && !passage?.motion.covered;
    const flat = portrait && !cabinet?.ready;
    const projected = !flat && scene && (desk || session?.returning)
      && sleeve.project(scene, camera, size.width, size.height);
    const rackButton = front.current;
    const cabinetView = !!cabinet?.ready;
    const openFront = !!desk && !flat && !!scene && !!rackButton && rack.project(scene, camera, size.width, size.height) &&
      (cabinetView || (rack.anchor.x + rack.anchor.width * .5) * size.width >= 44);
    if (openFront) {
      if (rackButton.hasAttribute("data-desk-rack") !== !cabinetView) rackButton.toggleAttribute("data-desk-rack", !cabinetView);
      const { width, height } = rack.anchor;
      const inverse = 100 / (width * size.width) + " " + 100 / (height * size.height);
      if (rackButton.style.getPropertyValue("--inverse") !== inverse) rackButton.style.setProperty("--inverse", inverse);
    }
    rack.place(rackButton, openFront);
    if (session?.returning) {
      inFront.delete(gl);
      if (projected) Object.assign(session.source, sleeve.anchor, { portrait });
    }
    const node = button.current;
    if (node) {
      if (node.hasAttribute("data-side-cover") !== !!cabinet?.ready) node.toggleAttribute("data-side-cover", !!cabinet?.ready);
      const { x, width } = sleeve.anchor;
      const link = flat || !projected || (x + width / 2) * size.width < 44;
      const label = link ? "View my vinyl collection" : "View album · " + featured.title;
      if (node.dataset.sceneAction !== label) {
        node.dataset.sceneAction = label;
        node.setAttribute("aria-label", label);
      }
      if (desk && (link ? !node.hasAttribute("data-shelf-link") : !node.dataset.sceneItem)) {
        node.toggleAttribute("data-shelf-link", link);
        if (link) delete node.dataset.sceneItem;
        else node.dataset.sceneItem = "sleeve";
      }
      if (desk && link) {
        if (node.hidden) node.hidden = false;
      } else sleeve.place(node, !!desk);
    }
    if (pending.current && desk && node && !node.hidden && !session) {
      const { keyboard } = pending.current;
      pending.current = null;
      show(node, keyboard);
    }
    if (!session) {
      const now = performance.now();
      const hold = reserved.current;
      if (!desk || button.current?.hidden) {
        hoverAt.current = 0;
        if (!scene?.visible || !atRest() || lens.focused || lens.zoom) dwell.current = 0;
        if (hold) releaseStock();
      } else if (hold) {
        if (now > hold.until) releaseStock();
        else if (scene && hold.view && "warm" in hold.view) hold.view.warm(scene);
      } else if (hoverAt.current && now - hoverAt.current >= CONFIG.workstation.VINYL.POINTER_PREPARE_MS) {
        hoverAt.current = Infinity;
        prefetch();
      } else if (portrait) {
        if (!dwell.current) dwell.current = now;
        else if (now - dwell.current >= CONFIG.workstation.VINYL.TOUCH_PREPARE_MS) {
          dwell.current = Infinity;
          prefetch();
        }
      }
    }
    if (!session && restore.current === "player" && !rootScrollLock.active) {
      const toggle = host?.current?.querySelector<HTMLButtonElement>('[aria-controls="deck-album"]');
      toggle?.focus({ preventScroll: true });
      if (toggle && document.activeElement === toggle) restore.current = null;
    } else if (!session && desk && restore.current === "object" && button.current && !button.current.hidden) {
      const target = playerReturnTarget(opener.current) ?? button.current;
      target.focus({ preventScroll: true });
      if (document.activeElement === target) {
        restore.current = null;
        opener.current = null;
      }
    }
  }, .68);

  useFrame(({ camera }, delta) => {
    const view = current.current;
    if (!view || !("shoot" in view) || !session?.active || !dialog.current?.open || !room.current) return;
    session.motionPreference(reduced);
    view.shoot(camera, room.current, delta);
  }, .693);

  useFrame((_, delta) => {
    if (!session || !session.active || !dialog.current?.open) return;
    session.motionPreference(reduced);
    const view = current.current;
    if (view) view.draw(delta);

    if (session.closing) {
      inFront.delete(gl);
      restore.current = session.keyboard ? "object" : null;
      session.end();
      if (session.changing) {
        const linked = Boolean(appleAlbum(session.selected));
        if (linked && session.keyboard) restore.current = "player";
        session.deck?.setAlbum(linked);
        if (!session.deck?.audio) session.deck?.setPlaying(!session.reduced);
        setAlbum(linked ? session.selected : undefined);
        setCompact(false);
      }
      setSession(null);
      return;
    }
    const panel = dialog.current;
    if (session.room) {
      session.controls.apply(panel);
      const ink = session.captionOpacity.toFixed(3);
      if (panel.style.getPropertyValue("--caption") !== ink) panel.style.setProperty("--caption", ink);
    }
    const phase = session.returning ? "out" : !session.opened ? "wait" : session.opened === 1 ? "open" : "in";
    if (panel.dataset.phase !== phase) panel.dataset.phase = phase;
    if (panel.hasAttribute("data-zoom") !== session.inspecting) {
      if (!session.inspecting && document.activeElement?.hasAttribute("data-detail-control")) panel.focus({ preventScroll: true });
      panel.toggleAttribute("data-zoom", session.inspecting);
    }
    if (panel.hasAttribute("data-grab") !== session.dragged) panel.toggleAttribute("data-grab", session.dragged);
    if (panel.hasAttribute("data-hot") !== (session.hovering >= 0)) panel.toggleAttribute("data-hot", session.hovering >= 0);
    if (panel.hasAttribute("data-flipped") !== session.reversed) panel.toggleAttribute("data-flipped", session.reversed);
    const onDisc = session.disc === session.selected && session.hovering === session.selected;
    if (panel.hasAttribute("data-disc") !== onDisc) panel.toggleAttribute("data-disc", onDisc);
    const enlarge = session.hovering === session.selected || session.edition === "c";
    if (panel.hasAttribute("data-enlarge") !== enlarge) panel.toggleAttribute("data-enlarge", enlarge);
  }, 3);

  useEffect(() => {
    if (!session) return;
    let live = true;
    const release = anchorDesk(deskLock);
    const hold = reserved.current;
    reserved.current = null;
    if (hold?.session === session && hold.view) current.current = hold.view;
    else {
      hold?.view?.dispose();
      prepare(session.edition).then(module => {
        if (live && session.active) current.current = module.stage(gl, session);
      }).catch(() => { if (live) session.leave(); });
    }
    return () => {
      live = false;
      current.current?.dispose();
      current.current = null;
      release();
    };
  }, [session, gl, deskLock]);

  return <>
    <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[4, 4]}>
      {createPortal(<SceneAction ref={button} className={styles.sleeve} label="View my vinyl collection"
        hidden aria-haspopup="dialog" onFocus={prefetch}
        onPointerMove={event => {
          if (event.pointerType !== "touch" && !hoverAt.current) hoverAt.current = performance.now();
        }}
        onPointerLeave={() => { hoverAt.current = 0; }}
        onClick={event => show(event.currentTarget, !event.detail || event.currentTarget.matches(":focus-visible"),
          event.currentTarget.hasAttribute("data-shelf-link") ? null : featured.id)}>
        <Direction label="Vinyl collection" />
      </SceneAction>, document.body)}
      {createPortal(<SceneAction ref={front} hidden label="View vinyl collection" item="rack" data-cabinet-rack=""
        className={styles.object} aria-haspopup="dialog" onFocus={prefetch}
        onClick={event => show(event.currentTarget, !event.detail)}>
        <span data-focus-anchor="" aria-hidden="true">[ VINYL<span> COLLECTION</span> ]</span>
      </SceneAction>, document.body)}
      {session && createPortal(<Lightbox state={session} view={current} dialog={dialog} />, document.body)}
      {album !== undefined && player && host?.current && createPortal(
        <DeckPlayer key={album} index={album} cueing={!!session?.changing} player={player} host={host.current} place={place}
          compact={compact} setCompact={setCompact} close={closePlayer} />, host.current)}
    </Html>
  </>;
}
