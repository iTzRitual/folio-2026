import { useFrame, useThree } from "@react-three/fiber";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { Group, Object3D } from "three";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import type { CRTDisplayHandle } from "../CRTDisplay";
import { crtBounce } from "./crtLight";
import { createSunshaft } from "./sunshaft";
import { finishStudio } from "./studioSurfaces";

type Surfaces = ReturnType<typeof finishStudio>;
const StudioMaterials = createContext<RefObject<Surfaces | null> | null>(null);

export function useStudioSubject(subject: Object3D | RefObject<Object3D | null>) {
  const surfaces = useContext(StudioMaterials);
  useLayoutEffect(() => {
    const root = "current" in subject ? subject.current : subject;
    if (root) return surfaces?.current?.add(root);
  }, [surfaces, subject]);
}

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
  const surfaces = useRef<Surfaces | null>(null);
  const sun = useRef<ReturnType<typeof createSunshaft>>(undefined);
  const bounce = useMemo(() => crtBounce(deskY), [deskY]);
  useLayoutEffect(() => {
    const root = room.current;
    if (!root) return;
    const beam = createSunshaft(gl, root, portrait);
    sun.current = beam;
    const finishes = finishStudio(root, shader => {
      bounce.apply(shader);
      beam?.apply(shader);
    });
    surfaces.current = finishes;
    return () => {
      sun.current = undefined;
      surfaces.current = null;
      finishes.dispose();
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
  return <StudioMaterials value={surfaces}><group ref={room}>{children}</group></StudioMaterials>;
}
