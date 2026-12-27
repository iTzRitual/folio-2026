import { FOIL } from "@/config/studyFoil";
import type { SignatureLayout } from "../Entrance/signature";
import { billboard, followReflection, plate } from "./motion";
import { vertex, fragment } from "./shaders";

export type FoilView = { layout: SignatureLayout; density: number; light: boolean };
export type FoilSignal = { progress: number; view?: FoilView };
export type FoilStart = { canvas: OffscreenCanvas; image: ImageBitmap };

export function reflection(canvas: HTMLCanvasElement | OffscreenCanvas, image: HTMLImageElement | ImageBitmap) {
  const gl = canvas.getContext("webgl", {
    alpha: false, antialias: false, depth: false, powerPreference: "low-power",
  }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const release = gl.getExtension("WEBGL_lose_context");
  const dispose = () => {
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    release?.loseContext();
  };

  if (!program || !texture || !buffer) {
    dispose();
    return null;
  }
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      dispose();
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const time = uniform("time");
  const size = uniform("size");
  const upper = uniform("upper");
  const lower = uniform("lower");
  gl.uniform2f(uniform("pixels"), image.width, image.height);
  let previous: FoilView | null = null;
  let phase = 0;
  let elapsed = 0;
  let last: number | null = null;
  return {
    draw(view: FoilView, progress: number, now: number) {
      if (previous !== view) {
        const { layout, density } = view;
        const { cx, height } = layout;
        const width = cx * 2;
        const scale = Math.min(density, FOIL.maxScale, Math.sqrt(FOIL.pixels / (width * height)));
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
        const words = billboard(layout);
        gl.uniform2f(size, width, height);
        gl.uniform4f(upper, ...plate(words.first, FOIL.first));
        gl.uniform4f(lower, ...plate(words.last, FOIL.last));
      }
      const step = Math.max(0, Math.min(FOIL.stepMs, now - (last ?? now)));
      elapsed += step;
      phase = last === null ? progress : followReflection(phase, progress, step);
      gl.uniform3f(time, phase, elapsed * .001, Number(view.light));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      previous = view;
      last = now;
    },
    dispose,
  };
}
