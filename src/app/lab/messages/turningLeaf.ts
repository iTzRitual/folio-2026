import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, Vector2 } from "three";
import { CV_TURN } from "@/config/cvTurn";
import { paperHeight, paperWidth } from "@/components/RecordContact/letterPose";

export function createTurningLeaf(stock: Texture, first: Texture) {
  const alternate = new Texture<HTMLImageElement>();
  alternate.colorSpace = SRGBColorSpace;
  const geometry = new PlaneGeometry(paperWidth, paperHeight, 92, 48);
  const axis = new Vector2(1, CV_TURN.slope).normalize();
  const halfSpan = (paperWidth * axis.x + paperHeight * axis.y) / 2;
  const uniforms = {
    stock: { value: stock },
    ink: { value: first },
    axis: { value: axis },
    radius: { value: CV_TURN.radius },
    crease: { value: halfSpan },
  };
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms,
    vertexShader: `
      uniform float crease, radius;
      uniform vec2 axis;
      varying vec2 pageUv;
      varying float shade;
      void main() {
        pageUv = uv;
        float arc = max(dot(position.xy, axis) - crease, 0.);
        float curve = min(arc / radius, 3.08);
        float beyond = arc - curve * radius;
        float along = radius * sin(curve) + beyond * cos(curve);
        float above = radius * (1. - cos(curve)) + beyond * sin(curve);
        vec3 p = vec3(position.xy + axis * (along - arc), above + .00045);
        shade = 1. - .51 * sin(curve) - .098 * (1. - cos(curve));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D ink, stock;
      varying vec2 pageUv;
      varying float shade;
      void main() {
        vec4 print = texture2D(ink, pageUv);
        vec3 fiber = texture2D(stock, pageUv).rgb;
        float coverage = print.a * (gl_FrontFacing ? 1. : .055);
        vec3 color = mix(sqrt(fiber), sqrt(print.rgb), coverage);
        gl_FragColor = vec4(color * color * shade, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  const shade = new Mesh(new PlaneGeometry(paperWidth, paperHeight), new ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    vertexShader: `
      uniform vec2 axis;
      uniform float crease;
      varying float offset;
      void main() {
        offset = dot(position.xy, axis) - crease;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, .00018, 1.);
      }
    `,
    fragmentShader: `
      uniform float radius;
      varying float offset;
      void main() {
        float mask = 1. - smoothstep(.72, 2.38, abs(offset) / radius);
        gl_FragColor = vec4(.06, .04, .03, mask * .26);
      }
    `,
  }));
  mesh.add(shade);
  mesh.visible = false;
  return {
    mesh,
    show(image: HTMLImageElement | null, progress: number) {
      mesh.visible = progress < 1;
      if (image && image !== alternate.image) {
        alternate.image = image;
        alternate.needsUpdate = true;
      }
      uniforms.ink.value = image ? alternate : first;
      uniforms.crease.value = halfSpan - (halfSpan * 2 + CV_TURN.radius * 2.4) * progress;
    },
    dispose() {
      alternate.dispose();
      shade.geometry.dispose();
      shade.material.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
