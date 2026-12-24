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
    float rim = max(dot(n, edgeLight), 0.);
    float bounce = max(dot(n, desk), 0.);
    float glint = max(dot(n, normalize(windowLight + view)), 0.);
    float cloth = 1. - step(.008, vPigment.a);
    float polish = smoothstep(.19, .79, vPigment.a);
    vec3 scatter = clamp(.68 * key + vec3(.36, .31, .29), 0., 1.);
    vec3 irradiance = vec3(.247,.207,.242) + scatter * vec3(1.02, 1.09, 1.16)
                    + rim * vec3(.91, 1.12, 1.39) + bounce * vec3(.62, .42, .25);
    float footprint = length(fwidth(vRest));
    float fleck = grain(vRest * mix(2.4, 1.4, cloth)) * (1. - smoothstep(.35, 1.4, footprint));
    vec3 color = vPigment.rgb * irradiance * (1. + fleck * mix(.052, .39, cloth));
    float broad = pow(glint, 23.) * mix(.022, .004, cloth);
    float highlight = pow(glint, 82.) * (.013 + .155 * polish);
    float reflection = pow(max(dot(n, normalize(edgeLight + view)), 0.), 61.);
    color += broad + (1. - cloth) * (highlight + reflection * (.016 + .108 * polish));
    vec3 edge = mix(vec3(.049, .026, .016), vec3(.014, .02, .036), cloth);
    color += edge * pow(1. - face, 3.);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`;

export function handMaterial() {
  return new ShaderMaterial({ vertexColors: true, toneMapped: false, vertexShader, fragmentShader });
}
