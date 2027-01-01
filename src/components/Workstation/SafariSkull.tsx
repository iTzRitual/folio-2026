import { useGLTF } from "@react-three/drei";
import { useEffect } from "react";
import { Euler, Mesh, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { DEBUG_DEFAULTS } from "@/config/debugSettings";
import type { Passage } from "@/lib/crtApps/editionMotion";

export function SafariSkull({ passage }: { passage: Passage }) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  useEffect(() => {
    if (!(nodes.Sphere instanceof Mesh)) return;
    const geometry = nodes.Sphere.geometry;
    const pos = geometry.getAttribute("position");
    const normals = geometry.getAttribute("normal");
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new Vector3());
    const { x, y, z } = DEBUG_DEFAULTS.skullRotation;
    const rotation = new Euler(x, y, z);
    const v = new Vector3();
    const count = Math.min(7800, pos.count);
    const points = new Float32Array(count * 6);
    let extent = 0;
    for (let i = 0; i < count; i++) {
      const index = Math.floor(i * pos.count / count);
      v.fromBufferAttribute(pos, index).sub(center).applyEuler(rotation).toArray(points, i * 6);
      extent = Math.max(extent, Math.abs(v.y));
      if (normals) v.fromBufferAttribute(normals, index).applyEuler(rotation);
      v.normalize().toArray(points, i * 6 + 3);
    }
    for (let i = 0; i < points.length; i++) if (i % 6 < 3) points[i] /= extent;
    return passage.attach(points);
  }, [nodes, passage]);
  return null;
}
