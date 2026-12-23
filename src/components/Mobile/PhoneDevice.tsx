import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { gripMaterial } from "./gripMaterial";

const ignore = () => null;

function shell(w: number, h: number, r: number) {
  const a = w / 2,
    b = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(a - r, b);
  shape.lineTo(-a + r, b);
  shape.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-a, -b + r);
  shape.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  shape.lineTo(a - r, -b);
  shape.absarc(a - r, -b + r, r, Math.PI * 1.5, Math.PI * 2);
  shape.lineTo(a, b - r);
  shape.absarc(a - r, b - r, r, 0, Math.PI / 2);
  return shape;
}

export function PhoneDevice() {
  const edge = useMemo(() => shell(73.5, 153.5, 11.4), []);
  const glass = useMemo(() => shell(73.3, 153.3, 11.4), []);
  return (
    <>
      <mesh position-z={-8.5} raycast={ignore}>
        <extrudeGeometry
          args={[edge, { depth: 7.3, bevelSegments: 4, bevelSize: 0.8, bevelThickness: 0.92, curveSegments: 12 }]}
        />
        <meshStandardMaterial color="#989998" metalness={0.94} roughness={0.29} envMapIntensity={0.85} />
      </mesh>
      <mesh position-z={-0.19} raycast={ignore}>
        <shapeGeometry args={[glass, 16]} />
        <meshStandardMaterial color="#08090c" metalness={0.3} roughness={0.3} envMapIntensity={0.12} />
      </mesh>
      {[
        [1, 22, 18],
        [-1, 27, 11],
        [-1, 12, 11],
        [-1, 44, 6],
      ].map(([side, y, h]) => (
        <mesh key={y} position={[37.6 * side, y, -4.5]} raycast={ignore}>
          <boxGeometry args={[1.15, h, 2.7]} />
          <meshStandardMaterial color="#929593" metalness={0.82} roughness={0.31} />
        </mesh>
      ))}
    </>
  );
}

export function usePhoneGrip() {
  const { scene } = useGLTF(CONFIG.mobile.PHONE.MODEL_URL);
  const grip = useMemo(() => {
    const model = scene.clone(true);
    const joints: number[][] = [];
    const material = gripMaterial();
    model.traverse((o) => {
      o.raycast = ignore;
      if (o instanceof THREE.Mesh) {
        o.material = material;
        if (o.morphTargetInfluences) joints.push(o.morphTargetInfluences);
      }
    });
    const hold = (amount: number) => {
      for (const joint of joints) joint[0] = amount;
    };
    return { model, hold, material };
  }, [scene]);
  useEffect(
    () => () => {
      grip.material.dispose();
    },
    [grip],
  );
  return grip;
}
