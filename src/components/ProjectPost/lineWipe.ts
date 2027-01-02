import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector2 } from "three";
import { CONFIG } from "@/config/constants";
import { POST_MOTION } from "@/config/projectPost";
import { STUDY_REVEAL } from "@/config/studyReveal";
import { roundedCurlShader } from "@/lib/revealBlockShader";
import { wipePhase, wipeScale } from "@/lib/revealWipe";
import { curlBlockRect } from "../DetailsScene/CurlRevealBlock";
import type { Print } from "./print";

export type WipeProgress = { elapsed: number; delay: number };

export function wipeMaterial(fold: { value: number }, radius = new Vector2(1, 1)) {
  const rounded = roundedCurlShader({ value: radius });
  const material = new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  material.onBeforeCompile = shader => {
    rounded(shader);
    shader.uniforms.uCurlFoldY = fold;
    shader.uniforms.uCurlDim = { value: 0 };
  };
  return material;
}

export function createLineWipe(parent: Mesh<PlaneGeometry, MeshBasicMaterial>, print: Print, unit: number,
  fold: { value: number }, progress: WipeProgress) {
  if (progress.elapsed === Infinity) return null;
  const inset = print.padding ?? 0;
  const x = (print.width / 2 - inset) * unit;
  const y = (print.height / 2 - inset) * unit;
  const { width, height, leftEdge } = curlBlockRect({ minX: -x, maxX: x, minY: -y, maxY: y });
  const settings = CONFIG.detailsReveal;
  const radius = Math.min(settings.BLOCK_RADIUS_PX * unit, width / 2, height / 2);
  const material = wipeMaterial(fold, new Vector2(radius / width, radius / height));
  const block = new Mesh(new PlaneGeometry(width, height, 1, settings.BLOCK_SEGMENTS), material);
  block.frustumCulled = false;
  block.renderOrder = POST_MOTION.textOrder + 1;
  block.visible = false;
  parent.add(block);
  parent.material.visible = false;
  const delay = Math.min(progress.delay * STUDY_REVEAL.lead, STUDY_REVEAL.maxDelay);
  return {
    update(delta: number, ready: boolean, hint: string) {
      if (!ready && progress.elapsed === 0) return false;
      progress.elapsed += Math.min(delta, settings.MAX_FRAME_DELTA);
      const phase = wipePhase(progress.elapsed - delay, STUDY_REVEAL.cover, STUDY_REVEAL.uncover);
      parent.material.visible = phase >= 1;
      if (phase >= 2) {
        progress.elapsed = Infinity;
        return true;
      }
      material.color.set(hint);
      material.opacity = parent.material.opacity;
      const scale = wipeScale(phase, true);
      block.visible = scale > 0;
      block.scale.x = scale;
      block.position.x = leftEdge + width * (phase < 1 ? scale / 2 : 1 - scale / 2);
      return false;
    },
    dispose() {
      block.removeFromParent();
      block.geometry.dispose();
      material.dispose();
    },
  };
}
