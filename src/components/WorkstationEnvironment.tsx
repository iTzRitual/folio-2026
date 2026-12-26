"use client";

import { useGLTF } from "@react-three/drei";
import { useContext, useEffect, useMemo } from "react";
import { Box3, MathUtils, Mesh, MeshStandardMaterial, Matrix4, Uniform, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { getCRTReferenceFrame } from "@/lib/crtScreen";
import { workstationToScreen } from "@/lib/workstationFrame";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { LampPowerContext, WorkstationLighting } from "./WorkstationLighting";
import { Sleeve } from "./RecordContact/Sleeve";
import { DeskFloor, StudioFloor } from "./Mobile/DeskFloor";
import { Block, DesktopProxies, MusicCabinet, WallProxies } from "./WorkstationBlockout";

export function WorkstationEnvironment({ width, portrait }: { width: number; portrait: boolean }) {
  const journey = useContext(SceneJourneyContext);
  const { scene: crt } = useGLTF(CONFIG.workstation.CRT_MODEL_URL);
  const { scene: keyboard } = useGLTF(CONFIG.workstation.KEYBOARD_MODEL_URL);
  const { scene: turntable } = useGLTF(CONFIG.workstation.TURNTABLE_MODEL_URL);
  const { scene: desk } = useGLTF(CONFIG.workstation.DESK_MODEL_URL);
  const { workstation, lighting } = useDebugSettings();
  const w = useMemo(() => portrait ? {
    ...workstation,
    monitorYaw: 0,
    keyboardPosition: { ...workstation.keyboardPosition, x: workstation.keyboardPosition.x + CONFIG.mobile.DESK.KEYBOARD_OFFSET_X },
  } : workstation, [portrait, workstation]);
  const lamp = useMemo(() => {
    const power = new Uniform(1);
    return { power, setPower: (value: number) => { power.value = value; } };
  }, []);
  const resources = useMemo(() => {
    const frame = getCRTReferenceFrame(crt);
    const deskSize = new Box3().setFromObject(desk).getSize(new Vector3());
    const models = [keyboard, turntable, desk].map(source => {
      const model = source.clone(true);
      model.traverse(object => {
        if (!(object instanceof Mesh)) return;
        object.raycast = () => null;
        object.material = Array.isArray(object.material) ? object.material.map(m => m.clone()) : object.material.clone();
      });
      return model;
    });
    return { ...frame, deskSize, keyboardModel: models[0], turntableModel: models[1], deskModel: models[2] };
  }, [crt, keyboard, turntable, desk]);
  useEffect(() => () => {
    for (const model of [resources.keyboardModel, resources.turntableModel, resources.deskModel]) {
      model.traverse(object => {
        if (object instanceof Mesh) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => m.dispose());
      });
    }
  }, [resources]);
  useEffect(() => {
    for (const model of [resources.keyboardModel, resources.turntableModel, resources.deskModel]) {
      model.traverse(object => {
        if (!(object instanceof Mesh)) return;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (material instanceof MeshStandardMaterial) material.envMapIntensity = lighting.mode === "day" ? 0.4 : 0.12;
        }
      });
    }
  }, [resources, lighting.mode]);
  const scale = width / resources.screenWidth;
  const matrix = useMemo(() => new Matrix4().makeScale(scale, scale, scale).multiply(workstationToScreen(resources, w)), [resources, scale, w]);
  const supportY = resources.supportY + w.deskPosition.y;
  const deskWidth = resources.deskSize.x * w.deskScale.x;
  const deskDepth = resources.deskSize.z * w.deskScale.z;
  const degrees = (r: { x: number; y: number; z: number }): [number, number, number] => [r.x, r.y, r.z].map(MathUtils.degToRad) as [number, number, number];
  return <group name="WorkstationEnvironment" matrix={matrix} matrixAutoUpdate={false}>
    <group name="MainDesk">
      <primitive object={resources.deskModel} position={[w.deskPosition.x, supportY, w.deskPosition.z]} scale={[w.deskScale.x, w.deskScale.y, w.deskScale.z]} />
      <group name="DeskLegs">{[-1, 1].flatMap(x => [-1, 1].map(z => <Block key={`${x}:${z}`} size={[0.038, 0.68, 0.038]} position={[w.deskPosition.x + x * (deskWidth / 2 - 0.065), supportY - 0.38, w.deskPosition.z + z * (deskDepth / 2 - 0.08)]} color="#353a37" />))}</group>
      <primitive object={resources.keyboardModel} position={[w.keyboardPosition.x, supportY + w.keyboardPosition.y, w.keyboardPosition.z]} rotation={degrees(w.keyboardRotation)} scale={w.keyboardScale} />
      <LampPowerContext.Provider value={lamp.setPower}>
        <DesktopProxies supportY={supportY} worldScale={scale} portrait={portrait} />
      </LampPowerContext.Provider>
    </group>
    {lighting.mode === "day" && !portrait && journey?.contact && <StudioFloor surfaceY={supportY} />}
    {portrait && <DeskFloor surfaceY={supportY} centerX={w.deskPosition.x} frontZ={w.deskPosition.z + deskDepth / 2} />}
    <MusicCabinet supportY={supportY}>
      {journey?.contact && <Sleeve contact={journey.contact} model={resources.turntableModel} />}
      <primitive object={resources.turntableModel} position={[w.turntablePosition.x, w.turntablePosition.y, w.turntablePosition.z]} rotation={degrees(w.turntableRotation)} scale={w.turntableScale} />
    </MusicCabinet>
    <WallProxies supportY={supportY} portrait={portrait} />
    <Block name="Floor" size={[CONFIG.workstation.WALL_SIZE.x, 0.04, 6]} position={[0, supportY - 0.74, 0]} color="#51554f" />
    <WorkstationLighting power={lamp.power} supportY={supportY} scale={scale} portrait={portrait} deskWidth={deskWidth} deskDepth={deskDepth} models={resources} />
  </group>;
}
