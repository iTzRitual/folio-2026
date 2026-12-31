import { Mesh, ShaderMaterial } from "three";
import { skylightPanes } from "./PipeGeometry";

const varyings = `
  varying vec3 vSight;
  varying vec3 vNormalLocal;
  varying vec2 vPanel;
`;

const vertexShader = `${varyings}
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.);
    vSight = eye.xyz * mat3(modelViewMatrix);
    vNormalLocal = normal;
    vPanel = uv;
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = `${varyings}
  float band(float distance, float width, float feather) {
    return 1. - smoothstep(width, width + feather, abs(distance));
  }
  void main() {
    vec3 n = normalize(vNormalLocal);
    vec3 ray = normalize(vSight);
    vec3 r = reflect(ray, n);
    vec2 inset = min(vPanel, 1. - vPanel) * vec2(1., 4.35);
    float edge = min(inset.x, inset.y);
    float aa = max(.001, fwidth(edge));
    float bevel = band(edge - .014, .004, aa);
    float rim = pow(1. - clamp(abs(dot(ray, n)), 0., 1.), 4.);
    float sky = smoothstep(-1., .58, r.y);
    float streak = r.z + r.x * .27 - r.y * .18;
    float glow = band(streak - .53, .028, .15) + band(streak + .60, .12, .33) * .44;
    float strip = band(streak - .42, .003, .014) + band(streak - .46, .009, .02) * .5;
    float lamp = pow(max(0., dot(r, normalize(vec3(-.72, -.46, -.41)))), 58.);
    vec3 glass = mix(vec3(.055,.122,.215), vec3(.32,.54,.72), sky);
    glass += vec3(.41,.66,.85) * (glow + strip * .8 + bevel * .72) + vec3(1.,.69,.36) * lamp;
    glass *= .42 + .58 * smoothstep(.0, .027, edge);
    float alpha = .135 + .45 * rim + .22 * glow + .18 * strip + .27 * bevel + .3 * lamp;
    gl_FragColor = vec4(glass, min(alpha, .84));
    #include <colorspace_fragment>
  }
`;

export function createSkylightGlass() {
  return new Mesh(skylightPanes(), new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
  }));
}
