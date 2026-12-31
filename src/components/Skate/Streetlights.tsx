import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending, CanvasTexture, Color, Group, MathUtils,
  MeshBasicMaterial, Object3D, SpotLight, SpriteMaterial,
} from "three";
import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { streetlights } from "@/lib/skate/klodzkoPlan";
import { PARK_LANDINGS } from "@/lib/skate/park";
import { BowlLanterns } from "./BowlLanterns";
import { streetlightModel } from "./StreetlightModel";

const { unit, lighting: lamp } = KLODZKO;
const { height, reach } = lamp;
const dark = new Color("#5d5952"), hot = new Color(lamp.color).multiplyScalar(2.4);
const noRaycast = () => null;

function lightModel() {
  const { body, lens } = streetlightModel();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "white");
  glow.addColorStop(.21, "rgba(255,255,255,.43)");
  glow.addColorStop(.5, "rgba(255,255,255,.11)");
  glow.addColorStop(1, "transparent");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  const halo = new CanvasTexture(canvas);
  return { body, lens, halo };
}

function Lantern({ index, time, model }: {
  index: number; time: RefObject<number>; model: ReturnType<typeof lightModel>;
}) {
  const { lighting } = useDebugSettings();
  const pole = useRef<Group>(null);
  const lens = useRef<MeshBasicMaterial>(null);
  const halo = useRef<SpriteMaterial>(null);
  const spot = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const { x, z, bottom } = streetlights[index];
  useFrame(() => {
    if (!pole.current || !spot.current || !lens.current || !halo.current) return;
    const age = time.current - PARK_LANDINGS[1] - index * lamp.stagger;
    const rise = MathUtils.smootherstep(age, 0, lamp.rise);
    const power = MathUtils.smootherstep(age, lamp.rise * .8, lamp.rise + lamp.warm);
    const scale = pole.current.parent!.matrixWorld.getMaxScaleOnAxis();
    const emission = power * (lighting.mode === "night" ? 1 : lamp.day);
    pole.current.visible = rise > 0;
    pole.current.scale.y = rise;
    lens.current.color.copy(dark).lerp(hot, power);
    halo.current.opacity = emission * .32;
    spot.current.distance = lamp.range * scale;
    spot.current.intensity = emission * lamp.power * scale * scale;
  }, .63);

  return <group name="ParkStreetlight" position={[x, bottom, z]} scale={unit}>
    <group ref={pole}>
      <mesh geometry={model.body} raycast={noRaycast}>
        <meshStandardMaterial color={lamp.housing} metalness={.44} roughness={.53} />
      </mesh>
      <mesh geometry={model.lens} raycast={noRaycast}>
        <meshBasicMaterial ref={lens} toneMapped={false} />
      </mesh>
      <sprite position={[-reach, height - .12, 0]} scale={[2.4, 2, 1]} raycast={noRaycast} renderOrder={2}>
        <spriteMaterial ref={halo} map={model.halo} color={lamp.color} transparent depthWrite={false}
          blending={AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
    <primitive object={target} position={[-reach - 1.65, 0, 0]} />
    <spotLight ref={spot} position={[-reach, height - .14, 0]} color={lamp.color} intensity={0}
      onUpdate={light => light.layers.enable(CONFIG.mobile.PHONE.LAYER)}
      target={target} angle={lamp.spread} penumbra={lamp.penumbra} />
  </group>;
}

export function Streetlights({ time }: { time: RefObject<number> }) {
  const model = useMemo(() => lightModel(), []);
  useEffect(() => () => {
    model.body.dispose();
    model.lens.dispose();
    model.halo.dispose();
  }, [model]);
  return <>
    {streetlights.map(({ z }, i) => <Lantern key={z} index={i} time={time} model={model} />)}
    <BowlLanterns time={time} halo={model.halo} />
  </>;
}
