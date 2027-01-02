import { Vector3, Vector4, type Mesh, type WebGLProgramParametersWithUniforms } from "three";
import { BYLINE, QUOTE, QUOTE_MOTION, type QuoteStudy } from "@/config/studyQuote";
import { applyCurlShader } from "@/lib/detailsCurl";
import { readTextBounds } from "@/lib/textBounds";

const ink = `
float x = (vQuotePoint.x - uQuoteLine.x) * uQuoteLine.y;
float paper = uQuoteLine.w;
float t = uQuoteLine.z;
float feather = uQuoteStyle.x;
float exposure;
if (uQuoteStyle.z > 0.0) {
  vec4 passed = step(uQuoteSpaces, vec4(vQuotePoint.x));
  float word = dot(passed, vec4(1.0));
  exposure = smoothstep(0.0, 1.0, t * uQuoteStyle.z - word);
} else {
  float prism = uQuoteStyle.y * 4.0 * t * (1.0 - t);
  float edge = mix(-feather, 1.0 + feather, t);
  float distance = edge - x + prism * vQuotePoint.y * uQuoteLine.y * ${QUOTE_MOTION.slope};
  exposure = smoothstep(-feather, feather, distance);
  if (prism > 0.0) {
    vec3 band = vec3(${QUOTE_MOTION.spectrum.join(", ")});
    vec3 light = 1.0 - smoothstep(vec3(0.0), band, abs(vec3(distance) + vec3(0.014, 0.0, -0.014)));
    vec3 tint = outgoingLight.g > 0.5 ? vec3(0.45, 0.79, 1.3) : vec3(0.08, 0.31, 0.93);
    outgoingLight = mix(outgoingLight, tint, light * prism * ${QUOTE_MOTION.gain});
  }
}
diffuseColor.a *= mix(paper, 1.0, exposure);
#include <opaque_fragment>
`;

type LetterMesh = Mesh & { textRenderInfo?: { caretPositions?: Float32Array } };

export function createQuoteInk(study: QuoteStudy | "byline") {
  const { feather, base } = study === "byline" ? BYLINE : QUOTE[study];
  const line = new Vector4(0, 1, 0, base);
  const style = new Vector3(feather, Number(study === "prism"), 0);
  const spaces = new Vector4();

  function compile(shader: WebGLProgramParametersWithUniforms) {
    if (study !== "byline") applyCurlShader(shader);
    shader.uniforms.uQuoteLine = { value: line };
    shader.uniforms.uQuoteStyle = { value: style };
    shader.uniforms.uQuoteSpaces = { value: spaces };
    shader.vertexShader = "varying vec2 vQuotePoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n  vQuotePoint = transformed.xy;",
    );
    shader.fragmentShader = `
      varying vec2 vQuotePoint;
      uniform vec4 uQuoteLine;
      uniform vec3 uQuoteStyle;
      uniform vec4 uQuoteSpaces;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", ink);
  }

  function span(left: number, right: number) {
    line.x = left;
    line.y = 1 / (right - left);
  }

  function measure(mesh: LetterMesh, text: string) {
    const bounds = readTextBounds(mesh);
    if (!bounds) return;
    span(bounds.minX, bounds.maxX);
    const caret = mesh.textRenderInfo?.caretPositions;
    if (study !== "column" || !caret) return;
    spaces.setScalar(bounds.maxX + 1);
    let count = 0;
    for (let i = 0; i < text.length && count < 4; i++) {
      if (text[i] === " ") spaces.setComponent(count++, (caret[i * 4] + caret[i * 4 + 1]) / 2);
    }
    style.z = count + 1;
  }

  function expose(progress: number) {
    line.z = progress;
  }

  return { expose, measure, compile, span };
}
