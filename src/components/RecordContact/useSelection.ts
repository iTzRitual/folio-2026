import { useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { SRGBColorSpace, Texture } from "three";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";

const empty = () => null;
const inactive = () => () => {};

export function useSelection(enabled = true) {
  const stage = useContext(SceneJourneyContext);
  const player = enabled ? stage?.contact?.player : null;
  return useSyncExternalStore(player?.subscribe ?? inactive, player?.current ?? empty, empty);
}

export function useSleeveTexture(base: Texture, face: "art" | "label") {
  const selection = useSelection();
  const cover = useMemo(() => {
    if (!selection) return null;
    const texture = new Texture(selection[face]);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }, [selection,face]);
  useEffect(() => () => cover?.dispose(), [cover]);
  return cover ?? base;
}
