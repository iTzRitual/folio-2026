import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector2 } from "three";
import { CONFIG } from "@/config/constants";
import { POST_MOTION } from "@/config/projectPost";
import { STUDY_REVEAL } from "@/config/studyReveal";
import { roundedCurlShader } from "@/lib/revealBlockShader";
import { wipePhase, wipeScale } from "@/lib/revealWipe";
import { curlBlockRect } from "../DetailsScene/CurlRevealBlock";
import type { Print } from "./print";

export function createLineWipe(parent: Mesh<PlaneGeometry, MeshBasicMaterial>, print: Print, unit: number,
  fold: { value: number }, row: number) {
  const inset = print.padding ?? 0;
  const x = (print.width / 2 - inset) * unit;
  const y = (print.height / 2 - inset) * unit;
  const { width, height, leftEdge } = curlBlockRect({ minX: -x, maxX: x, minY: -y, maxY: y });
  const settings = CONFIG.detailsReveal;
  const radius = Math.min(settings.BLOCK_RADIUS_PX * unit, width / 2, height / 2);
  const rounded = roundedCurlShader({ value: new Vector2(radius / width, radius / height) });
  const material = new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  material.onBeforeCompile = shader => {
    rounded(shader);
    shader.uniforms.uCurlFoldY = fold;
    shader.uniforms.uCurlDim = { value: 0 };
  };
  const block = new Mesh(new PlaneGeometry(width, height, 1, settings.BLOCK_SEGMENTS), material);
  block.frustumCulled = false;
  block.renderOrder = POST_MOTION.textOrder + 1;
  block.visible = false;
  parent.add(block);
  parent.material.visible = false;
  const delay = Math.min(row * CONFIG.detailsTimings.BODY_STAGGER_STEP * STUDY_REVEAL.lead, STUDY_REVEAL.maxDelay);
  let start = -1;
  return {
    update(now: number, top: number, hint: string, settled: boolean) {
      if (start < 0 && top < POST_MOTION.wipeAt) start = now;
      if (start < 0) return false;
      const phase = settled ? 2 : wipePhase(now - start - delay, STUDY_REVEAL.cover, STUDY_REVEAL.uncover);
      parent.material.visible = phase >= 1;
      if (phase >= 2) return true;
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
