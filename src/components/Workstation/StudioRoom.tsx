import { useFrame, useThree } from "@react-three/fiber";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { Camera, Group, Object3D } from "three";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import type { CRTDisplayHandle } from "../CRTDisplay";
import { crtBounce } from "./crtLight";
import { createSunshaft, sunshaftUniforms } from "./sunshaft";
import { scheduleWork, warmWorkstation } from "./prepareWorkstation";
import { finishStudio } from "./studioSurfaces";

type Surfaces = ReturnType<typeof finishStudio>;
export const StudioPreparation = createContext<{ pending: Set<Object3D>; fail(error: unknown): void } | null>(null);
const StudioMaterials = createContext<RefObject<Surfaces | null> | null>(null);
const StudioScreen = createContext<RefObject<CRTDisplayHandle | null> | null>(null);
export const StudioLighting = createContext<ReturnType<typeof sunshaftUniforms> | null>(null);

export function useStudioScreen() {
  return useContext(StudioScreen);
}

export function useStudioSubject(subject: Object3D | RefObject<Object3D | null>, warmup: "auto" | "manual" = "auto") {
  const surfaces = useContext(StudioMaterials);
  const preparation = useContext(StudioPreparation);
  const getScene = useThree(state => state.get);
  useLayoutEffect(() => {
    const model = "current" in subject ? subject.current : subject;
    if (!model || (!surfaces && !preparation)) return;
    const release = surfaces?.current?.add(model);
    if (warmup === "manual") return release;
    const complete = () => { preparation?.pending.delete(model); };
    preparation?.pending.add(model);
    let cancel = scheduleWork(() => {
      const room = surfaces?.current?.room ?? null;
      const { gl, camera, scene } = getScene();
      const view = camera.clone();
      view.layers.mask = model.layers.mask;
      cancel = warmWorkstation({ gl, camera: view, world: scene, surface: room, subject: model, complete, fail: preparation?.fail });
    });
    return () => {
      cancel();
      complete();
      release?.();
    };
  }, [surfaces, subject, getScene, warmup, preparation]);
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
  const passage = useFolioStudy()?.passage;
  const journey = useContext(SceneJourneyContext);
  const gl = useThree(state => state.gl);
  const surfaces = useRef<Surfaces | null>(null);
  const sun = useRef<ReturnType<typeof createSunshaft>>(undefined);
  const sunlight = useMemo(() => sunshaftUniforms(), []);
  const bounce = useMemo(() => crtBounce(deskY), [deskY]);
  useLayoutEffect(() => {
    const root = room.current;
    if (!root) return;
    const beam = createSunshaft(gl, root, portrait, sunlight);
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
  }, [gl, room, portrait, workstation, lighting.mode, lighting.sky, bounce, sunlight]);
  function lightView(camera: Camera, chase = false) {
    const root = room.current;
    const texture = screen.current?.light;
    const exit = journey?.contact?.exitView;
    if (!root || (!root.parent?.visible && !exit) || !texture) return;
    sun.current?.update(camera, lighting, workstation.windowPosition.y, chase);
    const monitor = root.getObjectByName("CRTMonitor");
    if (monitor) bounce.update(camera, root, monitor.scale.x, texture, lighting.mode);
  }
  useLayoutEffect(() => passage?.lighting(lightView, room.current));
  useFrame(({ size }) => {
    if (passage && !portrait && screen.current && !room.current?.parent?.visible) {
      passage.wallpaper(screen.current.desktopScene, size);
    }
    const feed = screen.current?.cameraFeed;
    if (feed?.dirty) lightView(feed.camera, true);
  }, .7);
  useFrame(({ camera }) => {
    passage?.restore();
    lightView(journey?.contact?.exitView?.camera ?? camera);
  }, .8);
  return <StudioMaterials value={surfaces}>
    <StudioScreen value={screen}>
      <StudioLighting value={sunlight}><group ref={room}>{children}</group></StudioLighting>
    </StudioScreen>
  </StudioMaterials>;
}
