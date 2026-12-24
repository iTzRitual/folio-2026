import { useGLTF } from "@react-three/drei";
import { createContext, useContext, useEffect, useMemo } from "react";
import type { Object3D } from "three";
import type { HandSet } from "./types";
import { handSet } from "./c";

export { handSet as defaultHandSet };

export const HandContext = createContext<HandSet>(handSet);

function useGrip<T extends { dispose(): void }>(url: string | undefined, create: (model?: Object3D) => T) {
  const [asset] = useGLTF(url ? [url] : []);
  const grip = useMemo(() => create(asset?.scene), [asset, create]);
  useEffect(() => () => grip.dispose(), [grip]);
  return grip;
}

export function usePaperHand() {
  const set = useContext(HandContext);
  return useGrip(set.paperUrl, set.createPaper);
}

export function usePhoneGrip() {
  const set = useContext(HandContext);
  return useGrip(set.phoneUrl, set.createPhone);
}
