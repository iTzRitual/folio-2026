import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { MathUtils, Mesh, type Object3D, type BufferGeometry } from "three";
import { CONFIG } from "@/config/constants";
import { gripMaterial } from "../Mobile/gripMaterial";

function createGrip(scene: Object3D) {
  const model = scene.clone(true);
  const material = gripMaterial();
  let bent: BufferGeometry | undefined;
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.raycast = () => null;
    part.material = material;
    if (part.name !== "Grip") return;
    const geometry: BufferGeometry = part.geometry.clone();
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const curl = 1 - MathUtils.smoothstep(x, -31, 8);
      position.setZ(i, z - curl * (10 + .52 * Math.max(0, z)));
    }
    geometry.computeVertexNormals();
    bent = geometry;
    part.geometry = geometry;
    if (part.morphTargetInfluences) part.morphTargetInfluences[0] = -.36;
  });
  return { model, material, bent };
}

export function LetterHand() {
  const { scene } = useGLTF(CONFIG.mobile.PHONE.MODEL_URL);
  const grip = useMemo(() => createGrip(scene), [scene]);
  useEffect(() => () => {
    grip.material.dispose();
    grip.bent?.dispose();
  }, [grip]);
  return <primitive object={grip.model} scale={[-.0011, .0011, .0011]} />;
}
