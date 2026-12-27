import { useTexture } from "@react-three/drei";
import { SRGBColorSpace, type Texture } from "three";

export const LINK_ARROW_URL = "/link_arrow.svg";

function setColorSpace(texture: Texture) {
  if (texture.colorSpace === SRGBColorSpace) return;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
}

export function useColorTexture(url: string) {
  return useTexture(url, setColorSpace);
}
