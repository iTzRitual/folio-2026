import { CanvasTexture, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector2, Vector4,
  type Camera, type WebGLRenderer } from "three";
import { SKATE_GESTURE } from "@/config/skateGesture";
import type { StrokePoint } from "@/lib/skate/trace";
import { trailMask } from "./TrailMask";
import { trailShader } from "./trailShader";

const { resolution, width, padding, fadeMs } = SKATE_GESTURE.trail;

export function trailBounds(points: readonly StrokePoint[]) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const point of points) {
    left = Math.min(left, point.x);
    top = Math.min(top, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  }
  const w = right - left + padding * 2, h = bottom - top + padding * 2;
  const scale = Math.min(1.5, resolution / Math.max(w, h));
  return { x: left - padding, y: top - padding, w, h, scale };
}

export function createPointerTrail() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = resolution;
  const ctx = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  const uniforms = {
    mask: { value: texture }, box: { value: new Vector4() }, viewport: { value: new Vector2() },
    pixel: { value: 0 }, field: { value: 0 }, fade: { value: 0 },
  };
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform vec4 box;
      uniform vec2 viewport;
      varying vec2 offset;
      void main() {
        offset = vec2(uv.x, 1. - uv.y) * box.zw;
        vec2 screen = (box.xy + offset) / viewport;
        gl_Position = vec4(screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D mask;
      uniform float field, pixel, fade;
      varying vec2 offset;
      ${trailShader}
      void main() {
        gl_FragColor = phosphorTrail(mask, offset * pixel, vec2(pixel, -pixel), -offset, field, 1.);
        float delay = signalNoise(floor(offset / vec2(16., 2.))) * .42;
        gl_FragColor.a *= 1. - smoothstep(delay, delay + .58, fade);
        #include <colorspace_fragment>
      }
    `,
  }));
  quad.frustumCulled = false;
  quad.layers.enableAll();
  let path: readonly StrokePoint[] | undefined;
  let tip: StrokePoint | undefined;
  let released = false;
  let fadeStart: number | undefined;

  function clear() {
    path = tip = undefined;
    fadeStart = undefined;
  }

  return {
    clear,
    prepare(gl: WebGLRenderer, camera: Camera) {
      gl.compile(quad, camera);
    },
    draw(points: readonly StrokePoint[], held: boolean) {
      path = points;
      released = !held;
      fadeStart = undefined;
    },
    render(gl: WebGLRenderer, camera: Camera, size: { width: number; height: number }, field: number, reduced: boolean, now: number) {
      if (!path || path.length < 2) return;
      if (released && reduced) return clear();
      if (released) fadeStart ??= now;
      const age = fadeStart === undefined ? 0 : (now - fadeStart) / fadeMs;
      if (age >= 1) return clear();
      const last = path.at(-1);
      if (tip !== last) {
        tip = last;
        const { x, y, w, h, scale } = trailBounds(path);
        ctx.clearRect(0, 0, resolution, resolution);
        trailMask(ctx, path, x, y, scale, Math.max(1.5, width * scale));
        texture.needsUpdate = true;
        uniforms.box.value.set(x, y, w, h);
        uniforms.pixel.value = scale / resolution;
      }
      uniforms.field.value = reduced ? 0 : field;
      uniforms.fade.value = age;
      uniforms.viewport.value.set(size.width, size.height);
      const autoClear = gl.autoClear;
      try {
        gl.autoClear = false;
        gl.render(quad, camera);
      } finally {
        gl.autoClear = autoClear;
      }
    },
    dispose() {
      texture.dispose();
      quad.material.dispose();
      quad.geometry.dispose();
    },
  };
}

export type PointerTrail = ReturnType<typeof createPointerTrail>;
