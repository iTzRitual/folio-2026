import { ShaderMaterial } from "three";

const vertexShader = `
  #include <morphtarget_pars_vertex>
  varying vec3 vNormal, vEye, vRest;
  varying vec4 vPigment;
  void main() {
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    vec4 mv = modelViewMatrix * vec4(transformed, 1.);
    vEye = -mv.xyz;
    vNormal = normalMatrix * objectNormal;
    vPigment = color;
    vRest = position;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentShader = `
  varying vec3 vNormal, vEye, vRest;
  varying vec4 vPigment;
  float grain(vec3 p) {
    vec3 k = fract(floor(p) * vec3(.1031, .1030, .0973));
    k += dot(k, k.yzx + 33.33);
    return fract((k.x + k.y) * k.z) - .5;
  }
  void main() {
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vEye);
    vec3 windowLight = normalize(vec3(-.57, .96, .58));
    vec3 edgeLight = normalize(vec3(.79, .48, -.41));
    vec3 desk = normalize(vec3(-.71, -.51, -.45));
    float face = clamp(dot(n, view), 0., 1.);
    float key = dot(n, windowLight);
    float rim = dot(n, edgeLight);
    float bounce = max(dot(n, desk), 0.);
    float glint = max(dot(n, normalize(windowLight + view)), 0.);
    float footprint = length(fwidth(vRest));
    float grazing = pow(1. - face, 3.);
    vec3 color;
    if (vPigment.a < .008) {
      vec3 scatter = clamp(.68 * key + vec3(.36, .31, .29), 0., 1.);
      vec3 irradiance = vec3(.247,.207,.242) + scatter * vec3(1.02, 1.09, 1.16)
                      + max(rim, 0.) * vec3(.91, 1.12, 1.39) + bounce * vec3(.62, .42, .25);
      float fleck = grain(vRest * 1.4) * (1. - smoothstep(.35, 1.4, footprint));
      color = vPigment.rgb * irradiance * (1. + fleck * .39)
            + pow(glint, 23.) * .004 + vec3(.014, .02, .036) * grazing;
    } else {
      float light = smoothstep(-.86, 1.08, key);
      float edge = smoothstep(-.16, 1.04, rim);
      vec3 irradiance = vec3(.306,.252,.279) + light * vec3(.856,.946,.988)
                      + edge * vec3(.69,.838,1.04) + bounce * vec3(.4,.24,.17);
      float reflection = max(dot(n, normalize(edgeLight + view)), 0.);
      float sheen = pow(glint, 18.) * .019 + pow(reflection, 38.) * .01;
      float pores = grain(vRest * 2.45) * (1. - smoothstep(.36, 1.26, footprint));
      color = vPigment.rgb * irradiance * (1. + pores * .082)
            + vec3(.049,.029,.022) * grazing * (.9 + vPigment.a * .35)
            + sheen * smoothstep(.06, .22, vPigment.a);
    }
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`;

export function handMaterial() {
  return new ShaderMaterial({ vertexColors: true, toneMapped: false, vertexShader, fragmentShader });
}
