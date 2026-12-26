import { useLoader } from "@react-three/fiber";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { CONFIG } from "@/config/constants";
import { WorkstationAsset } from "../WorkstationAsset";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";

const desk = CONFIG.mobile.DESK;

export function StudioFloor({ surfaceY }: { surfaceY: number }) {
  const floor = useLoader(WorkstationTextureLoader, desk.FLOOR_URL);
  return (
    <mesh name="StudioFloor" raycast={() => null} position={[-.42, surfaceY - .717, .28]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[3.8, 2.04]} />
      <meshBasicMaterial map={floor} toneMapped={false} />
    </mesh>
  );
}

export function DeskFloor({ surfaceY, frontZ, centerX }: {
  surfaceY: number;
  frontZ: number;
  centerX: number;
}) {
  const { lighting } = useDebugSettings();
  return (
    <group name="PortraitDesk">
      {lighting.mode === "day" && <StudioFloor surfaceY={surfaceY} />}
      <group name="HeadphoneHook" position={[centerX + desk.HOOK_X, surfaceY, frontZ]}>
        <WorkstationAsset url={desk.HEADPHONES_URL} intensity={CONFIG.workstation.MOUSE_ENV_INTENSITY} />
      </group>
    </group>
  );
}
