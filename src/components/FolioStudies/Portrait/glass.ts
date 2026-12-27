import { OPTIC } from "@/config/studyOptic";
import { PORTRAIT } from "@/config/studyPortrait";
import { opticGlass } from "../Optic/glass";

export const portraitVertex = `
uniform vec2 pane;
varying vec2 vPoint;

void main() {
  vec2 size = pane + ${2 * OPTIC.PAD};
  vPoint = (uv - .5) * size;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * size, 0., 1.);
}
`;

export const portraitFragment = opticGlass(`
uniform vec2 pane;
uniform sampler2D uPortrait;
uniform vec3 uCrop;
uniform vec2 uLook;
uniform float uDevelop;

vec3 develop(vec2 p, vec2 split, vec2 pixel, out float ridge) {
  if (uDevelop <= 0.) return exposure(p, split, pixel, ridge);
  float sweep = sin(uDevelop * 3.141593);
  float line = .5 - vPoint.y / pane.y - mix(-.1, 1.1, uDevelop);
  line += sweep * (.044 * sq(vPoint.x) + .015 * vPoint.x);
  float light = lobe(line, .062);
  float wet = 1. - smoothstep(-.037, .037, line);
  vec2 offset = vec2(.09 * vPoint.x, -1.) * light * .046;
  vec3 film = vec3(0.);
  ridge = 0.;
  if (wet < 1.) {
    vec2 uv = (p - offset - vec2(0., pane.y * .5)) * span.x / pane.x + vec2(0., .5);
    film = exposure(uv, split, pixel, ridge);
  }
  if (wet <= 0.) return film;

  vec2 glass = mix(p, vPoint, .86);
  vec2 uv = uCrop.xy + (glass + offset) * vec2(1., .75) / uCrop.z;
  vec2 focus = (uv - vec2(${PORTRAIT.eyes.join(", ")})) * vec2(1., .75);
  float depth = smoothstep(.042, .26, length(focus));
  uv += uLook * depth * ${PORTRAIT.hover};
  vec3 photo = sRGBTransferOETF(texture2D(uPortrait, uv)).rgb;
  float moon = lobe(length(focus + vec2(.117, -.014)), .067);
  float reflection = lobe(uv.x - uv.y * .38 - .35 + uLook.x * .8, .12);
  photo += vec3(.82, .91, 1.) * (moon * .17 + depth * reflection * .048) * length(uLook);
  vec3 prism = vec3(lobe(line + .006, .012), lobe(line, .012), lobe(line - .006, .012));
  ridge += light;
  return mix(film, photo, wet) + prism * .27 + vec3(.064, .072, .084) * light;
}
`) + `
uniform float matte;
void main() {
  gl_FragColor = glassColor(pane, 0., radius, matte);
  #include <colorspace_fragment>
}
`;
