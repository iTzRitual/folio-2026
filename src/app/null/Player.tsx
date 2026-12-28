"use client";

import { useEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import type { GameSession, LabSession } from "@/games/null/api";
import styles from "./screen.module.css";

export function Player({ Panel }: { Panel?: ComponentType<{ game: LabSession; canvasRef: RefObject<HTMLCanvasElement | null> }> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<LabSession>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let session: GameSession | undefined;
    void import("@/games/null").then(({ createNullGame }) => {
      if (!live || !ref.current) return;
      if (Panel) {
        const lab = createNullGame(ref.current, { lab: true });
        setGame(lab);
        session = lab;
      } else session = createNullGame(ref.current);
      session.start();
    }).catch(() => {
      session?.destroy();
      if (live) setFailed(true);
    });
    return () => {
      live = false;
      session?.destroy();
    };
  }, [Panel]);

  return (
    <main className={styles.player} aria-label="NULL_">
      {Panel && <div className={styles.tools}>NULL_ / ISOLATED LAB SAVE</div>}
      <div className={styles.viewport}>
        <canvas ref={ref} aria-label="NULL_ terminal" />
        <noscript>NULL_ needs JavaScript and Canvas 2D to run.</noscript>
        {failed && <div role="alert" className={styles.error}>
          <p>Cannot start the terminal. Check your connection and Canvas 2D support.</p>
          <button type="button" onClick={() => location.reload()}>[ Reload ]</button>
        </div>}
      </div>
      {game && Panel && <Panel game={game} canvasRef={ref} />}
    </main>
  );
}
