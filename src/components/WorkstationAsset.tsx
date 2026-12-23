"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useEnvironment, useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Mesh, MeshStandardMaterial, PMREMGenerator, type Material, type WebGLRenderer, type WebGLRenderTarget, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";

const environments = new WeakMap<WebGLRenderer, Map<Texture, { target: WebGLRenderTarget; users: number }>>();

type WorkstationAssetProps = {
  url: string;
  intensity: Record<"day" | "night", number>;
  envRotation?: readonly [number, number, number];
  filterDetailMaps?: boolean;
};

function acquireEnvironment(gl: WebGLRenderer, texture: Texture) {
  const maps = environments.get(gl) ?? new Map<Texture, { target: WebGLRenderTarget; users: number }>();
  environments.set(gl, maps);
  let entry = maps.get(texture);
  if (!entry) {
    const generator = new PMREMGenerator(gl);
    entry = { target: generator.fromEquirectangular(texture), users: 0 };
    generator.dispose();
    maps.set(texture, entry);
  }
  const shared = entry;
  shared.users++;
  return {
    texture: shared.target.texture,
    release() {
      if (--shared.users === 0) {
        maps.delete(texture);
        shared.target.dispose();
      }
    },
  };
}

function applyEnvironment(materials: Material[], texture: Texture, anisotropy: number, filterDetailMaps: boolean) {
  for (const material of materials) {
    if (!(material instanceof MeshStandardMaterial)) continue;
    material.setValues({ envMap: texture });
    const maps = filterDetailMaps
      ? [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]
      : [material.map];
    for (const map of maps) {
      if (!map || map.anisotropy === anisotropy) continue;
      map.anisotropy = anisotropy;
      map.needsUpdate = true;
    }
    material.needsUpdate = true;
  }
}

export function WorkstationAsset({ url, intensity, envRotation, filterDetailMaps = false }: WorkstationAssetProps) {
  const { scene } = useGLTF(url);
  const { lighting } = useDebugSettings();
  const gl = useThree(state => state.gl);
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const anisotropy = useThree(state => Math.min(8, state.gl.capabilities.getMaxAnisotropy()));
  const { model, materials } = useMemo(() => {
    const model = scene.clone(true);
    const materials: Material[] = [];
    const copy = (material: Material) => {
      const clone = material.clone();
      if (envRotation && clone instanceof MeshStandardMaterial) clone.envMapRotation.set(...envRotation);
      materials.push(clone);
      return clone;
    };
    model.traverse(object => {
      object.raycast = () => null;
      if (!(object instanceof Mesh)) return;
      object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material);
    });
    return { model, materials };
  }, [scene, envRotation]);
  useLayoutEffect(() => {
    const map = acquireEnvironment(gl, environment);
    applyEnvironment(materials, map.texture, anisotropy, filterDetailMaps);
    return map.release;
  }, [materials, gl, environment, anisotropy, filterDetailMaps]);
  useLayoutEffect(() => {
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial) material.setValues({ envMapIntensity: intensity[lighting.mode] });
    }
  }, [materials, intensity, lighting.mode]);
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials]);
  return <primitive object={model} />;
}
