import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import type { Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { createLandscapePhone, createPaper, createPhone } from "./grip";

function useGrip<T extends { dispose(): void }>(url: string, create: (model: Object3D) => T) {
  const { scene } = useGLTF(url);
  const grip = useMemo(() => create(scene), [scene, create]);
  useEffect(() => () => grip.dispose(), [grip]);
  return grip;
}

export function usePaperHand() {
  return useGrip(CONFIG.workstation.PAPER.HAND_URL, createPaper);
}

export function usePhoneGrip(landscape = false) {
  return useGrip<ReturnType<typeof createPhone | typeof createLandscapePhone>>(
    CONFIG.mobile.PHONE.MODEL_URL, landscape ? createLandscapePhone : createPhone,
  );
}
