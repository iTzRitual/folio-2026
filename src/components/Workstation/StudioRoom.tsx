import { useFrame, useThree } from "@react-three/fiber";
import { useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { Group } from "three";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import type { CRTDisplayHandle } from "../CRTDisplay";
import { crtBounce } from "./crtLight";
import { createSunshaft } from "./sunshaft";
import { finishStudio } from "./studioSurfaces";

type Props = {
  room: RefObject<Group | null>;
  screen: RefObject<CRTDisplayHandle | null>;
  portrait: boolean;
  deskY: number;
  children: ReactNode;
};

export function StudioRoom({ room, screen, portrait, deskY, children }: Props) {
  const { workstation, lighting } = useDebugSettings();
  const journey = useContext(SceneJourneyContext);
  const gl = useThree(state => state.gl);
  const sun = useRef<ReturnType<typeof createSunshaft>>(undefined);
  const bounce = useMemo(() => crtBounce(deskY), [deskY]);
  useLayoutEffect(() => {
    const root = room.current;
    if (!root) return;
    const beam = createSunshaft(gl, root, portrait);
    sun.current = beam;
    const restore = finishStudio(root, shader => {
      bounce.apply(shader);
      beam?.apply(shader);
    });
    return () => {
      sun.current = undefined;
      restore();
      beam?.dispose();
    };
  }, [gl, room, portrait, workstation, lighting.mode, lighting.sky, bounce]);
  useFrame(({ camera: mainCamera }) => {
    const root = room.current;
    const texture = screen.current?.light;
    const exit = journey?.contact?.exitView;
    if (!root || (!root.parent?.visible && !exit) || !texture) return;
    const camera = exit?.camera ?? mainCamera;
    sun.current?.update(camera, lighting, workstation.windowPosition.y);
    const monitor = root.getObjectByName("CRTMonitor");
    if (monitor) bounce.update(camera, root, monitor.scale.x, texture, lighting.mode);
  }, .8);
  return <group ref={room}>{children}</group>;
}
