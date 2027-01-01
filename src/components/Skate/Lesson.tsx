import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import action from "@/components/Workstation/action.module.css";
import { SKATE_LESSON } from "@/config/skateLesson";
import { describeGesture, type Device } from "@/lib/skate/guide";
import type { SkateLesson } from "@/lib/skate/lesson";
import type { SkateSession } from "@/lib/skate/session";
import { Stroke } from "./ComboPreview";
import { MouseButton, RideKey } from "./RideKeys";
import styles from "./lesson.module.css";

const { demo, rounds } = SKATE_LESSON;
type Props = { run: SkateSession; lesson: SkateLesson; device: Device };

function Instructions({ lesson, device }: Pick<Props, "lesson" | "device">) {
  const { current: { move }, waitingForFlip, phase } = lesson;
  const keyboard = device === "keyboard", pad = device === "pad";
  if (waitingForFlip && keyboard) return <div className={styles.instructions}>
    Tap <RideKey>J</RideKey> now
  </div>;
  return <div className={styles.instructions}>
    {keyboard && <>
      {move === "ollie" ? <>Tap <RideKey>K</RideKey></> : <>
        Hold <RideKey>K</RideKey> tap <RideKey>J</RideKey> release <RideKey>K</RideKey>
      </>}
      <span className={styles.or}>or</span>
      <MouseButton />
    </>}
    {pad && <RideKey pad>RS</RideKey>}
    <span aria-hidden="true">{describeGesture(move, pad, false)}</span>
    <Stroke gesture={move} device={device} replay={phase === "watch"} />
  </div>;
}

export function Lesson({ run, lesson, device }: Props) {
  const overlay = useRef<HTMLDivElement>(null);
  const { round, phase, current } = lesson;
  const pad = device === "pad", touch = device === "touch";
  const retry = phase === "retry";
  const prompt = phase === "watch" ? "My turn" : retry ? "Try again" : phase === "try" ? "Your turn" : phase === "next" ? "Landed" : "";
  const show = run.started && !!prompt;

  useLayoutEffect(() => {
    const node = overlay.current!;
    let exposure = -1, shutter = -1;
    const paint = (active: SkateLesson) => {
      const t = active.elapsed - demo.lead;
      const pressing = active.phase === "watch" && t >= 0 && t < demo.hold;
      const beat = pressing ? (t > demo.hold / 2 ? "flip" : "pop") : "";
      if (node.dataset.beat !== beat) node.dataset.beat = beat;
      if (exposure !== active.exposure) {
        exposure = active.exposure;
        node.style.setProperty("--exposure", String(exposure));
      }
      if (shutter !== active.shutter) {
        shutter = active.shutter;
        node.style.setProperty("--shutter", String(shutter));
      }
    };
    paint(lesson);
    return run.onLessonFrame(paint);
  }, [lesson, run]);

  return <>
    <div className={styles.lesson} ref={overlay} data-lesson={current.move} data-phase={phase}>
      <div className={styles.photo} aria-hidden={phase !== "photo"}>
        {rounds.map(shot => <Image key={shot.move} src={shot.photo} alt={shot.alt} unoptimized loading="eager"
          width={shot.width} height={shot.height} hidden={shot !== current} />)}
        <div className={styles.caption}>
          <span>Kłodzko, Poland</span>
          <strong>{current.caption}</strong>
        </div>
      </div>
      <div id="skate-lesson" className={styles.cue} role="status" aria-atomic="true" data-visible={show || undefined}>
        <div className={styles.heading}>
          <span>0{round + 1} / 0{rounds.length}</span>
          <strong>{current.title}</strong>
          <span>{prompt}</span>
        </div>
        {show && phase !== "next" && <Instructions key={run.resets} lesson={lesson} device={device} />}
        {phase === "next" && <span>{round ? "The park is yours." : "Next up · Kickflip"}</span>}
      </div>
      <div className={styles.shutter} />
    </div>
    <div className={styles.actions}>
      <button type="button" className={action.action} onClick={run.replayLesson} aria-keyshortcuts="R" aria-label="Replay demonstration">
        <span className={action.bracket}>{!touch && <RideKey pad={pad}>{pad ? "View" : "R"}</RideKey>}Replay</span>
      </button>
      <button type="button" className={action.action} onClick={run.skipLesson} aria-keyshortcuts="B" aria-label="Skip tutorial">
        <span className={action.bracket}>{!touch && <RideKey pad={pad}>{pad ? "B / ○" : "B"}</RideKey>}Skip</span>
      </button>
    </div>
  </>;
}
