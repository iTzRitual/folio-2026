import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, type ReactNode, type RefObject } from "react";
import type { Group } from "three";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import type { CRTDisplayHandle } from "../CRTDisplay";
import { crtBounce } from "./crtLight";
import { finishStudio } from "./studioSurfaces";

type Props = {
  room: RefObject<Group | null>;
  screen: RefObject<CRTDisplayHandle | null>;
  portrait: boolean;
  children: ReactNode;
};

export function StudioRoom({ room, screen, portrait, children }: Props) {
  const { workstation, lighting } = useDebugSettings();
  const bounce = useMemo(() => crtBounce(), []);
  useLayoutEffect(() => {
    if (room.current) return finishStudio(room.current, bounce.apply);
  }, [room, portrait, workstation, bounce]);
  useFrame(({ camera }) => {
    const root = room.current;
    const texture = screen.current?.light;
    if (!root?.parent?.visible || !texture) return;
    const monitor = root.getObjectByName("CRTMonitor");
    if (monitor) bounce.update(camera, root, monitor.scale.x, texture, lighting.mode);
  }, .8);
  return <group ref={room}>{children}</group>;
}
