import { ShaderMaterial } from "three";

export function handMaterial() {
  return new ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <skinning_pars_vertex>
      varying vec3 vNormal, vTint, vEye;
      varying vec3 vNail;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.);
        vEye = -mv.xyz;
        vNormal = normalMatrix * objectNormal;
        vTint = color.rgb;
        vNail = vec3(uv, color.a);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal, vTint, vEye;
      varying vec3 vNail;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 key = normalize(vec3(-.72, .87, .72));
        vec3 rim = normalize(vec3(.74, .52, -.65));
        vec3 bounce = normalize(vec3(-.73, -.51, -.45));
        vec3 light = vec3(.405, .319, .344)
          + clamp(.65 * dot(key, n) + .37, 0., 1.) * vec3(.805, .802, .81)
          + max(dot(n, rim), 0.) * vec3(.712, .86, 1.067)
          + max(dot(n, bounce), 0.) * vec3(.635, .338, .195);

        vec2 q = abs(vNail.xy) - vec2(.46 + .072 * vNail.y, .54);
        float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .46;
        float aa = clamp(fwidth(d) * .55, .038, .24);
        float mask = smoothstep(.3, .7, vNail.z);
        float nail = (1. - smoothstep(-aa, aa, d)) * mask;
        float edge = smoothstep(.73, .88, vNail.y + .105 * vNail.x * vNail.x);
        vec2 root = vNail.xy + vec2(0., 1.05);
        float moon = 1. - smoothstep(.05, .18, dot(root, root));
        vec3 bed = mix(vec3(.933, .5, .406), vec3(.95, .617, .518), moon);
        vec3 base = mix(vTint, mix(bed, vec3(.942, .74, .632), edge), nail);
        base *= 1. - .19 * mask * (1. - smoothstep(.02, .17, abs(d - .06)));

        float h = max(0., dot(n, normalize(key + eye)));
        float shine = .021 * pow(h, 20.) + .063 * nail * pow(h, 76.);
        float scatter = pow(1. - clamp(dot(n, eye), 0., 1.), 3.);
        vec3 sheen = shine * vec3(1., .85, .77) + scatter * vec3(.087, .049, .027);
        gl_FragColor = vec4(base * light + sheen * mix(.16, 1., smoothstep(.04, .2, vTint.r)), 1.);
        #include <colorspace_fragment>
      }`,
  });
}
