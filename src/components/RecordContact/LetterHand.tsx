import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type RefObject } from "react";
import { MathUtils, Mesh, Vector3, type Object3D, type BufferGeometry } from "three";
import { CONFIG } from "@/config/constants";
import { gripMaterial } from "../Mobile/gripMaterial";
import { shapeGrip } from "./letterGrip";

const scale = new Vector3(-1.1, 1.1, 1.1);

function shapeHand(geometry: BufferGeometry) {
  const position = geometry.getAttribute("position");
  const source = geometry.morphAttributes.position?.[0];
  if (!source) return;
  const grip = position.clone();
  const point = new Vector3();
  const start = new Vector3();
  for (let i = 0; i < position.count; i++) {
    start.fromBufferAttribute(position, i);
    const curl = 1 - MathUtils.smoothstep(start.x, -31, 8);
    start.z -= curl * (10 + .52 * Math.max(0, start.z));
    start.addScaledVector(point.fromBufferAttribute(source, i), -.36).multiply(scale);
    shapeGrip(point.copy(start), 0).divide(scale);
    position.setXYZ(i, point.x, point.y, point.z);
    shapeGrip(point.copy(start), 1).divide(scale);
    grip.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.setAttribute("position", grip);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal").clone();
  geometry.setAttribute("position", position);
  geometry.computeVertexNormals();
  geometry.morphTargetsRelative = false;
  geometry.morphAttributes = { position: [grip], normal: [normals] };
}

function createGrip(scene: Object3D) {
  const model = scene.clone(true);
  const material = gripMaterial();
  let bent: BufferGeometry | undefined;
  let weights: number[] | undefined;
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.raycast = () => null;
    part.material = material;
    if (part.name !== "Grip") return;
    const geometry: BufferGeometry = part.geometry.clone();
    shapeHand(geometry);
    bent = geometry;
    part.geometry = geometry;
    weights = part.morphTargetInfluences;
  });
  const hold = (amount: number) => {
    if (weights) weights[0] = amount;
  };
  return { model, material, bent, hold };
}

export function LetterHand({ closure }: { closure: RefObject<number> }) {
  const { scene } = useGLTF(CONFIG.mobile.PHONE.MODEL_URL);
  const grip = useMemo(() => createGrip(scene), [scene]);
  useFrame(() => grip.hold(closure.current), .61);
  useEffect(() => () => {
    grip.material.dispose();
    grip.bent?.dispose();
  }, [grip]);
  return <primitive object={grip.model} scale={[-.0011, .0011, .0011]} />;
}
