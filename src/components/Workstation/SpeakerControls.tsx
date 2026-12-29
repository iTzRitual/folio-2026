import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useMemo, useRef, type RefObject } from "react";
import type { Group } from "three";
import { CONFIG } from "@/config/constants";
import { sceneTargets } from "@/config/sceneHints";
import type { Journey } from "@/context/SceneJourneyContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { actionProjection } from "./actionProjection";
import { SceneAction } from "./SceneAction";

const origin = (): [number, number] => [0, 0];
const { VOLUME_STEP, VOLUME_TRAVEL } = CONFIG.workstation.VINYL;

type Props = {
  room: RefObject<Group | null>;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number }>;
  contact: NonNullable<Journey["contact"]>;
};

export function SpeakerControls({ room, framing, contact }: Props) {
  const passage = useFolioStudy()?.passage;
  const drag = useRef({ id: -1, y: 0, volume: 0, moved: false });
  const speakers = useMemo(() => (["leftSpeaker", "rightSpeaker"] as const).map(item => {
    let element: HTMLButtonElement | null = null;
    const shape = actionProjection(sceneTargets[item].names[0]);
    const wheel = (event: WheelEvent) => {
      const audio = contact.player.audio;
      if (!audio?.started || event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      const change = event.deltaMode ? Math.sign(event.deltaY)
        : Math.max(-1, Math.min(1, event.deltaY / CONFIG.workstation.VINYL.WHEEL_PIXELS));
      audio.volume -= change * VOLUME_STEP;
    };
    return {
      item, shape,
      get element() { return element; },
      attach(node: HTMLButtonElement | null) {
        element?.removeEventListener("wheel", wheel);
        element = node;
        element?.addEventListener("wheel", wheel, { passive: false });
      },
    };
  }), [contact]);

  useFrame(({ camera, size }) => {
    const scene = room.current;
    const lens = framing.current;
    const audio = contact.player.audio;
    const desk = !!audio?.started && !!scene?.visible && lens.active && !lens.focused && !lens.zoom && !rootScrollLock.active &&
      !isCaseStudyActive() && !passage?.motion.covered && contact.progress === 0;
    for (const { element: node, shape } of speakers) {
      if (scene && desk && node && audio) {
        shape.project(scene, camera, size.width, size.height);
        const action = (audio.paused ? "Start" : "Pause") + " · Vol " + Math.round(audio.volume * 100) + "% ↕";
        if (node.dataset.sceneAction !== action) {
          node.setAttribute("data-scene-action", action);
          node.setAttribute("aria-label", action);
        }
      }
      shape.place(node, desk);
    }
  }, .65);

  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[3, 3]}>
    {speakers.map(({ attach, item }) =>
      <SceneAction key={item} ref={attach} item={item} label="Speaker" hidden style={{ touchAction: "none" }}
        aria-keyshortcuts="ArrowDown ArrowUp" data-lenis-prevent=""
        onKeyDown={event => {
          const audio = contact.player.audio;
          if (!audio?.started || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          event.stopPropagation();
          audio.volume += event.key === "ArrowUp" ? VOLUME_STEP : -VOLUME_STEP;
        }}
        onPointerDown={event => {
          const audio = contact.player.audio;
          if (!audio?.started || !event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, y: event.clientY, volume: audio.volume, moved: false };
        }}
        onPointerMove={event => {
          const audio = contact.player.audio;
          const state = drag.current;
          if (!audio?.started || state.id !== event.pointerId || !event.currentTarget.hasPointerCapture(state.id)) return;
          const delta = state.y - event.clientY;
          if (!state.moved && Math.abs(delta) <= CONFIG.monitor.TAP_SLOP) return;
          state.moved = true;
          audio.volume = state.volume + delta / VOLUME_TRAVEL;
        }}
        onClick={event => {
          const audio = contact.player.audio;
          if (audio?.started && (!event.detail || !drag.current.moved)) audio.toggle();
        }} />)}
  </Html>;
}
