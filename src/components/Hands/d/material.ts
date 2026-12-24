import { ShaderMaterial, type Matrix4 } from "three";

const vertexShader = `
  uniform mat4 toPaper;
  #include <morphtarget_pars_vertex>
  varying vec4 pigment;
  varying vec3 facing, eye, fiber;
  varying float pressure;

  void main() {
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    vec4 point = modelViewMatrix * vec4(transformed, 1.);
    facing = normalMatrix * objectNormal;
    eye = -point.xyz;
    fiber = position;
    pigment = color;
    #ifdef PHONE
      vec3 gap = abs(transformed + vec3(0., 0., 4.75)) - vec3(37.5, 77., 4.75);
      float distanceToFrame = length(max(gap, 0.));
      pressure = .48 + .52 * smoothstep(0., 6., distanceToFrame);
    #else
      vec3 p = (toPaper * vec4(transformed, 1.)).xyz * 1000.;
      float edge = min(0., p.x + 105.);
      float gap = length(vec2(edge, p.z));
      float behind = 1. - smoothstep(-8., 1., p.z);
      float shadow = behind * (1. - smoothstep(6., 48., -edge));
      pressure = (1. - .32 * shadow) * (.57 + .43 * smoothstep(0., 7., gap));
    #endif
    gl_Position = projectionMatrix * point;
  }
`;

const fragmentShader = `
  varying vec4 pigment;
  varying vec3 facing, eye, fiber;
  varying float pressure;

  float fleck(vec3 p) {
    vec3 cell = fract(floor(p) * vec3(.103, .113, .137));
    cell += dot(cell, cell.zxy + 17.76);
    return fract((cell.x + cell.y) * cell.z) - .5;
  }

  void main() {
    vec3 n = normalize(facing);
    vec3 v = normalize(eye);
    vec3 key = normalize(vec3(-.64, .89, .64));
    vec3 sky = normalize(vec3(.92, .4, -.52));
    vec3 halfVector = normalize(key + v);
    float velvet = 1. - step(.1, pigment.a);
    float edge = 1. - clamp(dot(n, v), 0., 1.);
    float grazing = edge * edge;
    float seam = smoothstep(.70, .805, pigment.a);
    float light = dot(n, key);
    float day = smoothstep(-.495, .92, light);
    float reflected = max(0., dot(n, sky));
    float warm = max(0., dot(n, normalize(vec3(-.51, -.86, -.1))));
    float shine = max(0., dot(n, halfVector));
    vec3 lamp = vec3(.231, .21, .258) + vec3(.84, .832, .802) * day;
    lamp += vec3(.39, .51, .71) * reflected * reflected;
    lamp += vec3(.36, .249, .165) * warm * warm;

    vec3 dye = mix(pigment.rgb, vec3(.032, .036, .064), seam);
    float footprint = length(fwidth(fiber));
    float textureWeight = 1. - smoothstep(.39, 1.28, footprint);
    float flecks = fleck(fiber * 2.26) * textureWeight;
    vec3 diffuse = dye * lamp * (1. + flecks * mix(.039, .35, velvet));
    float gloss = .071 * pow(shine, 17.) + .05 * pow(shine, 65.);
    float cloth = max(velvet, seam);
    vec3 color = diffuse + gloss * mix(dye, vec3(.064), cloth);
    color += mix(vec3(.054, .05, .047), vec3(.02, .026, .048), cloth) * grazing;
    color *= 1. - (.36 - .24 * cloth) * grazing * grazing;
    gl_FragColor = vec4(color * pressure, 1.);
    #include <colorspace_fragment>
  }
`;

export function gloveMaterial(phone: boolean, toPaper: Matrix4) {
  return new ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    uniforms: { toPaper: { value: toPaper } },
    defines: phone ? { PHONE: 1 } : {},
    vertexShader,
    fragmentShader,
  });
}
