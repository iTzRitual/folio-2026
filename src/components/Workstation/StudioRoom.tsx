import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import type { Group } from "three";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { finishStudio } from "./studioSurfaces";

type Props = { room: RefObject<Group | null>; portrait: boolean; children: ReactNode };

export function StudioRoom({ room, portrait, children }: Props) {
  const { workstation } = useDebugSettings();
  useLayoutEffect(() => {
    if (room.current) return finishStudio(room.current);
  }, [room, portrait, workstation]);
  return <group ref={room}>{children}</group>;
}
