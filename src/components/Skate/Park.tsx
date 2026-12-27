"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, type BufferGeometry, type Group, type Mesh, type Texture } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { PARK_LANDINGS, type Park } from "@/lib/skate/park";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { Alcove } from "./Alcove";
import { concreteMap } from "./Concrete";
import { klodzkoGeometry } from "./KlodzkoGeometry";
import { createNitroSurface } from "./NitroStrip";
import { Streetlights } from "./Streetlights";

const noRaycast = () => null;
const { drop } = SKATE_PARK;
type Clock = RefObject<number>;

function NitroStrip() {
  const strip = useMemo(() => createNitroSurface(), []);
  const phase = useRef(strip.material.uniforms.phase);
  const reduced = usePrefersReducedMotion();
  useFrame(({ clock }) => {
    phase.current.value = reduced ? 0 : clock.elapsedTime * KLODZKO.mega.nitro.pace % 1;
  });
  useEffect(() => () => {
    strip.geometry.dispose();
    strip.material.dispose();
  }, [strip]);
  return <primitive object={strip} raycast={noRaycast} />;
}

function Drop({ time, index, geometry, map }: { time: Clock; index: number; geometry: BufferGeometry; map: Texture }) {
  const body = useRef<Mesh>(null);
  const metal = index === PARK_LANDINGS.length - 1;
  useFrame(() => {
    if (!body.current) return;
    const elapsed = time.current - PARK_LANDINGS[index];
    const t = MathUtils.clamp(1 + elapsed / drop.duration, 0, 1);
    const bounce = MathUtils.clamp(elapsed / drop.rebound, 0, 1);
    body.current.visible = t > 0;
    body.current.position.y = drop.height * (1 - t * t) + drop.bounce * 4 * bounce * (1 - bounce);
    body.current.rotation.z = (index % 2 ? -1 : 1) * drop.tilt * (1 - t);
  }, .62);
  return <mesh ref={body} geometry={geometry} raycast={noRaycast}>
    <meshStandardMaterial vertexColors map={index < 4 ? map : null} metalness={metal ? .3 : 0} roughness={metal ? .34 : 1} />
    {index === 1 && <NitroStrip />}
  </mesh>;
}

export function SkatePark({ park, time }: { park: Park; time: Clock }) {
  const group = useRef<Group>(null);
  const panel = useRef<Group>(null);
  useStudioSubject(group);
  const map = useMemo(() => concreteMap(park), [park]);
  const { base, stages } = useMemo(() => klodzkoGeometry(park), [park]);
  useEffect(() => () => {
    map.dispose();
    base.dispose();
    for (const stage of stages) stage.dispose();
  }, [base, map, stages]);
  useFrame(() => {
    if (!panel.current) return;
    const t = MathUtils.smootherstep(time.current, 0, PARK_LANDINGS[0]);
    panel.current.visible = t > 0;
    panel.current.scale.z = t;
  }, .62);
  return <group ref={group} name="DeskSkatepark">
    <Alcove time={time} />
    <Streetlights time={time} />
    <group ref={panel} position-z={KLODZKO.seam}>
      <mesh geometry={base} position-z={-KLODZKO.seam} raycast={noRaycast}>
        <meshStandardMaterial vertexColors map={map} roughness={1} />
      </mesh>
    </group>
    {stages.map((geometry, index) => <Drop key={index} index={index} geometry={geometry} time={time} map={map} />)}
  </group>;
}
