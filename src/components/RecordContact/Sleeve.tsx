"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Matrix4, type Mesh, type Object3D } from "three";
import type { Journey } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { pressVinyl, printContact, printLabel } from "./print";

const width = .293;
const height = width * 1.25;
const flat = -Math.PI / 2;

function pixelPlane(w: number, h: number, px: number, py: number) {
  return new Matrix4().set(
    w / px, 0, 0, -w/2,
    0, -h / py, 0, h/2,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
}

const paperPlane = pixelPlane(width, height, 800, 1000);
const vinylPlane = pixelPlane(.298, .298, 400, 400);

export function Sleeve({ contact, model }: { contact: NonNullable<Journey["contact"]>; model: Object3D }) {
  const narrow = useThree(s => 1 - MathUtils.smoothstep(s.size.width / s.size.height, .52, 1.42));
  const page = useRef<Mesh>(null);
  const disc = useRef<Mesh>(null);
  const label = useRef<Mesh>(null);
  const { workstation: w } = useDebugSettings();
  const { x, y, z } = w.turntablePosition;
  const arm = useMemo(() => model.getObjectByName("Tonearm_Pivot"), [model]);
  const [stock, vinyl, print] = useMemo(() => [printContact(), pressVinyl(), printLabel()], []);
  const projection = useMemo(() => new Matrix4(), []);
  const previous = useMemo(() => new Matrix4(), []);
  const screen = useMemo(() => new Matrix4(), []);
  const { player } = contact;
  useEffect(() => () => {
    stock.dispose();
    vinyl.dispose();
    print.dispose();
  }, [stock, vinyl, print]);
  useEffect(() => () => { arm?.rotation.set(0,0,0); }, [arm]);

  useFrame(({camera, size}, dt) => {
    const links = contact.links.current;
    const button = player.button;
    if (!links || !button || !page.current || !disc.current || !label.current) return;
    const hidden = contact.progress < .72 || isCaseStudyActive();
    const changed = links.hidden !== hidden || button.hidden !== hidden;
    if (changed) {
      links.toggleAttribute("hidden", hidden);
      button.toggleAttribute("hidden", hidden);
    }
    if (hidden) player.stop();
    player.advance(Math.min(dt,.1), contact.reduced);
    label.current.rotation.z = player.rotation;
    arm?.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    if (hidden) return;
    const x = size.width/2, y = size.height/2;
    projection.set(x,0,0,x, 0,-y,0,y, 0,0,1,0, 0,0,0,1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    if (!changed && previous.equals(projection)) return;
    previous.copy(projection);
    const align = (node: HTMLElement, mesh: Mesh, plane: Matrix4) => {
      mesh.updateWorldMatrix(true,false);
      screen.multiplyMatrices(projection,mesh.matrixWorld).multiply(plane);
      node.style.setProperty("transform", "matrix3d(" + screen.elements.join(",") + ")");
    };
    align(links,page.current,paperPlane);
    align(button,disc.current,vinylPlane);
  }, .6);

  return <>
    <group position={[-.219, .004, .008]} rotation-y={-.49 - .81 * narrow}>
      <mesh position={[.003,-.002,.003]} rotation-x={flat}>
        <planeGeometry args={[width+.016,height+.012]} />
        <meshBasicMaterial color="#312015" transparent opacity={.5} depthWrite={false} />
      </mesh>
      <mesh rotation-y={-.057} position={[-.003,0,-.004]}>
        <boxGeometry args={[width+.007,.004,height+.009]} />
        <meshStandardMaterial color="#d1411a" roughness={.95} />
      </mesh>
      <mesh ref={page} rotation-x={flat} position-y={.0026}>
        <planeGeometry args={[width,height]} />
        <meshBasicMaterial map={stock} toneMapped={false} />
      </mesh>
    </group>
    <group position={[x,y,z]} scale={w.turntableScale} rotation-y={w.turntableRotation.y*Math.PI/180}>
      <mesh ref={disc} position={[-.015,.064,-.009]} rotation-x={flat}>
        <circleGeometry args={[.149,80]} />
        <meshBasicMaterial map={vinyl} toneMapped={false} />
        <mesh ref={label} position-z={.0004}>
          <circleGeometry args={[.049,56]} />
          <meshBasicMaterial map={print} toneMapped={false} />
        </mesh>
      </mesh>
    </group>
  </>;
}
