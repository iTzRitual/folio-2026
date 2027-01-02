"use client";

import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { MathUtils, Vector2 } from "three";
import { catalogue, featuredRecord, kineticEdition } from "./Collection/catalogue";
import { jacketGeometry } from "./Collection/jacketGeometry";
import { deskLight, jacket } from "./Collection/pressing";
import { WorkstationTextureLoader } from "./Workstation/WorkstationTextureLoader";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { Block } from "./WorkstationPrimitives";
import { SceneBoundary } from "./SceneBoundary";
import { EdifierSpeakers } from "./EdifierSpeakers";
import { useSelection, useSleeveTexture } from "./RecordContact/useSelection";
import { WorkstationAsset } from "./WorkstationAsset";

const noRaycast = () => null;

export function DeskCollectionProps({ supportY, portrait }: { supportY: number; portrait: boolean }) {
  const { workstation: w } = useDebugSettings();
  const artwork = useSleeveTexture(useLoader(WorkstationTextureLoader, CONFIG.workstation.RECORD_COVER_URL), "art");
  const index = useSelection()?.index ?? featuredRecord;
  const featured = useMemo(() => {
    if (!kineticEdition()) return null;
    const stock = jacket(index,artwork,new Vector2(),true);
    stock.card.uniforms.light.value = deskLight;
    stock.card.uniforms.focus.value = 1;
    return { ...stock, paper: jacketGeometry(catalogue[index],"shelf") };
  }, [index,artwork]);
  useEffect(() => () => {
    featured?.paper.dispose();
    featured?.dispose();
  }, [featured]);
  const position = (p: { x: number; y: number; z: number }): [number, number, number] => [p.x, supportY + p.y, p.z];
  const recordSize = catalogue[index].side;
  const thickness = catalogue[index].depth * recordSize;
  const lean = MathUtils.degToRad(CONFIG.workstation.FEATURED_RECORD_LEAN);
  return <group name="DeskCollectionProps">
    <group name="FeaturedRecord" position={position(w.featuredRecordPosition)}>
      <group rotation={[0, MathUtils.degToRad(CONFIG.workstation.FEATURED_RECORD_YAW), 0]}>
        <group position={[0, thickness / 2 * Math.sin(lean), 0]} rotation={[-lean, 0, 0]}>
          <group position={[0, recordSize / 2, 0]}>
            {featured ? <mesh name="RecordSleeve" geometry={featured.paper} material={featured.card}
              scale={[recordSize,recordSize,thickness]} raycast={noRaycast} /> : <>
              <Block size={[recordSize, recordSize, thickness]} color="#232b2b" />
              <mesh name="RecordSleeve" position={[0, 0, thickness / 2 + 0.0001]} raycast={noRaycast}>
                <planeGeometry args={[recordSize, recordSize]} />
                <meshStandardMaterial map={artwork} roughness={0.66} />
              </mesh>
            </>}
          </group>
        </group>
      </group>
    </group>
    <SceneBoundary>
      <EdifierSpeakers supportY={supportY} portrait={portrait} />
    </SceneBoundary>
    {CONFIG.workstation.ENERGY_CAN_VISIBLE && <group name="MonsterEnergyCan" position={position(w.energyCanPosition)} rotation={[0, CONFIG.workstation.ENERGY_CAN_YAW, 0]}>
      <WorkstationAsset url={CONFIG.workstation.ENERGY_CAN_MODEL_URL} />
    </group>}
  </group>;
}
