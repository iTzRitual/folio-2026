"use client";

import { useThree } from "@react-three/fiber";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Box3, Group, Light, Matrix4, Mesh, Uniform, Vector2, Vector3, Vector4, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { studioSky, type DebugSettings } from "@/config/debugSettings";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { bakeWorkstationShadows, type ShadowSurface } from "@/lib/workstationShadow";
import { tabletFactor } from "@/lib/workstationFrame";
import { StudioLighting } from "./Workstation/StudioRoom";

const w = CONFIG.workstation;
export const LampPowerContext = createContext<((power: number) => void) | null>(null);

type Layout = {
  supportY: number;
  deskWidth: number;
  deskDepth: number;
  models: { deskModel: Group; turntableModel: Group; keyboardModel: Group };
};

function silhouette(source: Object3D | undefined, names: RegExp) {
  const meshes: Mesh[] = [];
  source?.traverseVisible(mesh => {
    if (mesh instanceof Mesh && names.test(mesh.name)) meshes.push(mesh);
  });
  return meshes.length ? meshes : [source];
}

function shadowSurfaces(room: Object3D, placement: DebugSettings["workstation"], layout: Layout) {
  const { supportY, deskWidth, deskDepth, models } = layout;
  const { windowPosition: win, cabinetPosition: cabinet, deskPosition: desk } = placement;
  const find = (name: string) => room.getObjectByName(name);
  const inverse = room.matrixWorld.clone().invert();
  const bounds = (object: Object3D) => {
    const box = new Box3();
    const local = new Matrix4();
    object.traverseVisible(mesh => {
      if (!(mesh instanceof Mesh)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      box.union(mesh.geometry.boundingBox.clone().applyMatrix4(local));
    });
    return box;
  };
  const top = (object: Object3D, name: ShadowSurface["name"], casters: ShadowSurface["casters"]): ShadowSurface => {
    const box = bounds(object);
    const position = box.getCenter(new Vector3());
    position.y = box.max.y;
    return { name, casters, position, size: new Vector2(box.max.x - box.min.x, box.max.z - box.min.z) };
  };

  const monitor = silhouette(room.parent?.getObjectByName("CRTMonitor"), /^CRT_(Housing|RearCasing|Stand|Handles)$/);
  const speakers = ["LeftSpeaker", "RightSpeaker"].flatMap(name =>
    silhouette(find(name), /^(Walnut_veneer|Butyl_surrounds_and_feet|Graphite_textured_baffle)/));
  const player = silhouette(models.turntableModel, /^(Chassis_|Foot_|Platter_)/);
  const board = silhouette(find("WallSkateboard"), /^(Pressed_maple_deck|Wheel_)/);
  const furniture = [models.deskModel, find("DeskLegs"), find("Reference_walnut_veneer") ?? find("MusicCabinet")?.children[0]];
  const plant = find("WindowsillPlant");
  const books = find("SillBooks");
  const pad = find("MousePad");
  const floor = find("StudioFloor");
  const wallZ = win.z - .07 + w.WALL_SIZE.z / 2;
  const wallX = w.RIGHT_WALL_X;
  const bottom = floor ? bounds(floor).max.y : supportY - .72;
  const wallSize = new Vector2(wallX + 2.45, w.WALL_SIZE.y / 2 + supportY - bottom);
  const wall = new Vector3(wallX - wallSize.x / 2, bottom + wallSize.y / 2, wallZ);
  const surfaces: ShadowSurface[] = [
    {
      name: "desk", position: new Vector3(desk.x, supportY, desk.z), size: new Vector2(deskWidth, deskDepth),
      casters: [...monitor, ...speakers, models.keyboardModel, find("MonsterEnergyCan"), find("FeaturedRecord"),
        find("StudioHeadphones"), pad, find("Controller"), find("WalnutLampBase")],
      edges: new Vector4(.34, 0, .35, .48),
    },
    {
      name: "cabinet", position: new Vector3(cabinet.x, supportY + cabinet.y, cabinet.z),
      size: new Vector2(w.CABINET_SIZE.x, w.CABINET_SIZE.z),
      casters: [...player, books, plant], edges: new Vector4(0, 0, 0, .19),
    },
    {
      name: "wall", position: wall, size: wallSize,
      opening: new Vector4(win.x - wall.x, supportY + win.y - wall.y, w.WINDOW_SIZE.x / 2, w.WINDOW_SIZE.y / 2),
      casters: [...furniture, ...monitor, ...speakers, ...player, find("Window"), books, plant,
        ...board, find("PortraitArtwork"), find("RonaldoArtwork")],
      edges: new Vector4(0, .54, .52, 0),
    },
    {
      name: "side", position: new Vector3(wallX, wall.y, wallZ + w.RIGHT_WALL_DEPTH / 2),
      size: new Vector2(w.RIGHT_WALL_DEPTH, wallSize.y),
      casters: [models.deskModel, find("DeskLegs"), find("RonaldoArtwork")],
      edges: new Vector4(.5, .52, 0, 0),
    },
  ];
  if (floor) surfaces.push({ ...top(floor, "floor", [...furniture, find("HeadphoneHook")]), edges: new Vector4(0, 0, .12, .48) });
  if (pad) surfaces.push(top(pad, "pad", [find("Mouse")]));
  let sill: Mesh | undefined;
  find("Window")?.traverse(object => {
    if (object instanceof Mesh && object.material.name === "Honed limestone terrazzo") sill = object;
  });
  if (sill) surfaces.push({ ...top(sill, "sill", [books, plant]), edges: new Vector4(0, 0, 0, .46) });
  return surfaces;
}

export function WorkstationLighting({ scale, power, portrait, supportY, deskWidth, deskDepth, models }: Layout & {
  scale: number; power: Uniform<number>; portrait: boolean;
}) {
  const { workstation, lighting } = useDebugSettings();
  const sunlight = useContext(StudioLighting);
  const { mode, windowLight, fillLight } = lighting;
  const palette = w.LIGHT_ROOM[studioSky(lighting)];
  const { gl, scene, invalidate } = useThree();
  const tablet = useThree(state => portrait ? tabletFactor(state.size.width / state.size.height) : 0);
  const group = useRef<Group>(null);
  useLayoutEffect(() => {
    group.current?.traverse(object => {
      if (object instanceof Light) object.layers.enable(CONFIG.mobile.PHONE.LAYER);
    });
  }, []);
  const sky = useMemo(() => new Uniform(0), []);
  const win = workstation.windowPosition;
  const windowPosition = useMemo(() => new Vector3(win.x, supportY + win.y + w.LIGHT_WINDOW_LIFT,
    win.z + w.LIGHT_WINDOW_OFFSET_Z), [supportY, win]);
  useLayoutEffect(() => {
    sky.value = w.LIGHT_SHADOW.window[mode] * Math.min(1, windowLight / w.WINDOW_LIGHT);
  }, [sky, mode, windowLight]);
  useLayoutEffect(() => {
    const before = scene.onBeforeRender;
    const after = scene.onAfterRender;
    let intensity = scene.environmentIntensity;
    scene.onBeforeRender = function (...args) {
      before.apply(this, args);
      intensity = scene.environmentIntensity;
      let visible = group.current?.visible;
      group.current?.traverseAncestors(parent => { visible = visible && parent.visible; });
      if (visible) scene.environmentIntensity *= palette.environment;
    };
    scene.onAfterRender = function (...args) {
      scene.environmentIntensity = intensity;
      after.apply(this, args);
    };
    return () => {
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }, [scene, palette]);
  useEffect(() => {
    const target = group.current;
    const room = target?.parent;
    if (!room || !target || !sunlight) return;
    let shadows: ReturnType<typeof bakeWorkstationShadows> | undefined;
    const id = requestAnimationFrame(() => {
      room.parent?.updateWorldMatrix(true, true);
      const surfaces = shadowSurfaces(room, workstation, { supportY, deskWidth, deskDepth, models });
      const base = room.getObjectByName("DeskLamp");
      const lamp = base && room.worldToLocal(base.localToWorld(new Vector3(0, w.LEVITATING_LAMP.BULB_HEIGHT + w.LEVITATING_LAMP.LIGHT_HEIGHT, 0)));
      shadows = bakeWorkstationShadows(gl, room, surfaces, { window: windowPosition, lamp, sky, power, sunlight });
      target.add(shadows.group);
      invalidate();
    });
    return () => {
      cancelAnimationFrame(id);
      if (!shadows) return;
      target.remove(shadows.group);
      shadows.dispose();
    };
  }, [gl, workstation, windowPosition, mode, portrait, tablet, supportY, deskWidth, deskDepth, models, sky, power, sunlight, invalidate]);

  return <group name="RoomLighting" ref={group}>
    <hemisphereLight color={palette.sky} groundColor={palette.bounce}
      intensity={fillLight * (mode === "night" ? w.LIGHT_NIGHT_FILL_MULT : 1)} />
    <pointLight name="WindowLight" position={windowPosition} color={palette.window}
      intensity={windowLight * palette.strength * scale * scale} distance={3 * scale} decay={2} />
  </group>;
}
