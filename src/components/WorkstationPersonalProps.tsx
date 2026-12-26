"use client";

import { useDebugSettings } from "@/context/DebugSettingsContext";
import { CONFIG } from "@/config/constants";
import { Print } from "./Mobile/Polaroids";
import { Block } from "./WorkstationPrimitives";

export function PersonalProps({ supportY }: { supportY: number }) {
  const { workstation: w } = useDebugSettings();
  const position = (p: { x: number; y: number; z: number }): [number, number, number] => [p.x, p.y + supportY, p.z];
  return <group name="PersonalBlockoutProps">
    <group name="TapedPolaroids" position={position(w.polaroidsPosition)} scale={0.8}>
      {CONFIG.workstation.WALL_PRINTS.map((photo, index) => <Print key={photo.photo} photo={photo} index={index} />)}
    </group>
    <group name="SillBooks" position={position(w.sillBooksPosition)}>
      {[0, 1, 2].map(i => <group key={i} position={[i * 0.006, i * 0.024, 0]} rotation={[0, (i - 1) * 0.045, 0]}>
        <Block size={[0.24, 0.022, 0.11]} position={[0, 0.011, 0]} color={["#403e35", "#5e6356", "#4c5053"][i]} />
        <Block size={[0.227, 0.014, 0.104]} position={[0.004, 0.011, 0.004]} color="#a8a18c" />
      </group>)}
    </group>
  </group>;
}
