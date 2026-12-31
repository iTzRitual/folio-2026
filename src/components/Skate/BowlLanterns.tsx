import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { AdditiveBlending, Color, MathUtils, SpriteMaterial, Uniform, type Group, type MeshBasicMaterial, type Texture } from "three";
import { BOWL_LIGHTING as light } from "@/config/bowlLighting";
import { KLODZKO } from "@/config/skateKlodzko";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { bowlLanterns, bowlOrigin, lightBowl } from "@/lib/skate/bowlLanterns";
import { PARK_LANDINGS } from "@/lib/skate/park";
import { playfieldDefines } from "@/lib/studioMist";
import { bowlLanternModel } from "./BowlLanternModel";

const { unit, lighting: lamp } = KLODZKO;
const tint = new Color(light.color), dark = new Color("#5d5952"), hot = tint.clone().multiplyScalar(2.4);
const noRaycast = () => null;

export function BowlLanterns({ time, halo }: { time: RefObject<number>; halo: Texture }) {
  const { lighting } = useDebugSettings();
  const group = useRef<Group>(null);
  const lens = useRef<MeshBasicMaterial>(null);
  const model = useMemo(() => bowlLanternModel(), []);
  const radiance = useMemo(() => new Uniform(new Color(0)), []);
  const glow = useMemo(() => new SpriteMaterial({
    map: halo, color: tint, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  }), [halo]);

  useLayoutEffect(() => {
    const park = group.current?.parent;
    if (park) return lightBowl(park, radiance);
  }, [radiance]);
  useEffect(() => () => {
    model.body.dispose();
    model.lens.dispose();
    glow.dispose();
  }, [model, glow]);

  useFrame(() => {
    if (!group.current || !lens.current) return;
    const age = time.current - PARK_LANDINGS[1];
    const rise = MathUtils.smootherstep(age, 0, lamp.rise);
    const power = MathUtils.smootherstep(age, lamp.rise * .8, lamp.rise + lamp.warm);
    const emission = power * (lighting.mode === "night" ? 1 : lamp.day);
    group.current.visible = rise > 0;
    group.current.scale.y = unit * rise;
    lens.current.color.copy(dark).lerp(hot, power);
    if (glow.opacity !== light.glow * emission) glow.setValues({ opacity: light.glow * emission });
    radiance.value.copy(tint).multiplyScalar(emission);
  }, .63);

  return <group name="BowlLanterns" ref={group} position={bowlOrigin} scale={unit}>
    <mesh geometry={model.body} raycast={noRaycast}>
      <meshStandardMaterial defines={playfieldDefines} color={lamp.housing} metalness={.44} roughness={.53} />
    </mesh>
    <mesh geometry={model.lens} raycast={noRaycast}>
      <meshBasicMaterial ref={lens} toneMapped={false} />
    </mesh>
    {bowlLanterns.map(({ lens: point, mount }) => <sprite key={mount} position={point} material={glow}
      scale={[light.halo, light.halo * .85, 1]} raycast={noRaycast} renderOrder={2} />)}
  </group>;
}
