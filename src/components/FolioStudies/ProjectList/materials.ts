import { Vector2, type Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { applyCurlShader } from "@/lib/detailsCurl";

type Program = WebGLProgramParametersWithUniforms;

export function titlePrism(em: number) {
  const sweep = { value: new Vector2(em, -2) };
  const compile = (shader: Program) => {
    applyCurlShader(shader);
    shader.uniforms.uLetterLight = sweep;
    shader.vertexShader = "uniform vec2 uLetterLight;\nvarying float vReflex;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
        #include <begin_vertex>
        float offset = (transformed.x - .32 * transformed.y) / uLetterLight.x - uLetterLight.y;
        float lens = 1. - smoothstep(.0, 1.28, abs(offset));
        transformed.xy += uLetterLight.x * vec2(.103 * offset, .056) * lens;
        vReflex = offset;
      `,
    );
    shader.fragmentShader = "varying float vReflex;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
        float glaze = 1. - smoothstep(.0, .88, abs(vReflex));
        vec3 ice = mix(vec3(.48, .62, .99), vec3(.96, .76, .58), smoothstep(-.4,.32,vReflex));
        float white = step(.5, outgoingLight.r);
        float glint = 1. - smoothstep(.0,.112,abs(vReflex+.08));
        vec3 reflection = mix(ice * mix(.285,.86,white), vec3(.52 + .48 * white), glint);
        outgoingLight = mix(outgoingLight, reflection, glaze);
        #include <opaque_fragment>
      `,
    );
  };
  return { sweep, compile };
}

export function invertOnBand(band: { value: Vector4 }) {
  return (shader: Program) => {
    applyCurlShader(shader);
    shader.uniforms.uIndexBand = band;
    shader.vertexShader = "varying vec2 vIndexPos;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvIndexPos = (modelMatrix * vec4(transformed, 1.)).xy;",
    );
    shader.fragmentShader = "uniform vec4 uIndexBand;\nvarying vec2 vIndexPos;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
        vec2 delta = abs(vIndexPos - uIndexBand.xy);
        float h = uIndexBand.w;
        float radius = length(vec2(max(0., delta.x - uIndexBand.z + h), delta.y));
        float w = max(fwidth(radius), 1e-6);
        float inv = 1. - smoothstep(h - w, h + w, radius);
        outgoingLight = mix(outgoingLight, outgoingLight.r > .5 ? vec3(.012) : vec3(.835), inv);
        #include <opaque_fragment>
      `,
    );
  };
}

export function prismDot(shader: Program) {
  applyCurlShader(shader);
  shader.vertexShader = "varying vec2 vDot;\n" + shader.vertexShader.replace(
    "#include <begin_vertex>",
    "vDot = uv * 2. - 1.;\n#include <begin_vertex>",
  );
  shader.fragmentShader = "varying vec2 vDot;\n" + shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
      float r = length(vDot);
      float edge = fwidth(r);
      float light = step(.5, outgoingLight.r);
      vec3 n = vec3(vDot, sqrt(max(0., 1. - r*r)));
      float gleam = pow(max(0., dot(n, vec3(-.32, .52, .791))), 8.);
      float rim = smoothstep(.62, .99, r);
      float caustic = smoothstep(.24, .93, dot(n.xy, vec2(.37, -.92)));
      vec3 sky = mix(vec3(.029,.04,.145), vec3(.39,.55,1.), light);
      outgoingLight = mix(sky, vec3(.84,.9,1.), gleam + .82 * caustic);
      outgoingLight = mix(outgoingLight, diffuseColor.rgb, .83 * rim);
      diffuseColor.a *= 1. - smoothstep(1.-edge, 1., r);
      #include <opaque_fragment>
    `,
  );
}
