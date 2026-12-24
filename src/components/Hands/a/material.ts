import { ShaderMaterial } from "three";

export function gripMaterial() {
  return new ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <morphtarget_pars_vertex>
      varying vec3 vNormal, vRest, vEye;
      varying vec4 vPigment;
      void main() {
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.);
        vNormal = normalMatrix * objectNormal;
        vEye = -mv.xyz;
        vRest = position;
        vPigment = color;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal, vRest, vEye;
      varying vec4 vPigment;
      float grain(vec3 p) {
        vec3 q = fract(floor(p) * vec3(.169, .131, .117));
        q += dot(q.yzx, q + 21.3);
        return fract(q.x * (q.y + q.z)) - .5;
      }
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 key = normalize(vec3(-.72, .87, .72));
        vec3 rim = normalize(vec3(.74, .52, -.65));
        float cloth = 1. - step(.25, vPigment.a);
        float nail = step(.75, vPigment.a);
        float diffuse = dot(key, n);
        vec3 scatter = smoothstep(vec3(-.66, -.49, -.48), vec3(.88), vec3(diffuse));
        float fill = max(dot(rim, n), 0.);
        float desk = max(dot(n, normalize(vec3(-.73, -.51, -.45))), 0.);
        float glint = max(0., dot(n, normalize(key + eye)));
        float fresnel = pow(1. - clamp(dot(n, eye), 0., 1.), 3.);
        vec3 color = vPigment.rgb * (vec3(.29, .245, .26) + scatter * vec3(.88, .91, .99)
          + fill * vec3(.68, .87, 1.18) + desk * vec3(.64, .45, .29));
        float detail = 1. - smoothstep(.3, 1.28, length(fwidth(vRest)));
        color *= 1. + grain(vRest * 1.8) * detail * mix(.052, .33, cloth);
        color += pow(glint, 14.) * mix(.024, .004, cloth);
        color += pow(glint, 58.) * (.017 + .113 * nail);
        color += fresnel * mix(vec3(.058, .033, .023), vec3(.021, .023, .034), cloth);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
}
