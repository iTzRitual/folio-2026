import { Color } from "three";
import { CONFIG } from "@/config/constants";

const { color, mist, start, end } = CONFIG.workstation.STUDIO_VOID;

const palette = (hex: string) => new Color(hex).toArray().join(", ");
const plane = (i: 0 | 1) => [mist.left[i], mist.top[i], mist.front[i]].join(", ");

export const mistRadiance = `
  vec3 mistColor(vec3 ray) {
    vec3 fold = sin(ray * vec3(5.3, 11.6, 6.7) + ray.zxy * vec3(3.1, -3.2, 2.3));
    float ridge = dot(fold, vec3(.51, .28, .36));
    float elevation = ray.y + .055 + ridge * .065;
    float horizon = exp2(-12. * elevation * elevation);
    float layer = sin(elevation * 25. + 2.3 * ridge + fold.x) * .079 + .18 * ridge;
    float amount = horizon * (.74 + layer) + .055 * (1. - ray.y);
    return mix(vec3(${palette(color)}), vec3(${palette(mist.horizon)}), clamp(amount, 0., 1.));
  }
`;

export const playfieldDefines = { STANDARD: "", STUDIO_PLAYFIELD: 1 };

export const mistVisibility = `
  uniform mat4 viewToWindow;
  uniform float desktopY;
  uniform vec4 mistFrame;
  float studioVisibility(vec3 p, float eyeDistance) {
    float distanceHaze = mistFrame.w * smoothstep(${mist.chase.join(", ")}, eyeDistance);
    #ifdef STUDIO_PLAYFIELD
      return 1. - distanceHaze * mistFrame.z;
    #else
      vec3 roomPoint = vec3(-p.x - mistFrame.x, p.y - desktopY, p.z + mistFrame.y);
      vec3 edges = 1. - smoothstep(vec3(${plane(0)}), vec3(${plane(1)}), roomPoint);
      float visibility = smoothstep(${end}, ${start}, roomPoint.y) * edges.x * edges.y * edges.z;
      return mix(1., visibility * (1. - distanceHaze), mistFrame.z);
    #endif
  }
`;

export const roomMist = `
  if (mistFrame.z > 0.) {
    float density = 1. - studioVisibility(beamPoint, eyeDistance);
    if (density > 0.) {
      vec3 direction = normalize(-vViewPosition * mat3(viewMatrix));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mistColor(direction), density);
    }
  }
`;

export const mistBackground = {
  vertexShader: `
    varying vec3 vRay;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      vRay = world.xyz - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: `
    varying vec3 vRay;
    ${mistRadiance}
    void main() {
      gl_FragColor = vec4(mistColor(normalize(vRay)), 1.);
      #include <colorspace_fragment>
    }
  `,
};
