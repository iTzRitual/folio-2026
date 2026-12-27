import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { MathUtils, type Group, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { Block } from "../WorkstationPrimitives";

const { alcove, recess, bounds } = KLODZKO;
const { RIGHT_WALL_X, RIGHT_WALL_DEPTH, RIGHT_WALL_COLOR, WALL_SIZE } = CONFIG.workstation;
const { ceiling, sill, trim } = alcove;
const front = bounds.front + alcove.overrun;

function movePanel(room: Object3D) {
  const panel = room.getObjectByName("RightSideWall");
  if (!panel) return;
  const start = panel.position.x;
  const lighting = room.getObjectByName("RoomLighting");
  let shadow = lighting?.getObjectByName("Shadow_side");
  let shadowX = shadow?.position.x ?? 0;
  return (amount: number) => {
    panel.position.x = start + amount;
    if (!shadow?.parent?.parent) {
      shadow = lighting?.getObjectByName("Shadow_side");
      shadowX = shadow?.position.x ?? 0;
    }
    if (shadow) shadow.position.x = shadowX + amount;
  };
}

export function Alcove({ time }: { time: RefObject<number> }) {
  const opening = useRef<Group>(null);
  const move = useRef<ReturnType<typeof movePanel>>(undefined);
  const { workstation } = useDebugSettings();
  const back = workstation.windowPosition.z - .07 + WALL_SIZE.z / 2;
  const end = back - WALL_SIZE.z + RIGHT_WALL_DEPTH;
  const base = .5 - WALL_SIZE.y / 2;
  const depth = front - back - trim.depth;
  const center = front - depth / 2;

  useLayoutEffect(() => {
    let room: Object3D | null = opening.current;
    while (room && room.name !== "WorkstationEnvironment") room = room.parent;
    if (!room) return;
    const slide = movePanel(room);
    move.current = slide;
    return () => {
      slide?.(0);
      move.current = undefined;
    };
  }, []);

  useFrame(() => {
    if (!opening.current) return;
    const amount = MathUtils.smootherstep(time.current, 0, alcove.open);
    opening.current.visible = amount > 0;
    opening.current.scale.x = amount;
    move.current?.(amount * recess);
  }, .62);

  return <group name="SkateAlcove" ref={opening} position-x={RIGHT_WALL_X}>
    <group name="RearWallOpening" position-x={recess / 2}>
      <Block size={[recess, trim.height, trim.depth]} position={[0, ceiling + trim.height / 2, back + trim.depth / 2]} color={trim.color} />
      <mesh position={[0, ceiling, center]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[recess, depth]} />
        <meshStandardMaterial color={RIGHT_WALL_COLOR} roughness={.95} />
      </mesh>
      <Block size={[recess, sill - base, bounds.front - back]} position={[0, (base + sill) / 2, (back + bounds.front) / 2]} color={RIGHT_WALL_COLOR} />
      <Block size={[recess, WALL_SIZE.y, end - front]} position={[0, .5, (front + end) / 2]} color={RIGHT_WALL_COLOR} />
      <Block size={[recess, WALL_SIZE.y, WALL_SIZE.z]} position={[0, .5, back - WALL_SIZE.z / 2]} color={alcove.rear} />
    </group>
  </group>;
}
