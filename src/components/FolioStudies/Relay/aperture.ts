import { CONFIG } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { opticGlass } from "../Optic/glass";

export const apertureVertex = `
uniform vec4 uWindow;
varying vec2 vPoint;

void main() {
  vec3 local = position;
  local.x *= (uWindow.x + ${2 * OPTIC.PAD}) / ${CONFIG.projectPreview.ASPECT + 2 * OPTIC.PAD};
  vPoint = local.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.);
}
`;

export const apertureFragment = opticGlass() + `
uniform vec4 uWindow;
uniform vec3 uTouch;
void main() {
  float halfWidth = max(.001, .5 * uWindow.x);
  float inset = span.x - uWindow.x;
  float pan = uWindow.y * inset;
  float r = min(radius + .025 * inset, halfWidth * .85);
  vec4 glass = glassColor(vec2(uWindow.x, 1.), pan, r, 0.);
  float luma = dot(glass.rgb, vec3(.2126, .7152, .0722));
  float rim = smoothstep(halfWidth - .03, halfWidth, abs(vPoint.x));
  float narrow = uWindow.w * (1. - .76 * rim);
  glass.rgb = mix(glass.rgb, vec3(luma) * .28 + glass.rgb * .18, narrow);
  if (uTouch.z > 0.) {
    vec2 d = vPoint - uTouch.xy;
    float lathe = d.x - .28 * d.y;
    float spot = lobe(lathe, .13) * lobe(d.y, .46);
    float sweep = lobe(lathe + .026, .32);
    float wall = max(rim, smoothstep(.47, .5, abs(vPoint.y)));
    glass.rgb += vec3(.64, .83, 1.) * uTouch.z * (.024 * spot + .29 * sweep * wall);
  }
  gl_FragColor = vec4(glass.rgb, glass.a * uWindow.z);
  #include <colorspace_fragment>
}
`;
