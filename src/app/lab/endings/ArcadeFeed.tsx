import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { CanvasTexture, MathUtils, MeshBasicMaterial, NearestFilter, SRGBColorSpace, type BufferGeometry } from "three";

export function ArcadeFeed({ geometry, screen, scroll }: {
  geometry: BufferGeometry;
  screen: RefObject<HTMLCanvasElement | null>;
  scroll: RefObject<number>;
}) {
  const material = useRef<MeshBasicMaterial>(null);
  const texture = useRef<CanvasTexture | null>(null);
  useEffect(() => () => texture.current?.dispose(), []);
  useFrame(() => {
    const ink = material.current;
    const source = screen.current;
    if (!ink) return;
    if (!source || scroll.current < .12 || scroll.current >= .512) {
      ink.visible = false;
      return;
    }
    if (texture.current?.image !== source || texture.current?.userData.width !== source.width || texture.current?.userData.height !== source.height) {
      texture.current?.dispose();
      const next = new CanvasTexture(source);
      next.userData = { width: source.width, height: source.height };
      next.colorSpace = SRGBColorSpace;
      next.minFilter = next.magFilter = NearestFilter;
      next.generateMipmaps = false;
      texture.current = ink.map = next;
      ink.needsUpdate = true;
    }
    ink.visible = true;
    ink.opacity = MathUtils.smoothstep(scroll.current, .12, .23);
    if (ink.map) ink.map.needsUpdate = true;
  });
  return (
    <mesh geometry={geometry} renderOrder={99} raycast={() => null} frustumCulled={false}>
      <meshBasicMaterial ref={material} transparent toneMapped={false} depthTest={false} depthWrite={false} />
    </mesh>
  );
}
