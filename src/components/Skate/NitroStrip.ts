import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { nitroStrip } from "@/lib/skate/klodzkoPlan";

const { color, asphalt, arrows } = KLODZKO.mega.nitro;

export function createNitroSurface() {
  const { left, right, back, front, nitroHeight } = nitroStrip;
  const geometry = new PlaneGeometry(right - left, front - back);
  const material = new ShaderMaterial({
    uniforms: {
      phase: { value: 0 },
      signal: { value: new Color(color) },
      bed: { value: new Color(asphalt) },
      count: { value: arrows },
    },
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform float phase, count;
      uniform vec3 signal, bed;
      float line(float x, float width) {
        float aa = max(fwidth(x) * .55, .0001);
        return 1. - smoothstep(width - aa, width + aa, abs(x));
      }
      void main() {
        float u = abs(coord.x * 2. - 1.);
        float v = coord.y;
        float rows = (v - .5) * (count + .8) + .5 * count + (u - .36) * 1.05;
        float ink = line(fract(rows) - .5, .192) * line(u, .685) * line(rows - count * .5, count * .5);
        float pulse = .5 + .5 * cos(6.2831853 * (v - phase));
        float runner = line(u - .915, .021) * line(v - .5, .47);
        float markers = line(u - .797, .031) * line(fract(v * 14.) - .5, .265);
        vec3 base = bed * (.86 + .14 * cos(v * 87.96)) * (.56 + .44 * line(u, .958));
        vec3 lit = signal * (.59 + .41 * pulse);
        gl_FragColor = vec4(mix(base, lit, max(ink, max(runner, markers * pulse))), 1.);
        #include <colorspace_fragment>
      }
    `,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((left + right) / 2, nitroHeight + .000025, (front + back) / 2);
  return mesh;
}
