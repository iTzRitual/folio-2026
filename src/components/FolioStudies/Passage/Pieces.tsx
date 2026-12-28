import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Matrix3, Matrix4, Mesh, ShaderMaterial, type BufferGeometry } from "three";
import { PASSAGE, type Edit } from "@/config/studyPassage";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { cutGlass } from "./cut";
import { focus } from "./focus";
import { burstScene, fractureScene, shardFragment, shardVertex } from "./flight";
import { signalScene } from "./signal";
import { strips } from "./strips";
import type { PiecesProps, Transition } from "./passage";

type GlassMesh = Mesh<BufferGeometry, ShaderMaterial>;

function Pieces({ original }: PiecesProps) {
  const passage = useFolioStudy()?.passage;
  const layer = useRef<{ skull: GlassMesh; mesh: GlassMesh; stream?: ReturnType<typeof strips> } | null>(null);
  const turn = useRef(new Matrix4());

  useLayoutEffect(() => {
    const source = original.current;
    const field = passage?.foreground;
    const signalCut = passage?.signalCut;
    const cut = signalCut ?? passage?.style;
    if (!source || !field || (cut !== "fracture" && cut !== "burst")) return;
    const uniforms = source.material.uniforms;
    const geometry = cutGlass(source.geometry, uniforms.uBounds.value.x, PASSAGE.pieces[cut]);
    const material = new ShaderMaterial({
      defines: signalCut ? { CRT_SHARDS: 1 } : {},
      vertexShader: shardVertex,
      fragmentShader: shardFragment(passage?.edit),
      uniforms: {
        ...uniforms, ...passage.optics,
        uTurn: { value: new Matrix3() },
        uFine: { value: Number(cut === "burst") },
      },
      toneMapped: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    field.add(mesh);
    const stream = passage?.edit === "eject" ? strips(passage.optics) : undefined;
    if (stream) field.add(stream);
    layer.current = { skull: source, mesh, stream };
    return () => {
      source.visible = true;
      layer.current = null;
      field.remove(mesh);
      if (stream) {
        field.remove(stream);
        stream.geometry.dispose();
        stream.material.dispose();
        stream.dispose();
      }
      geometry.dispose();
      material.dispose();
    };
  }, [original, passage]);

  useFrame(() => {
    if (!layer.current || !passage) return;
    const { mesh, skull, stream } = layer.current;
    const crossing = passage.active();
    const active = crossing && !passage.motion.covered && !!skull.parent?.visible;
    skull.visible = !active;
    mesh.visible = !crossing || (active && passage.motion.amount < .96);
    if (stream) {
      const { launch, end } = PASSAGE.rasterStrips;
      stream.visible = !crossing || (active && passage.motion.amount > launch && passage.motion.amount < end);
    }
    if (!active) return;
    skull.updateWorldMatrix(true, false);
    mesh.material.uniforms.uTurn.value.setFromMatrix4(turn.current.extractRotation(skull.matrixWorld));
  }, -.25);

  return null;
}

export function signal(style: "phosphor" | "impulse" | Edit, signalCut: keyof typeof PASSAGE.pieces, pullback = false): Transition {
  const edit = style === "phosphor" || style === "impulse" ? undefined : style;
  return { style, signalCut, edit, pullback, fragment: signalScene(signalCut === "burst", edit), focus, Pieces };
}

export const fracture: Transition = { style: "fracture", fragment: fractureScene, focus, Pieces };
export const burst: Transition = { style: "burst", fragment: burstScene, focus, Pieces };
export const phosphor = signal("phosphor", "fracture");
export const impulse = signal("impulse", "burst");
export const studioEntrance = signal("eject", "burst", true);
