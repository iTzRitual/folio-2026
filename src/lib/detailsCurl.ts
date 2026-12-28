import type { WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";

export const curlUniforms: Record<string, { value: number }> = {
    uCurlFoldY: { value: 0 },
    uCurlBottomY: { value: -1e6 },
    uCurlSheetZ: { value: CONFIG.scene.DETAILS_GROUP_Z },
    uCurlRadius: { value: 1 },
    uCurlMaxAngle: { value: CONFIG.detailsCurl.MAX_ANGLE },
    uCurlBend: { value: 1 },
    uCurlFadeStart: { value: 0 },
    uCurlFadeEndRise: { value: 1 },
    uCurlFadeEndDrop: { value: 1 },
    // 0 → 1 over everything riding the sheet. The case study's flight raises it
    // to clear the list out of a frame it is about to magnify; the preview
    // plate opts out of the fade and so is never touched by it.
    uCurlDim: { value: 0 },
};

const curlFadeSpans = { start: 0, endRise: 1, endDrop: 1 };

export interface CurlSettings {
    foldOffsetMult: number;
    bottomOffsetMult: number;
    radiusMult: number;
    maxAngle: number;
    fadeAngleStart: number;
    fadeAngleEnd: number;
    bend: number;
}

export function applyCurlSettings(
    viewportHeight: number,
    titleSettledBottomY: number,
    contentRestY: number,
    settings: CurlSettings,
) {
    const radius = Math.max(viewportHeight * settings.radiusMult, 0.0001);

    curlUniforms.uCurlRadius.value = radius;
    curlUniforms.uCurlFoldY.value =
        Math.max(
            contentRestY,
            titleSettledBottomY - settings.fadeAngleEnd * radius,
        ) +
        viewportHeight * settings.foldOffsetMult;
    const maxDescent = radius * Math.sin(Math.min(settings.maxAngle, Math.PI / 2));
    curlUniforms.uCurlBottomY.value =
        -viewportHeight / 2 +
        maxDescent +
        viewportHeight * settings.bottomOffsetMult;
    curlUniforms.uCurlMaxAngle.value = settings.maxAngle;
    curlUniforms.uCurlBend.value = settings.bend;

    const fadeStart = settings.fadeAngleStart * radius;
    const fadeEndRise = Math.max(settings.fadeAngleEnd * radius, fadeStart + 1e-4);
    const fadeEndDrop = Math.max(settings.maxAngle * radius, fadeStart + 1e-4);

    curlUniforms.uCurlFadeStart.value = fadeStart;
    curlUniforms.uCurlFadeEndRise.value = fadeEndRise;
    curlUniforms.uCurlFadeEndDrop.value = fadeEndDrop;
    curlFadeSpans.start = fadeStart;
    curlFadeSpans.endRise = fadeEndRise;
    curlFadeSpans.endDrop = fadeEndDrop;
}

export const SHEET_CURL_GLSL = /* glsl */ `
uniform float uCurlFoldY;
uniform float uCurlBottomY;
uniform float uCurlSheetZ;
uniform float uCurlRadius;
uniform float uCurlMaxAngle;
uniform float uCurlBend;
uniform float uCurlFadeStart;
uniform float uCurlFadeEndRise;
uniform float uCurlFadeEndDrop;

vec2 sheetCurlOffset(vec3 curlWorld, out float opacity) {
  vec2 offset = vec2(0.0);
  float curlRise = curlWorld.y - uCurlFoldY;
  float curlDrop = uCurlBottomY - curlWorld.y;
  float curlLift = curlWorld.z - uCurlSheetZ;

  if (curlRise > 0.0) {
    float curlTheta = min(curlRise / uCurlRadius, uCurlMaxAngle);
    float curlArm = uCurlRadius + curlLift;
    offset.x = uCurlFoldY + curlArm * sin(curlTheta) - curlWorld.y;
    offset.y = curlArm * cos(curlTheta) - uCurlRadius - curlLift;
  } else if (curlDrop > 0.0) {
    float curlTheta = min(curlDrop / uCurlRadius, uCurlMaxAngle);
    float curlArm = uCurlRadius - curlLift;
    offset.x = uCurlBottomY - curlArm * sin(curlTheta) - curlWorld.y;
    offset.y = uCurlRadius - curlArm * cos(curlTheta) - curlLift;
  }

  float curlPast = max(curlRise, curlDrop);
  float curlFadeEnd =
    curlRise > 0.0 ? uCurlFadeEndRise : uCurlFadeEndDrop;
  opacity = 1.0 - smoothstep(uCurlFadeStart, curlFadeEnd, curlPast);
  return offset * uCurlBend;
}
`;

const CURL_DEFS = SHEET_CURL_GLSL + `
varying float vCurlFade;
`;

const CURL_BODY = /* glsl */ `
#include <begin_vertex>
{
  vec4 curlWorld = modelMatrix * vec4(transformed, 1.0);
  transformed.yz += sheetCurlOffset(curlWorld.xyz, vCurlFade);
}
`;

/**
 * `fade` opts out of the alpha falloff the curl carries, for a plate that is
 * covered by the gradient scrim instead of dissolving into it.
 */
export function applyCurlShader(
    shader: WebGLProgramParametersWithUniforms,
    fade = true,
) {
    shader.uniforms.uCurlFoldY = curlUniforms.uCurlFoldY;
    shader.uniforms.uCurlBottomY = curlUniforms.uCurlBottomY;
    shader.uniforms.uCurlSheetZ = curlUniforms.uCurlSheetZ;
    shader.uniforms.uCurlRadius = curlUniforms.uCurlRadius;
    shader.uniforms.uCurlMaxAngle = curlUniforms.uCurlMaxAngle;
    shader.uniforms.uCurlBend = curlUniforms.uCurlBend;
    shader.uniforms.uCurlFadeStart = curlUniforms.uCurlFadeStart;
    shader.uniforms.uCurlFadeEndRise = curlUniforms.uCurlFadeEndRise;
    shader.uniforms.uCurlFadeEndDrop = curlUniforms.uCurlFadeEndDrop;
    shader.uniforms.uCurlFadePower = { value: 1 };

    shader.vertexShader = CURL_DEFS + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        CURL_BODY,
    );

    if (!fade) return;

    shader.uniforms.uCurlDim = curlUniforms.uCurlDim;
    shader.fragmentShader = CURL_SHADE_FRAGMENT_DEFS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        CURL_SHADE_FRAGMENT_BODY,
    );
}

