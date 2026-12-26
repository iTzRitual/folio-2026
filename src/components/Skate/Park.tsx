"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { MathUtils, type BufferGeometry, type Group, type Mesh, type MeshBasicMaterial } from "three";
import { SKATE_PARK } from "@/config/skatePark";
import { PARK_LANDINGS, type Park, type Ramp } from "@/lib/skate/park";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { coping, railHardware, rampSurface } from "./ParkGeometry";
import { contactPrint, deskMarks, deskShadows, rampPrint } from "./ParkPrint";

const noRaycast = () => null;
const { drop } = SKATE_PARK;
type Clock = RefObject<number>;
type Rail = Park["rails"][number];

function Drop({ time, index, left, right, back, front, rail = false, children }: {
  time: Clock; index: number; left: number; right: number; back: number; front: number;
  rail?: boolean; children: ReactNode;
}) {
  const body = useRef<Group>(null);
  const shadow = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const x = (left + right) / 2, z = (back + front) / 2;
  const w = right - left + .024, d = front - back + .024;
  const shade = useMemo(() => contactPrint(w, d, rail), [w, d, rail]);
  useEffect(() => () => shade.dispose(), [shade]);
  useFrame(() => {
    if (!body.current || !shadow.current) return;
    const elapsed = time.current - PARK_LANDINGS[index];
    const t = MathUtils.clamp(1 + elapsed / drop.duration, 0, 1);
    const bounce = MathUtils.clamp(elapsed / drop.rebound, 0, 1);
    const height = drop.height * (1 - t * t) + drop.bounce * 4 * bounce * (1 - bounce);
    body.current.visible = t > 0;
    body.current.position.y = height;
    body.current.rotation.z = Math.sign(x) * drop.tilt * (1 - t);
    body.current.rotation.y = -body.current.rotation.z * .65;
    shadow.current.material.opacity = t / (1 + height * 24);
  }, .62);
  return <group position={[x, 0, z]}>
    <mesh ref={shadow} position-y={.00032} rotation-x={-Math.PI / 2} raycast={noRaycast}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={shade} transparent depthWrite={false} toneMapped={false} />
    </mesh>
    <group ref={body}>
      <group position={[-x, 0, -z]}>{children}</group>
    </group>
  </group>;
}

function Hardware({ geometry }: { geometry: BufferGeometry }) {
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} raycast={noRaycast}>
    <meshStandardMaterial vertexColors metalness={.3} roughness={.31} />
  </mesh>;
}

function Bar({ rail, base = 0 }: { rail: Rail; base?: number }) {
  const hardware = useMemo(() => railHardware(rail, base), [rail, base]);
  return <Hardware geometry={hardware} />;
}

function Obstacle({ ramp }: { ramp: Ramp }) {
  const { surface, paint, trim } = useMemo(() => {
    const surface = rampSurface(ramp);
    return { surface, paint: rampPrint(ramp, surface), trim: ramp.kind === "quarter" ? coping(ramp) : null };
  }, [ramp]);
  useEffect(() => () => {
    surface.geometry.dispose();
    paint.dispose();
  }, [surface, paint]);
  return <>
    <mesh geometry={surface.geometry} raycast={noRaycast}>
      <meshStandardMaterial map={paint} roughness={.72} emissiveMap={paint} emissive="#ffffff" emissiveIntensity={.11} />
    </mesh>
    {trim && <Hardware geometry={trim} />}
  </>;
}

function DeskPrint({ park, time }: { park: Park; time: Clock }) {
  const marks = useRef<MeshBasicMaterial>(null);
  const sheets = useMemo(() => [deskShadows(park), deskMarks(park)], [park]);
  useEffect(() => () => sheets.forEach(sheet => sheet.texture.dispose()), [sheets]);
  useFrame(() => {
    if (marks.current) marks.current.opacity = MathUtils.smoothstep(time.current, PARK_LANDINGS[2], PARK_LANDINGS[5]);
  }, .62);
  return sheets.map(({ x, z, width, depth, texture }, i) => <mesh
    key={i} position={[x, .0002, z]} rotation-x={-Math.PI / 2} renderOrder={i - 2} raycast={noRaycast}>
    <planeGeometry args={[width, depth]} />
    <meshBasicMaterial ref={i ? marks : undefined} map={texture} transparent depthWrite={false} toneMapped={false} />
  </mesh>);
}

export function SkatePark({ park, time }: { park: Park; time: Clock }) {
  const group = useRef<Group>(null);
  useStudioSubject(group);
  const { hubba } = park;
  return <group ref={group} name="DeskSkatepark">
    <DeskPrint park={park} time={time} />
    {park.ramps.map((ramp, index) => <Drop key={index} index={index} time={time}
      left={ramp.profile[0][0]} right={ramp.profile[ramp.profile.length - 1][0]} back={ramp.back} front={ramp.front}>
      <Obstacle ramp={ramp} />
      {ramp.kind === "bank" && <Bar rail={hubba} base={park.groundHeight((hubba.x1 + hubba.x2) / 2, hubba.z1)} />}
    </Drop>)}
    {park.flatRails.map((rail, index) => <Drop key={rail.name} index={park.ramps.length + index} time={time}
      left={rail.x1} right={rail.x2} back={rail.z1 - .021} front={rail.z1 + .021} rail>
      <Bar rail={rail} />
    </Drop>)}
  </group>;
}
