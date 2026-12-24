import { ShaderMaterial, type Vector3 } from "three";

export function handMaterial(knuckle: Vector3, pad: Vector3) {
  return new ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    uniforms: {
      knuckle: { value: knuckle },
      pad: { value: pad },
    },
    vertexShader: `
      #include <skinning_pars_vertex>
      uniform vec3 knuckle, pad;
      varying vec3 vNormal, vTint, vEye;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 axis = pad - knuckle;
        vec3 delta = transformed - knuckle;
        float along = clamp(dot(axis, delta) / max(1., dot(axis, axis)), 0., 1.);
        float d = length(delta - axis * along);
        float shade = color.a * (1. - smoothstep(9., 50., d));
        vec4 mv = modelViewMatrix * vec4(transformed, 1.);
        vEye = -mv.xyz;
        vNormal = normalMatrix * objectNormal;
        vTint = color.rgb * (1. - shade * vec3(.49, .59, .66));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal, vTint, vEye;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 key = normalize(vec3(-.6, .96, .65));
        float wrap = smoothstep(-.64, .93, dot(key, n));
        float rim = max(dot(n, normalize(vec3(.71, .58, -.61))), 0.);
        float bounce = max(dot(n, normalize(vec3(-.67, -.62, -.48))), 0.);
        vec3 light = vec3(.37, .295, .302)
          + wrap * vec3(.865, .887, .91)
          + rim * vec3(.622, .732, .892)
          + bounce * vec3(.471, .322, .231);
        float facing = 1. - clamp(dot(n, eye), 0., 1.);
        float cloth = 1. - smoothstep(.055, .23, vTint.r);
        vec3 scatter = mix(vec3(.095, .048, .022), vec3(.012, .013, .019), cloth);
        vec3 color = vTint * light + scatter * facing * facing * facing;
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
}
