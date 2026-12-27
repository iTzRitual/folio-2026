import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending, CanvasTexture, CatmullRomCurve3, Color, Group, LatheGeometry, MathUtils,
  MeshBasicMaterial, Object3D, SpotLight, SpriteMaterial, TubeGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { streetlights } from "@/lib/skate/klodzkoPlan";
import { PARK_LANDINGS } from "@/lib/skate/park";

const { unit, lighting: lamp } = KLODZKO;
const { height, reach, radius } = lamp;
const dark = new Color("#5d5952"), hot = new Color(lamp.color).multiplyScalar(2.4);
const noRaycast = () => null;

function lightModel() {
  const shaft = new LatheGeometry([
    [0, 0], [radius, 0], [radius, .065], [.106, .09], [.09, .47], [.071, .54],
    [.071, .58], [.065, .59], [.046, height - .59], [.055, height - .58],
    [.055, height - .46], [0, height - .46],
  ].map(([x, y]) => new Vector2(x, y)), 12);
  const arm = new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0, height - .47, 0), new Vector3(-.06, height - .22, 0),
    new Vector3(-.24, height - .055, 0), new Vector3(-.54, height, 0),
    new Vector3(-reach, height + .075, 0),
  ]), 16, .041, 8);
  const hood = new RoundedBoxGeometry(.85, .167, .392, 3, .075).translate(-reach, height + .06, 0);
  const rim = new RoundedBoxGeometry(.765, .055, .378, 2, .026).translate(-reach, height - .02, 0);
  const parts = [shaft.toNonIndexed(), arm.toNonIndexed(), hood, rim];
  const body = mergeGeometries(parts);
  for (const part of [...parts, shaft, arm]) part.dispose();
  const lens = new RoundedBoxGeometry(.684, .094, .315, 3, .046).translate(-reach, height - .077, 0);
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
  return streetlights.map(({ z }, i) => <Lantern key={z} index={i} time={time} model={model} />);
}
