import { MathUtils, Vector4, type Mesh, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { READING } from "@/config/studyReveal";
import { applyCurlShader } from "@/lib/detailsCurl";
import type { TextBounds } from "@/lib/textBounds";

const reducedMotion = typeof window === "undefined"
  ? null
  : window.matchMedia("(prefers-reduced-motion: reduce)");

const revealInk = `
if (uReading.w >= 0.0 && vReadingPosition.x >= uReading.z) {
  float x = vReadingPosition.x - vReadingPosition.y * ${READING.slant};
  float distanceToLight = (uReading.x - x) * uReading.y;
  float exposed = smoothstep(-1.0, 0.12, distanceToLight);
  float reflection = 1.0 - smoothstep(0.0, 1.0, abs(distanceToLight - 0.12));
  bool lightInk = outgoingLight.g > 0.5;
  vec3 glint = lightInk ? vec3(0.78, 1.22, 1.72) : vec3(0.025, 0.095, 0.18);
  outgoingLight = mix(outgoingLight, glint, reflection);
  diffuseColor.a *= mix(uReading.w * (lightInk ? ${READING.darkTrace} : ${READING.lightTrace}), 1.0, exposed);
}
#include <opaque_fragment>
`;

type TextMesh = Mesh & { textRenderInfo?: { caretPositions?: Float32Array } };

function createInk() {
  const edge = new Vector4(0, 0, 0, -1);
  let prefix: number | undefined;

  function compile(shader: WebGLProgramParametersWithUniforms) {
    applyCurlShader(shader);
    shader.uniforms.uReading = { value: edge };
    shader.vertexShader = "varying vec2 vReadingPosition;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n  vReadingPosition = transformed.xy;",
    );
    shader.fragmentShader = "varying vec2 vReadingPosition;\nuniform vec4 uReading;\n" +
      shader.fragmentShader.replace("#include <opaque_fragment>", revealInk);
  }

  function measure(mesh: TextMesh, text: string) {
    const separator = text.indexOf(" / ");
    prefix = separator < 0 ? undefined : mesh.textRenderInfo?.caretPositions?.[(separator + 2) * 4];
  }

  function expose(
    bounds: TextBounds,
    unit: number,
    reverse: boolean,
    heading: boolean,
    delay: number,
    elapsed: number,
  ) {
    const start = reverse ? bounds.maxX : prefix ?? bounds.minX;
    const end = reverse ? bounds.minX : bounds.maxX;
    const width = Math.abs(end - start) / unit;
    const stagger = Math.max(0, delay - CONFIG.detailsTimings.BODY_DELAY) * READING.stagger;
    const lead = heading ? 0 : READING.lead + Math.min(stagger, READING.maxDelay);
    const duration = heading ? READING.heading : Math.min(READING.long, READING.short + width / READING.speed);
    const t = MathUtils.clamp((elapsed - lead) / duration, 0, 1);
    if (reducedMotion?.matches || t === 1) {
      edge.w = -1;
      return true;
    }
    const half = READING.widthPx * unit * (reverse ? -0.5 : 0.5);
    const travel = 1 - (1 - t) ** READING.ease;
    const front = MathUtils.lerp(start - half * 2, end + half * 2, travel);
    edge.set(front, 1 / half, prefix ?? bounds.minX - Math.abs(half), MathUtils.smoothstep(elapsed, 0, READING.traceIn));
    return false;
  }

  return { compile, measure, expose };
}

function plateOpacity(elapsed: number) {
  if (reducedMotion?.matches) return 1;
  const t = Math.min(elapsed / READING.plate, 1);
  return 1 - (1 - t) ** 3;
}

export const readingReveal = { createInk, plateOpacity };
