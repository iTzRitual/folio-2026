"use client";

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { MathUtils, Mesh } from "three";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { mobileSpeakers, tabletFactor } from "@/lib/workstationFrame";

export function EdifierSpeakers({ supportY, portrait }: { supportY: number; portrait: boolean }) {
  const { scene } = useGLTF(CONFIG.workstation.SPEAKER_MODEL_URL);
  const { workstation } = useDebugSettings();
  const tablet = useThree(state => portrait ? tabletFactor(state.size.width / state.size.height) : 0);
  const positions = portrait
    ? mobileSpeakers(workstation.monitorPosition.x, tablet)
    : [workstation.leftSpeakerPosition, workstation.rightSpeakerPosition];
  const models = useMemo(() => ["Edifier_Passive", "Edifier_Active"].map((name, index) => {
    const source = scene.getObjectByName(name);
    if (!source) throw new Error(`Missing speaker model: ${name}`);
    const model = source.clone(true);
    model.traverse(object => {
      if (!(object instanceof Mesh)) return;
      if (object.name.startsWith("Walnut")) object.name = index ? "RightSpeakerCase" : "LeftSpeakerCase";
      object.raycast = () => null;
      object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
    });
    return model;
  }), [scene]);
  useEffect(() => () => {
    for (const model of models) model.traverse(object => {
      if (object instanceof Mesh) (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => material.dispose());
    });
  }, [models]);
  return <>
    {positions.map((position, index) => <group
      key={index}
      name={index ? "RightSpeaker" : "LeftSpeaker"}
      position={[position.x, supportY + position.y, position.z]}
      rotation={[0, MathUtils.degToRad(CONFIG.workstation.SPEAKER_YAW) * (index ? -1 : 1), 0]}
    >
      <primitive object={models[index]} />
    </group>)}
  </>;
}
