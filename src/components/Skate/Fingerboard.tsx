import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { discovered } from "@/lib/sceneHints";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { acquireRootScrollLock, rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { skateAudio, type SkateAudio } from "@/lib/skate/audio";
import styles from "../Workstation/sceneAction.module.css";
import { SceneAction } from "../Workstation/SceneAction";
import { actionProjection } from "../Workstation/actionProjection";
import { loadSession } from "./loadSession";

const origin = (): [number, number] => [0, 0];
export type SkateFraming = RefObject<{ active: boolean; zoom: number; focused: boolean }>;
type Session = Awaited<ReturnType<typeof loadSession>>["Session"];

export function Fingerboard({ framing, portrait, supportY, lockRef }: {
  framing: SkateFraming; portrait: boolean; supportY: number;
  lockRef?: RefObject<RootScrollLockLease | null>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const anchor = useRef<Group>(null);
  const target = useMemo(() => actionProjection("Skateboard_Deck"), []);
  const [session, setSession] = useState<{ View: Session; audio?: SkateAudio; ready: () => void }>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const cleanup = useRef<() => void>(undefined);
  const passage = useFolioStudy()?.passage;

  useEffect(() => () => cleanup.current?.(), []);

  function close() {
    cleanup.current?.();
    setLoading(false);
    setSession(undefined);
  }

  async function launch() {
    if (cleanup.current || rootScrollLock.active || !framing.current.active) return;
    const pending = new AbortController();
    const timer = window.setTimeout(() => setLoading(true), 250);
    const stopLoading = () => {
      pending.abort();
      window.clearTimeout(timer);
    };
    window.addEventListener("keydown", event => {
      if (event.key === "Escape") close();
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
      lease.release();
    };
    cleanup.current = cancel;
    try {
      const { Session } = await loadSession();
      if (cleanup.current !== cancel) return;
      setFailed(false);
      setSession({ View: Session, audio, ready() {
        if (cleanup.current !== cancel) return;
        discovered.mark("deck");
        stopLoading();
        setLoading(false);
      } });
    } catch {
      if (cleanup.current !== cancel) return;
      close();
      setFailed(true);
    }
  }

  useFrame(({ camera, size }) => {
    const lens = framing.current;
    const room = anchor.current?.parent;
    const enabled = !!room && lens.active && !lens.focused && !lens.zoom && !rootScrollLock.active && !isCaseStudyActive();
    if (enabled) target.project(room, camera, size.width, size.height);
    target.place(button.current, enabled);
    if (enabled && passage?.motion.enterRide()) void launch();
  }, .65);

  return <group name="Fingerboard" position-y={supportY} ref={anchor}>
    <Html calculatePosition={origin} onOcclude={() => {}} wrapperClass="workstation-control-overlay" zIndexRange={[4, 4]}>
      <SceneAction ref={button} item="deck" label={failed ? "Retry fingerboard" : "Ride fingerboard"} hidden
        onPointerEnter={() => void loadSession().catch(() => {})} onClick={launch} />
      {loading && <button className={styles.back} type="button" onClick={close}>Loading park · Cancel</button>}
    </Html>
    {session && <session.View ready={session.ready} audio={session.audio} portrait={portrait} close={close} />}
  </group>;
}
