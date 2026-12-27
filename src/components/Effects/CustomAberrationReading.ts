import { Uniform, Vector4 } from "three";
import { CONFIG } from "@/config/constants";
import { READING } from "@/config/studyReveal";
import type { HeroLayoutContextType } from "@/context/HeroLayoutContext";
import type { useSceneMotion } from "@/context/SceneMotionContext";
import { detailsEntryOffset } from "@/lib/detailsLayout";

const source = `
uniform vec4 u_readingSampling;
highp vec2 sampleBase;
highp float sampleGain;

vec4 inputSample(vec2 uv) {
    return texture2D(inputBuffer, sampleBase + uv * sampleGain);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float feather = u_readingSampling.x * 0.5;
    float header = 1.0 - smoothstep(0.0, feather, 1.0 - uv.y - u_readingSampling.x);
    float sheet = smoothstep(0.0, feather, u_readingSampling.z - uv.y);
    sampleGain = mix(mix(1.0, u_readingSampling.w, sheet), u_readingSampling.y, header);
    sampleBase = uv * (1.0 - sampleGain);
    outputColor = applyCustomAberration(uv);
}
`;

export function createReadingSampling() {
  const uniform = new Uniform(new Vector4());
  const { headerSplitPx, radiusEm, sheetSplitPx } = READING.aberration;

  function update(
    layout: HeroLayoutContextType,
    headerFontSize: number,
    progress: number,
    motion: ReturnType<typeof useSceneMotion>,
    pointerGain: number,
    scrollSplit: number,
  ) {
    const { width, height } = layout.size;
    const em = (layout.rightX - layout.leftX) * headerFontSize / layout.pxTo3DWidth;
    const headerBottom = (CONFIG.header.MARGIN_Y_PX + em * radiusEm) / height;
    const titleBottom = 0.5 + layout.titleSettledBottomY / layout.viewport.height;
    const sheetTop = titleBottom - detailsEntryOffset(1, progress);
    const halfCell = width / (2 * CONFIG.customAberration.COLUMNS * height);
    const nearHeader = 1 - motion.pointerRef.current.y < headerBottom + 0.15 + halfCell;
    const { x, y } = motion.pointerVelocityRef.current;
    const pointer = nearHeader ? Math.hypot(x * width, y * height) * pointerGain * 1.5 : 0;
    const scroll = Math.abs(motion.scrollVelocityRef.current * scrollSplit) * height;
    const headerGain = headerSplitPx / Math.hypot(headerSplitPx, 2 * (pointer + scroll));
    const sheetGain = sheetSplitPx / Math.hypot(sheetSplitPx, 2 * scroll);
    uniform.value.set(headerBottom, headerGain, sheetTop, sheetGain);
  }

  return { source, uniform, update };
}

export type ReadingSampling = ReturnType<typeof createReadingSampling>;
