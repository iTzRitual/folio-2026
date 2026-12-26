"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { DoubleSide, MathUtils, type BufferGeometry, type Group, type Mesh } from "three";
import { SKATE_PARK } from "@/config/skatePark";
import { hasCoping } from "@/lib/skate/edges";
import { PARK_LANDINGS, type Park, type Ramp } from "@/lib/skate/park";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { coping, extensionGeometry, railHardware, rampSurface } from "./ParkGeometry";
import { boostMarks, turnMarks } from "./ParkPrint";

const noRaycast = () => null;
const { drop, desk, colors } = SKATE_PARK;
type Clock = RefObject<number>;

function Drop({ time, index, children }: { time: Clock; index: number; children: ReactNode }) {
  const body = useRef<Group>(null);
  useFrame(() => {
    if (!body.current) return;
    const elapsed = time.current - PARK_LANDINGS[index];
    const t = MathUtils.clamp(1 + elapsed / drop.duration, 0, 1);
    const bounce = MathUtils.clamp(elapsed / drop.rebound, 0, 1);
    body.current.visible = t > 0;
    body.current.position.y = drop.height * (1 - t * t) + drop.bounce * 4 * bounce * (1 - bounce);
    body.current.rotation.z = (index % 2 ? -1 : 1) * drop.tilt * (1 - t);
  }, .62);
  return <group ref={body}>{children}</group>;
}

function Hardware({ geometry }: { geometry: BufferGeometry }) {
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} raycast={noRaycast}>
    <meshStandardMaterial vertexColors metalness={.3} roughness={.31} />
  </mesh>;
}

function Bar({ rail, park }: { rail: Park["rails"][number]; park: Park }) {
  const model = useMemo(() => railHardware(rail, rail.base, park.groundHeight), [park, rail]);
  return <Hardware geometry={model} />;
}

function Boosts({ park, support }: { park: Park; support?: Ramp }) {
  const marker = useMemo(() => boostMarks(park, support), [park, support]);
  useEffect(() => () => marker.dispose(), [marker]);
  if (!marker.getAttribute("position").count) return null;
  return <mesh geometry={marker} raycast={noRaycast}>
    <meshStandardMaterial side={DoubleSide} color="#000" emissive={colors.boost} toneMapped={false}
      polygonOffset polygonOffsetUnits={-2} polygonOffsetFactor={-1} />
  </mesh>;
}

function Obstacle({ ramp, park }: { ramp: Ramp; park: Park }) {
  const geometry = useMemo(() => rampSurface(ramp, park), [ramp, park]);
  const trim = useMemo(() => hasCoping(ramp) ? coping(ramp) : null, [ramp]);
  const bridge = ramp.kind === "bridge";
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <group name={bridge ? "SkateBridge:" + ramp.left : "SkateRamp"} userData={{ ramp }}>
    <mesh geometry={geometry} raycast={noRaycast}>
      <meshStandardMaterial vertexColors roughness={.69} />
    </mesh>
    {trim && <Hardware geometry={trim} />}
    {bridge && <Boosts park={park} support={ramp} />}
  </group>;
}

function Extension({ time }: { time: Clock }) {
  const panel = useRef<Mesh>(null);
  const geometry = useMemo(() => extensionGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (!panel.current) return;
    const t = MathUtils.smootherstep(time.current, 0, PARK_LANDINGS[0]);
    panel.current.visible = t > 0;
    panel.current.scale.z = t;
  }, .62);
  return <mesh ref={panel} geometry={geometry} position-z={desk.front - desk.endBevel} raycast={noRaycast}>
    <meshStandardMaterial vertexColors roughness={.63} />
  </mesh>;
}

export function SkatePark({ park, time }: { park: Park; time: Clock }) {
  const group = useRef<Group>(null);
  useStudioSubject(group);
  const route = useMemo(() => turnMarks(park), [park]);
  useEffect(() => () => route.dispose(), [route]);
  return <group ref={group} name="DeskSkatepark">
    <Extension time={time} />
    {PARK_LANDINGS.map((timepoint, i) => <Drop key={timepoint} index={i} time={time}>
      {park.ramps.filter(ramp => ramp.drop === i).map((ramp, k) => <Obstacle key={k} ramp={ramp} park={park} />)}
      {i === PARK_LANDINGS.length - 1 && <>
        {park.rails.map(rail => <Bar key={rail.name} rail={rail} park={park} />)}
        <Boosts park={park} />
        <mesh geometry={route} raycast={noRaycast}>
          <meshStandardMaterial side={DoubleSide} color="#000" emissive={colors.trim} emissiveIntensity={.75} toneMapped={false}
            polygonOffset polygonOffsetUnits={-2} polygonOffsetFactor={-1} />
        </mesh>
      </>}
    </Drop>)}
  </group>;
}
