import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { discovered } from "@/lib/sceneHints";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { acquireRootScrollLock, rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { skateShortcut } from "@/lib/skate/keyboard";
import { skateAudio, type SkateAudio } from "@/lib/skate/audio";
import action from "../Workstation/action.module.css";
import styles from "./skate.module.css";
import { SceneAction } from "../Workstation/SceneAction";
import { actionProjection } from "../Workstation/actionProjection";
import { loadSession } from "./loadSession";

const origin = (): [number, number] => [0, 0];
export type SkateFraming = RefObject<{ active: boolean; zoom: number; focused: boolean; ride?: (keyboard: boolean) => void }>;
type Session = Awaited<ReturnType<typeof loadSession>>["Session"];

function registerGame(lens: SkateFraming["current"], launch: (keyboard: boolean) => void) {
  lens.ride = launch;
  return () => { delete lens.ride; };
}

export function Fingerboard({ framing, portrait, supportY, lockRef }: {
  framing: SkateFraming; portrait: boolean; supportY: number;
  lockRef?: RefObject<RootScrollLockLease | null>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const anchor = useRef<Group>(null);
  const target = useMemo(() => actionProjection("Skateboard_Deck"), []);
  const [session, setSession] = useState<{ View: Session; keyboard: boolean; audio?: SkateAudio; ready: () => void }>();
  const [loading, setLoading] = useState<"keyboard" | "pointer">();
  const [failed, setFailed] = useState(false);
  const cleanup = useRef<() => void>(undefined);
  const passage = useFolioStudy()?.passage;

  useEffect(() => () => cleanup.current?.(), []);

  function close() {
    cleanup.current?.();
    setLoading(undefined);
    setSession(undefined);
  }

  async function launch(keyboard = false) {
    if (cleanup.current || rootScrollLock.active || !framing.current.active) return;
    returnFocus.current = false;
    const pending = new AbortController();
    const timer = window.setTimeout(() => setLoading(keyboard ? "keyboard" : "pointer"), 250);
    const stopLoading = () => {
      pending.abort();
      window.clearTimeout(timer);
    };
    window.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.repeat || !skateShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }, { signal: pending.signal });
    const lease = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
    if (lockRef) lockRef.current = lease;
    let audio: SkateAudio | undefined;
    try { audio = skateAudio(); } catch {}
    const cancel = () => {
      stopLoading();
      cleanup.current = undefined;
      audio?.close();
      if (lockRef?.current === lease) lockRef.current = null;
      returnFocus.current = keyboard;
      lease.release();
    };
    cleanup.current = cancel;
    try {
      const { Session } = await loadSession();
      if (cleanup.current !== cancel) return;
      setFailed(false);
      setSession({ View: Session, keyboard, audio, ready() {
        if (cleanup.current !== cancel) return;
        discovered.mark("deck");
        stopLoading();
        setLoading(undefined);
      } });
    } catch {
      if (cleanup.current !== cancel) return;
      close();
      setFailed(true);
    }
  }

  useLayoutEffect(() => registerGame(framing.current, launch));

  useFrame(({ camera, size }) => {
    const lens = framing.current;
    const room = anchor.current?.parent;
    const enabled = !!room && lens.active && !lens.focused && !lens.zoom && !rootScrollLock.active && !isCaseStudyActive();
    if (enabled) target.project(room, camera, size.width, size.height);
    target.place(button.current, enabled);
    if (returnFocus.current && !session && !loading && button.current && !button.current.hidden) {
      returnFocus.current = false;
      if (document.activeElement === document.body) button.current.focus({ preventScroll: true });
    }
    if (enabled && passage?.motion.enterRide()) void launch();
  }, .65);

  return <group name="Fingerboard" position-y={supportY} ref={anchor}>
    <Html calculatePosition={origin} onOcclude={() => {}} wrapperClass="workstation-control-overlay" zIndexRange={[4, 4]}>
      <SceneAction ref={button} item="deck" aria-haspopup="dialog" label={failed ? "Retry fingerboard" : "Ride fingerboard"} hidden
        onPointerEnter={() => void loadSession().catch(() => {})} onClick={event => void launch(!event.detail)} />
      {loading && <button className={`${styles.loading} ${action.action}`} type="button" autoFocus={loading === "keyboard"} onClick={close}>
        <span className={action.bracket}>Loading park · Cancel</span>
      </button>}
    </Html>
    {session && <session.View ready={session.ready} keyboard={session.keyboard} audio={session.audio} portrait={portrait} close={close} />}
  </group>;
}