const CURL_SHADE_FRAGMENT_DEFS = /* glsl */ `
uniform float uCurlFadePower;
uniform float uCurlDim;
varying float vCurlFade;
`;

const CURL_SHADE_FRAGMENT_BODY = /* glsl */ `
diffuseColor.a *= pow(max(vCurlFade, 0.0), uCurlFadePower) * (1.0 - uCurlDim);
#include <opaque_fragment>
`;

export function curlFadePowerShader(power: number) {
    return (shader: WebGLProgramParametersWithUniforms) => {
        applyCurlShader(shader);
        shader.uniforms.uCurlFadePower.value = power;
    };
}

export function curlAngle(worldY: number) {
    const rise = worldY - curlUniforms.uCurlFoldY.value;
    if (rise <= 0) return 0;
    return Math.min(
        rise / curlUniforms.uCurlRadius.value,
        curlUniforms.uCurlMaxAngle.value,
    );
}

export function curlBottomAngle(worldY: number) {
    const drop = curlUniforms.uCurlBottomY.value - worldY;
    if (drop <= 0) return 0;
    return Math.min(
        drop / curlUniforms.uCurlRadius.value,
        curlUniforms.uCurlMaxAngle.value,
    );
}

export function curlRowTransform(worldY: number) {
    const radius = curlUniforms.uCurlRadius.value;
    const topAngle = curlAngle(worldY);
    if (topAngle > 0) {
        return {
            dy: curlUniforms.uCurlFoldY.value + radius * Math.sin(topAngle) - worldY,
            dz: radius * Math.cos(topAngle) - radius,
            angle: topAngle,
        };
    }
    const bottomAngle = curlBottomAngle(worldY);
    if (bottomAngle > 0) {
        return {
            dy:
                curlUniforms.uCurlBottomY.value -
                radius * Math.sin(bottomAngle) -
                worldY,
            dz: radius - radius * Math.cos(bottomAngle),
            angle: bottomAngle,
        };
    }
    return { dy: 0, dz: 0, angle: 0 };
}

function fadeOverSpan(distance: number, end: number) {
    const { start } = curlFadeSpans;
    if (distance <= start) return 1;
    if (distance >= end) return 0;
    return 1 - (distance - start) / (end - start);
}

export function curlRiseOpacity(worldY: number) {
    const rise = worldY - curlUniforms.uCurlFoldY.value;
    if (rise <= 0) return 1;
    return fadeOverSpan(rise, curlFadeSpans.endRise);
}

/**
 * Height at which the top edge fade reaches full cover. Anything drawn above it
 * is hidden by the gradient anyway, so it is where the model can be cut without
 * the cut showing.
 */
export function curlScrimCoverY() {
    return (
        curlUniforms.uCurlFoldY.value +
        curlUniforms.uCurlRadius.value * CONFIG.detailsCurl.EDGE_FADE_TOP_MULT
    );
}

export function curlDropOpacity(worldY: number) {
    const drop = curlUniforms.uCurlBottomY.value - worldY;
    if (drop <= 0) return 1;
    return fadeOverSpan(drop, curlFadeSpans.endDrop);
}
