import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { CanvasTexture, SRGBColorSpace, type Group, type MeshBasicMaterial } from "three";
import { CURSORS } from "@/config/studyCursors";
import { applyCurlShader } from "@/lib/detailsCurl";
import type { Gesture } from "./motion";

function pointerTexture(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 240;
  const context = canvas.getContext("2d")!;
  context.scale(4, 4);
  const path = new Path2D("M10 12 Q9 9 12 10 L34 19 Q38 21 34 22 L25 25 L22 34 Q21 38 19 34 Z");
  context.lineJoin = "round";
  context.lineWidth = 3.3;
  context.strokeStyle = "#fff";
  context.shadowColor = "rgba(0,0,0,.4)";
  context.shadowBlur = 12;
  context.shadowOffsetY = 6;
  context.stroke(path);
  context.shadowColor = "transparent";
  context.fillStyle = color;
  context.fill(path);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function Pointer({ index, gesture, em }: { index: number; gesture: Gesture; em: number }) {
  const { color, side } = CURSORS.hands[index];
  const [map] = useState(() => pointerTexture(color));
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  useEffect(() => () => map.dispose(), [map]);

  useFrame(() => {
    const node = group.current;
    if (!node?.parent?.visible || !material.current) return;
    const arrow = gesture.arrows[index];
    node.position.set(arrow.x, arrow.y, 0);
    node.rotation.z = arrow.angle + (side > 0 ? Math.PI : 0);
    node.scale.setScalar(em * arrow.scale);
    material.current.opacity = arrow.opacity;
  });

  return (
    <group ref={group}>
      <mesh position={[1, -1, 0]} raycast={() => null} renderOrder={2}>
        <planeGeometry args={[3, 3]} />
        <meshBasicMaterial ref={material} map={map} transparent depthWrite={false} toneMapped={false}
          onBeforeCompile={applyCurlShader} />
      </mesh>
    </group>
  );
}
