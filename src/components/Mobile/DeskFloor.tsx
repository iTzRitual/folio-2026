import { useLoader } from "@react-three/fiber";
import { CONFIG } from "@/config/constants";
import { WorkstationAsset } from "../WorkstationAsset";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";

const desk = CONFIG.mobile.DESK;

export function DeskFloor({ surfaceY, frontZ, centerX }: {
  surfaceY: number;
  frontZ: number;
  centerX: number;
}) {
  const floor = useLoader(WorkstationTextureLoader, desk.FLOOR_URL);
  return (
    <group name="PortraitDesk">
      <mesh name="StudioFloor" raycast={() => null} position={[-.02, surfaceY - .717, .1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.56, 1.6]} />
        <meshBasicMaterial map={floor} toneMapped={false} />
      </mesh>
      <group name="HeadphoneHook" position={[centerX + desk.HOOK_X, surfaceY, frontZ]}>
        <WorkstationAsset url={desk.HEADPHONES_URL} intensity={CONFIG.workstation.MOUSE_ENV_INTENSITY} />
      </group>
    </group>
  );
}
