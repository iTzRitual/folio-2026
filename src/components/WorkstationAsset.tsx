"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Mesh, MeshStandardMaterial, type Material } from "three";
import { applyDeskFinish } from "./Workstation/deskFinishes";

export function WorkstationAsset({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const anisotropy = useThree(state => Math.min(8, state.gl.capabilities.getMaxAnisotropy()));
  const { model, materials } = useMemo(() => {
    const model = scene.clone(true);
    const materials = new Map<Material, Material>();
    const copy = (material: Material) => {
      const existing = materials.get(material);
      if (existing) return existing;
      const clone = material.clone();
      applyDeskFinish(clone);
      materials.set(material, clone);
      return clone;
    };
    model.traverse(object => {
      object.raycast = () => null;
      if (!(object instanceof Mesh)) return;
      object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material);
    });
    return { model, materials };
  }, [scene]);
  useLayoutEffect(() => {
    for (const material of materials.values()) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      for (const map of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]) {
        if (!map || map.anisotropy === anisotropy) continue;
        map.anisotropy = anisotropy;
        map.needsUpdate = true;
      }
    }
  }, [materials, anisotropy]);
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials]);
  return <primitive object={model} />;
}
