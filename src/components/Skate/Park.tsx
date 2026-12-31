"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, Vector3, type BufferGeometry, type Group, type Mesh, type MeshStandardMaterial, type Texture } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { PARK_LANDINGS, type Park } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";
import { gallery } from "@/lib/skate/klodzkoPlan";
import { playfieldDefines } from "@/lib/studioMist";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { Alcove } from "./Alcove";
import { concreteMap } from "./Concrete";
import { galleryMap, galleryReveal } from "./GalleryPark";
import { klodzkoGeometry } from "./KlodzkoGeometry";
import { createGalleryArrows, createNitroSurface, loadNitroMap } from "./NitroStrip";
import { deckSightline } from "./Sightline";
import { Streetlights } from "./Streetlights";
import { createSkylightGlass } from "./SkylightGlass";

const noRaycast = () => null;
const { drop } = SKATE_PARK;
type Clock = RefObject<number>;

function NitroStrip({ paint, upper }: { paint: Texture; upper?: boolean }) {
  const strip = useMemo(() => upper ? createGalleryArrows(paint) : createNitroSurface(paint), [paint, upper]);
  useEffect(() => () => {
    strip.geometry.dispose();
    strip.material.dispose();
  }, [strip]);
  return <primitive object={strip} raycast={noRaycast} />;
}

function SkylightGlass() {
  const panes = useMemo(() => createSkylightGlass(), []);
  useEffect(() => () => {
    panes.geometry.dispose();
    panes.material.dispose();
  }, [panes]);
  return <primitive object={panes} raycast={noRaycast} />;
}

function Drop({ time, index, geometry, map, rider, rooftop, paint, sight }: {
  sight?: ReturnType<typeof deckSightline>;
  time: Clock; index: number; geometry: BufferGeometry; map: Texture; rider?: SkateBoard; rooftop?: BufferGeometry; paint: Texture;
}) {
  const secrets = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const body = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const eye = useMemo(() => new Vector3(), []);
  const metal = index === PARK_LANDINGS.length - 1;
  useFrame(({ camera }) => {
    if (!body.current) return;
    const elapsed = time.current - PARK_LANDINGS[index];
    const t = MathUtils.clamp(1 + elapsed / drop.duration, 0, 1);
    const bounce = MathUtils.clamp(elapsed / drop.rebound, 0, 1);
    body.current.visible = t > 0;
    body.current.position.y = drop.height * (1 - t * t) + drop.bounce * 4 * bounce * (1 - bounce);
    body.current.rotation.z = (index % 2 ? -1 : 1) * drop.tilt * (1 - t);
    if (rider && body.current.parent) {
      if (rooftop && secrets.current) {
        const amount = galleryReveal(rider);
        secrets.current.visible = amount > 0;
        secrets.current.material.opacity = amount;
        secrets.current.material.depthWrite = amount === 1;
      }
      body.current.parent.worldToLocal(camera.getWorldPosition(eye));
      const { bottom, left, right, back, front } = gallery;
      const y = bottom + body.current.position.y;
      let blocked = 0;
      if (rider.y < y && eye.y > y) {
        const factor = (y - rider.y) / (eye.y - rider.y);
        const x = MathUtils.lerp(rider.x, eye.x, factor), z = MathUtils.lerp(rider.z, eye.z, factor);
        const inset = Math.min(x - left, right - x, z - back, front - z);
        blocked = MathUtils.smoothstep(inset / SKATE_PARK.boardLength, -1.6, -.15);
      }
      body.current.material.opacity = 1 - blocked * .93;
      body.current.material.depthWrite = !blocked;
    }
  }, .62);
  return <mesh ref={body} geometry={geometry} raycast={noRaycast}>
    <meshStandardMaterial {...sight} defines={playfieldDefines} transparent={!!rider} vertexColors map={index < 4 ? map ?? null : null} metalness={metal ? .3 : 0} roughness={metal ? .34 : 1} />
    {index === 1 && <NitroStrip paint={paint} />}
    {index === 0 && <SkylightGlass />}
    {rooftop && <mesh ref={secrets} geometry={rooftop} raycast={noRaycast} renderOrder={1}>
      <meshStandardMaterial transparent vertexColors roughness={.95} map={map} />
      <NitroStrip paint={paint} upper />
    </mesh>}
  </mesh>;
}

export function SkatePark({ park, time, board, portrait }: { park: Park; time: Clock; board: SkateBoard; portrait: boolean }) {
  const group = useRef<Group>(null);
  const panel = useRef<Group>(null);
  useStudioSubject(group, "manual");
  const view = useThree(state => state.camera);
  const sight = useMemo(() => deckSightline(board, view), [board, view]);
  const map = useMemo(() => concreteMap(park), [park]);
  const { base, stages, gallery: upper, rooftop } = useMemo(() => klodzkoGeometry(park), [park]);
  const floor = useMemo(() => galleryMap(), []);
  const paint = useMemo(() => loadNitroMap(), []);
  useEffect(() => () => {
    map.dispose();
    base.dispose();
    upper.dispose();
    floor.dispose();
    rooftop.dispose();
    paint.dispose();
    for (const stage of stages) stage.dispose();
  }, [base, map, stages, upper, floor, rooftop, paint]);
  useFrame(() => {
    if (!panel.current) return;
    const t = MathUtils.smootherstep(time.current, 0, PARK_LANDINGS[0]);
    panel.current.visible = t > 0;
    panel.current.scale.z = t;
  }, .62);
  return <group ref={group} name="DeskSkatepark">
    <Alcove time={time} portrait={portrait} />
    <Streetlights time={time} />
    <group ref={panel} position-z={KLODZKO.seam}>
      <mesh geometry={base} position-z={-KLODZKO.seam} raycast={noRaycast}>
        <meshStandardMaterial defines={playfieldDefines} vertexColors map={map} roughness={1} />
      </mesh>
    </group>
    {stages.map((geometry, index) => <Drop key={index} index={index} sight={sight} geometry={geometry} time={time} map={map} paint={paint} />)}
    <Drop index={2} geometry={upper} time={time} rider={board} map={floor} paint={paint} rooftop={rooftop} />
  </group>;
}
